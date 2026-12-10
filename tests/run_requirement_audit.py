"""Assignment-focused regressions using isolated data and a local AI provider only."""
import http.server
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


class Provider(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        prompt = body['messages'][0]['content']
        assert self.headers.get('Authorization') == 'Bearer audit-placeholder'
        if prompt == 'stop':
            self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            self.wfile.write(b'data: {"choices":[{"delta":{"content":"partial reply"}}]}\n\ndata: [DONE]\n\n')
            return
        content = None if prompt == 'null-content' else 'whole JSON reply' if prompt == 'whole' else 'plain reply'
        result = {} if prompt == 'empty' else {'choices': [{'message': {'content': content}}]}
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers()
        self.wfile.write(json.dumps(result).encode())


def main():
    info = subprocess.run(['java', '-XshowSettings:properties', '-version'], capture_output=True, text=True)
    home = Path(next(line.split('=', 1)[1].strip() for line in (info.stdout + info.stderr).splitlines() if 'java.home =' in line))
    suffix = '.exe' if os.name == 'nt' else ''
    java, javac = str(home / ('bin/java' + suffix)), str(home / ('bin/javac' + suffix))
    results = []
    def passed(label):
        results.append('PASS: ' + label); print(results[-1], flush=True)
    sources = sorted((ROOT / 'java/src/ecobox').glob('*.java'))
    code = '\n'.join(p.read_text(encoding='utf-8-sig') for p in sources)
    assert len(sources) >= 10 and 'abstract class User' in code and 'extends User' in code and 'Scanner' in code
    assert not re.search(r'import\s+(?:java\.util\.(?:ArrayList|LinkedList|HashMap|Map|List|Set|Vector|TreeMap|HashSet)|com\.google\.gson|com\.fasterxml)', code)
    assert not re.search(r'new\s+(?:ArrayList|LinkedList|HashMap|Vector|TreeMap|HashSet)\b', code)
    passed('Java class count, abstract User hierarchy, Scanner menus, arrays and absence of external JSON/collection libraries')
    provider = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Provider)
    threading.Thread(target=provider.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(prefix='ecobox-requirement-audit-') as directory:
        work = Path(directory); classes = work / 'classes'; classes.mkdir()
        subprocess.run([javac, '--release', '17', '-encoding', 'UTF-8', '-d', str(classes), *map(str, sources), str(ROOT / 'tests/RequirementAuditCheck.java')], check=True)
        env = os.environ.copy()
        for key in ['EXTERNAL_SERVICES_MODE', 'GEMINI_API_KEY', 'AI_API_URL', 'AI_MODEL', 'AUTO_EMAIL', 'AUTO_EMAIL_HOUR']:
            env.pop(key, None)
        env.update(GMAIL_USER='', GMAIL_APP_PASSWORD='', SMTP_USER='', SMTP_APP_PASSWORD='', RESEND_API_KEY='', INITIAL_KK_STOCK='10', OSM_ROUTING='off', WEB_ROOT=str(ROOT / 'ai-studio-app/dist'))
        probe = subprocess.run([java, '-Duser.timezone=UTC', '-cp', str(classes), 'ecobox.RequirementAuditCheck', f'http://127.0.0.1:{provider.server_port}/chat'], cwd=work, env=env, capture_output=True, text=True, timeout=60)
        assert probe.returncode == 0, probe.stdout + probe.stderr
        for line in probe.stdout.splitlines():
            if line.startswith('PASS: '): passed(line[6:])
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', 0)); port = listener.getsockname()[1]
        base = f'http://127.0.0.1:{port}'
        def call(path, data=None, token='', expected=200):
            request = urllib.request.Request(base + path, data=None if data is None else urllib.parse.urlencode(data).encode(), headers={'Authorization': 'Bearer ' + token} if token else {})
            try:
                response = urllib.request.urlopen(request, timeout=15)
            except urllib.error.HTTPError as error:
                response = error
            payload = response.read(); assert response.status == expected, (path, response.status, payload)
            return json.loads(payload)
        with (work / 'server.log').open('w') as log:
            process = subprocess.Popen([java, '-cp', str(classes), 'ecobox.MainApp', '--web', '--port', str(port)], cwd=work, env=env, stdout=log, stderr=log)
            try:
                for _ in range(100):
                    try: call('/api/health'); break
                    except OSError: time.sleep(.05)
                admin = call('/api/auth/login', {'email': 'admin@um.edu.my', 'password': 'ecobox123'})['token']
                student = call('/api/auth/login', {'email': 'audit1@siswa.um.edu.my', 'password': 'ecobox123'})['token']
                call('/api/me/preferences', expected=401)
                assert call('/api/me/preferences', token=student)['emailUpdates'] is False
                call('/api/me/preferences', {'emailUpdates': 'invalid'}, student, 400)
                assert call('/api/me/preferences', {'emailUpdates': 'true', 'userId': 'AUDIT-2'}, student)['emailUpdates'] is True
                passed('Notification preference API authenticates, validates booleans and updates only the signed-in account')
                queue = call('/api/admin/reminders', token=admin)['reminders']
                assert queue and all(isinstance(r['scheduledAt'], str) and 'T' in r['scheduledAt'] and r['scheduledAt'].endswith('Z') for r in queue)
                passed('Reminder API returns real ISO timestamps instead of dates displayed in January 1970')
                hubs = call('/api/locations')['locations']; stats = call('/api/stats')['stats']
                assert sum(h['returns'] for h in hubs) == stats['cycles'] == 1
                assert next(h for h in hubs if h['zone'] == 'KK2')['returns'] == 1 and next(h for h in hubs if h['zone'] == 'KK1')['returns'] == 0
                assert stats['boxesTotal'] == stats['boxesAvailable'] + stats['boxesOut'] == 110
                passed('Cross-hub committee return is counted exactly once at the receiving hub and total inventory stays 110')
            finally:
                process.terminate(); process.wait(timeout=10)
        console = work / 'console'; console.mkdir()
        (console / '.env').write_text('EXTERNAL_SERVICES_MODE=mock\n')
        (console / 'config.txt').write_text('AUTO_EMAIL=off\nOSM_ROUTING=off\n')
        scripted = 'bad\n1\nu2301234@siswa.um.edu.my\necobox123\n0\n2\nadmin@um.edu.my\necobox123\n0\n0\n'
        output = subprocess.run([java, '-cp', str(classes), 'ecobox.MainApp', '--port', str(port)], input=scripted, cwd=console, env=env, capture_output=True, text=True, timeout=30)
        assert output.returncode == 0 and 'Borrow a container' in output.stdout and 'Pending returns' in output.stdout, output.stdout + output.stderr
        passed('Scanner console handles invalid menu input and provides working student and admin menus')
        ended = subprocess.run([java, '-cp', str(classes), 'ecobox.MainApp', '--port', str(port)], input='', cwd=console, env=env, capture_output=True, text=True, timeout=30)
        assert ended.returncode == 0 and 'Exception in thread' not in ended.stderr
        passed('Closing Scanner input exits cleanly without an unhandled exception')
    provider.shutdown()
    target = ROOT / 'tests/REQUIREMENT-AUDIT-RESULTS-v46.txt'
    target.write_text('\n'.join(results) + '\n', encoding='utf-8')
    print('Completed', len(results), 'assignment-focused checks.', flush=True)


if __name__ == '__main__': main()
