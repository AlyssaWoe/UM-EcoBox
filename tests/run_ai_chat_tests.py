"""Real Java agent + local provider contracts. --live adds one synthetic Gemini check."""
import http.server
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]
SIGNATURE_A = 'fixture_signature_A+/="\\\n'
SIGNATURE_B = 'fixture_signature_B+/='


def tool_call(name, call_id, signature=None, arguments='{}', index=0):
    call = {'index': index, 'id': call_id, 'type': 'function', 'function': {'name': name, 'arguments': arguments}}
    if signature is not None:
        call['extra_content'] = {'google': {'thought_signature': signature}}
    return call


class Provider(http.server.BaseHTTPRequestHandler):
    scenario = ''
    requests_seen = 0
    failures = []

    def log_message(self, *args):
        pass

    def reply(self, message, whole=False):
        self.send_response(200)
        self.send_header('Content-Type', 'application/json' if whole else 'text/event-stream')
        self.end_headers()
        if whole:
            self.wfile.write(json.dumps({'choices': [{'message': message}]}).encode())
        else:
            for delta in message:
                self.wfile.write(('data: ' + json.dumps({'choices': [{'delta': delta}]}) + '\n\n').encode())
                self.wfile.flush()
            self.wfile.write(b'data: [DONE]\n\n')

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            assert self.headers.get('Authorization') == 'Bearer integration-chat-placeholder'
            assert body['stream'] is True
            Provider.requests_seen += 1
            step = Provider.requests_seen
            history = [message for message in body['messages'] if message.get('tool_calls')]
            if history:
                calls = [call for message in history for call in message['tool_calls']]
                results = [message for message in body['messages'] if message['role'] == 'tool']
                assert len(calls) == len(results)
                for call, result in zip(calls, results):
                    assert call['id'] == result['tool_call_id']
                    assert call['function']['name'] == result['name']
                    json.loads(call['function']['arguments'])
                if self.scenario == 'unsigned':
                    assert all('extra_content' not in call for call in calls)
                else:
                    assert calls[0]['extra_content']['google']['thought_signature'] == SIGNATURE_A
                    if self.scenario in ['parallel', 'no-index-parallel']:
                        assert len(calls) == 2 and 'extra_content' not in calls[1]
                    if self.scenario == 'sequential' and step == 3:
                        assert calls[1]['extra_content']['google']['thought_signature'] == SIGNATURE_B
            if self.scenario == 'upstream-error' and step == 2:
                self.send_response(503); self.end_headers(); self.wfile.write(b'{"error":{"message":"fixture unavailable"}}'); return
            if step == 1:
                signature = None if self.scenario == 'unsigned' else SIGNATURE_A
                call = tool_call('search_knowledge', 'call-a', signature, '{"query":"return rules"}')
                if self.scenario == 'whole-json':
                    self.reply({'role': 'assistant', 'content': None, 'tool_calls': [call]}, whole=True)
                elif self.scenario == 'parallel':
                    second = tool_call('get_my_box', 'call-b', index=1)
                    self.reply([{'tool_calls': [call, second]}, {'tool_calls': [{'index': 0, 'function': {}}]}])
                elif self.scenario == 'no-index-parallel':
                    second = tool_call('get_my_box', 'call-b')
                    call.pop('index'); second.pop('index')
                    self.reply([{'tool_calls': [call]}, {'tool_calls': [second]}, {'tool_calls': [{'id': 'call-a', 'function': {}}]}])
                elif self.scenario == 'fragmented':
                    self.reply([
                        {'tool_calls': [tool_call('search_', 'call-a', arguments='{"query":"return')]},
                        {'tool_calls': [{'index': 0, 'function': {'name': 'knowledge', 'arguments': ' rules"}'}}]},
                        {'tool_calls': [{'index': 0, 'extra_content': {'google': {'thought_signature': SIGNATURE_A}}}]},
                        {'tool_calls': [{'index': 0, 'function': {}}]},
                    ])
                else:
                    self.reply([{'tool_calls': [call]}])
            elif self.scenario == 'sequential' and step == 2:
                self.reply([{'tool_calls': [tool_call('get_my_box', 'call-b', SIGNATURE_B)]}])
            else:
                text = 'Return your EcoBox within 3 days to a participating KK hub. [K02]'
                if self.scenario == 'whole-json': self.reply({'role': 'assistant', 'content': text}, whole=True)
                else: self.reply([{'content': text[:30]}, {'content': text[30:]}])
        except Exception as error:
            Provider.failures.append(type(error).__name__ + ': ' + str(error))
            self.send_response(400); self.end_headers(); self.wfile.write(b'{"error":{"message":"contract failed"}}')


def main():
    java_info = subprocess.run(['java', '-XshowSettings:properties', '-version'], capture_output=True, text=True)
    java_home = next(line.split('=', 1)[1].strip() for line in (java_info.stdout + java_info.stderr).splitlines() if 'java.home =' in line)
    java = str(Path(java_home) / 'bin/java.exe') if os.name == 'nt' else str(Path(java_home) / 'bin/java')
    javac = str(Path(java_home) / 'bin/javac.exe') if os.name == 'nt' else str(Path(java_home) / 'bin/javac')
    results = []
    with tempfile.TemporaryDirectory(prefix='ecobox-chat-tests-') as directory:
        work = Path(directory)
        classes = work / 'classes'; classes.mkdir()
        subprocess.run([javac, '--release', '17', '-encoding', 'UTF-8', '-d', str(classes), *map(str, sorted((ROOT / 'java/src/ecobox').glob('*.java'))), str(ROOT / 'tests/AIChatCheck.java')], check=True)
        provider = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Provider)
        threading.Thread(target=provider.serve_forever, daemon=True).start()
        env = os.environ.copy()
        env.update(EXTERNAL_SERVICES_MODE='live', GEMINI_API_KEY='integration-chat-placeholder', AI_MODEL='fixture-model', AI_API_URL=f'http://127.0.0.1:{provider.server_port}/chat/completions', OSM_ROUTING='off')

        def check(name, environment, expected='ai'):
            case = work / name; case.mkdir()
            import shutil
            shutil.copy2(ROOT / 'java/knowledge.txt', case / 'knowledge.txt')
            completed = subprocess.run([java, '-cp', str(classes), 'ecobox.AIChatCheck', expected], cwd=case, env=environment, capture_output=True, text=True, timeout=90)
            assert completed.returncode == 0, f'{name}: {completed.stdout} {completed.stderr}'
            summary = json.loads(completed.stdout.splitlines()[-1])
            assert summary['passed'], name
            results.append(name)
            print('PASS:', name, json.dumps(summary), flush=True)

        try:
            for scenario in ['fragmented', 'parallel', 'no-index-parallel', 'sequential', 'whole-json', 'unsigned', 'upstream-error']:
                Provider.scenario = scenario; Provider.requests_seen = 0; Provider.failures = []
                check(scenario, env, 'error' if scenario == 'upstream-error' else 'ai')
                assert not Provider.failures, Provider.failures
                assert Provider.requests_seen == (3 if scenario == 'sequential' else 2), scenario
            offline = env.copy(); offline['EXTERNAL_SERVICES_MODE'] = 'mock'
            before = Provider.requests_seen
            check('mock-offline', offline, 'offline')
            assert Provider.requests_seen == before, 'Mock mode called the provider'
        finally:
            provider.shutdown()
        if '--live' in __import__('sys').argv:
            values = {}
            for line in (ROOT / '.env').read_text(encoding='utf-8-sig').splitlines():
                if '=' in line and not line.lstrip().startswith('#'):
                    name, value = line.split('=', 1); values[name.strip()] = value.strip().strip('"\'')
            live = os.environ.copy()
            for name in ['GEMINI_API_KEY', 'GEMINI_MODEL', 'AI_MODEL', 'AI_API_URL']:
                if name in values: live[name] = values[name]
            live.update(EXTERNAL_SERVICES_MODE='live', OSM_ROUTING='off')
            check('live-gemini-synthetic-agent', live)
    (ROOT / 'tests/AI-CHAT-RESULTS-v31.txt').write_text('\n'.join('PASS: ' + name for name in results) + '\n\nSynthetic accounts and isolated data; no user loans, photos or emails changed.\n', encoding='utf-8')


if __name__ == '__main__': main()
