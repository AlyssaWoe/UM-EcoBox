"""Execute assignment-gap regressions with disposable data; never load the owner's credentials."""
import argparse
import base64
import hashlib
import http.server
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
RESULT = ROOT / 'tests/ASSIGNMENT-GAP-RESULTS.txt'
KEY = 'assignment-test-key'
PHOTO = 'data:image/png;base64,' + base64.b64encode(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==')).decode()


class Provider(http.server.BaseHTTPRequestHandler):
    calls = 0
    fail = False

    def log_message(self, *_args):
        pass

    def do_POST(self):
        assert self.headers.get('Authorization') == 'Bearer ' + KEY
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        message = body['messages'][-1]['content']
        Provider.calls += 1
        if message == 'fail' or Provider.fail:
            self.send_response(503)
            self.end_headers()
            self.wfile.write(b'{"error":"fixture unavailable"}')
        elif body.get('stream'):
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.end_headers()
            self.wfile.write(b'data: {"choices":[{"delta":{"content":"Fixture streamed reply"}}]}\n\ndata: [DONE]\n\n')
        else:
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"choices":[{"message":{"content":"Fixture AI reply"}}]}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--jdk', default=os.environ.get('JAVA_HOME'))
    parser.add_argument('--keep-server', action='store_true')
    parser.add_argument('--state-file', type=Path)
    args = parser.parse_args()
    suffix = '.exe' if os.name == 'nt' else ''
    java = str(Path(args.jdk) / ('bin/java' + suffix)) if args.jdk else 'java'
    javac = str(Path(args.jdk) / ('bin/javac' + suffix)) if args.jdk else 'javac'
    version = subprocess.run([javac, '-version'], capture_output=True, text=True, check=True).stdout.strip()
    assert version.startswith('javac 17.'), 'Use an actual Java 17 JDK for this check: --jdk <folder>'
    results = ['Toolchain: ' + version, 'Provider: local HTTP fixture; no live Gemini requests or real credentials']

    def passed(label):
        results.append('PASS: ' + label)
        print(results[-1], flush=True)

    env = os.environ.copy()
    for key in list(env):
        if key.startswith(('GEMINI_', 'AI_', 'GMAIL_', 'SMTP_', 'MOCK_')) or key in ('EXTERNAL_SERVICES_MODE', 'WEB_ROOT', 'PORT', 'AUTO_EMAIL'):
            env.pop(key)
    source_files = sorted((ROOT / 'java/src/ecobox').glob('*.java'))
    unchanged_files = [p for p in (ROOT / 'java').glob('*.txt') if p.name != 'config.example.txt']
    before = {p: hashlib.sha256(p.read_bytes()).hexdigest() for p in unchanged_files}
    provider = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Provider)
    threading.Thread(target=provider.serve_forever, daemon=True).start()
    endpoint = f'http://127.0.0.1:{provider.server_port}/chat'
    with tempfile.TemporaryDirectory(prefix='ecobox-assignment-') as directory:
        work = Path(directory)
        classes = work / 'classes'
        classes.mkdir()
        subprocess.run([javac, '--release', '17', '-encoding', 'UTF-8', '-d', str(classes), *map(str, source_files), str(ROOT / 'tests/AssignmentGapCheck.java')], check=True, env=env)
        passed('Every Java source compiles with an actual Java 17 JDK')
        probe = work / 'probe'
        probe.mkdir()
        checked = subprocess.run([java, '-cp', str(classes), 'ecobox.AssignmentGapCheck', endpoint], cwd=probe, env=env, check=True, capture_output=True, text=True)
        for line in checked.stdout.splitlines():
            if line.startswith('PASS: '):
                results.append(line)
                print(line, flush=True)
        data = work / 'data'
        data.mkdir()
        config = f'GEMINI_API_KEY={KEY}\nEXTERNAL_SERVICES_MODE=live\nAUTO_EMAIL=off\nOSM_ROUTING=off\nWEB_ROOT={(ROOT / "ai-studio-app/dist").as_posix()}\n'
        (data / 'config.txt').write_text(config, encoding='utf-8')
        (data / '.env').write_text(f'AI_API_URL={endpoint}\nAI_MODEL=fixture\n', encoding='utf-8')
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', 0))
            port = listener.getsockname()[1]
        base = f'http://127.0.0.1:{port}'
        process = None
        log = (work / 'server.log').open('w', encoding='utf-8')

        def call(path, values=None, token='', expected=200):
            request = urllib.request.Request(base + path, data=None if values is None else urllib.parse.urlencode(values).encode(), headers={'Authorization': 'Bearer ' + token} if token else {})
            try:
                response = urllib.request.urlopen(request, timeout=30)
            except urllib.error.HTTPError as error:
                response = error
            payload = response.read()
            assert response.status == expected, (path, response.status, payload[:300])
            return json.loads(payload)

        def start():
            nonlocal process
            process = subprocess.Popen([java, '-cp', str(classes), 'ecobox.MainApp', '--web', '--port', str(port)], cwd=data, env=env, stdout=log, stderr=log)
            for _ in range(150):
                try:
                    assert call('/api/health')['service'] == 'UM EcoBox Java backend'
                    return
                except (OSError, AssertionError):
                    if process.poll() is not None:
                        raise AssertionError('Java test server exited; inspect ' + str(work / 'server.log'))
                    time.sleep(.05)
            raise AssertionError('Java test server did not start')

        def stop():
            if process and process.poll() is None:
                process.terminate()
                process.wait(timeout=10)

        def login(email='assignment@siswa.um.edu.my'):
            return call('/api/auth/login', {'email': email, 'password': 'ecobox123'})['token']

        try:
            start()
            assert call('/api/config')['aiConfigured'] is True
            html = urllib.request.urlopen(base, timeout=15).read()
            assert html == (ROOT / 'ai-studio-app/dist/index.html').read_bytes()
            passed('The built React GUI and Java APIs are served by the same Java process')
            student = call('/api/auth/register', {'name': 'Assignment Student', 'email': 'assignment@siswa.um.edu.my', 'kkCode': 'KK2', 'password': 'ecobox123'})
            token = student['token']
            student_id = student['user']['userId']
            assert 'assignment@siswa.um.edu.my' in (data / 'users.txt').read_text(encoding='utf-8')
            assert call('/api/me/profile', token=token)['stored'] is False
            call('/api/me/profile', expected=401)
            values = {'displayName': 'Wu | Xin Yi \\ Test', 'photoDataUrl': PHOTO, 'emailUpdates': 'false', 'productUpdates': 'true', 'publicImpact': 'false', 'compactView': 'true', 'userId': 'OTHER-ACCOUNT'}
            saved = call('/api/me/profile', values, token)['profile']
            assert saved['displayName'] == values['displayName'] and saved['photoDataUrl'] == PHOTO and saved['compactView'] is True
            assert call('/api/me/preferences', token=token)['emailUpdates'] is False
            text = (data / 'profile_settings.txt').read_text(encoding='utf-8')
            assert student_id in text and '\\p' in text and PHOTO in text and 'OTHER-ACCOUNT' not in text
            passed('Profile API saves display name, base64 photo and all settings in escaped text files for only the authenticated user')
            call('/api/me/profile', {**values, 'compactView': 'invalid'}, token, 400)
            call('/api/me/profile', {**values, 'photoDataUrl': 'data:image/svg+xml;base64,AAAA'}, token, 400)
            assert call('/api/me/profile', token=token)['profile'] == saved
            passed('Invalid profile preferences and unsupported photos are rejected without overwriting the saved profile')
            failed_write = data / 'profile_settings.txt.tmp'
            failed_write.mkdir()
            call('/api/me/profile', {**values, 'displayName': 'Must not be saved'}, token, 400)
            failed_write.rmdir()
            assert call('/api/me/profile', token=token)['profile'] == saved
            passed('A profile write failure returns a custom input error and preserves the previous profile')
            admin = login('admin@um.edu.my')
            admin_values = {**values, 'displayName': 'Committee Profile', 'photoDataUrl': '', 'emailUpdates': 'true'}
            call('/api/me/profile', admin_values, admin)
            assert call('/api/me/profile', token=token)['profile'] == saved
            passed('Student and Admin profile data are isolated, and Admin profiles support the same API')
            hub = next(h for h in call('/api/locations')['locations'] if h['stock'] > 0)
            # Current lid codes are assigned to the selected hub; new registrations have no loan.
            box = next(line.split('|')[0] for line in (data / 'containers.txt').read_text().splitlines() if line.split('|')[1] == 'AVAILABLE' and line.split('|')[3] == hub['locId'])
            borrowed = call('/api/borrow', {'locId': hub['locId'], 'containerId': box}, token)['record']
            assert borrowed['recordId'] in (data / 'records.txt').read_text()
            before_calls = Provider.calls
            answer = call('/api/assistant', {'question': 'How can EcoBox reduce plastic?'}, token)
            assert answer['source'] == 'ai' and answer['reply'] == 'Fixture AI reply' and Provider.calls > before_calls
            assert 'Fixture AI reply' in (data / 'ai_log.txt').read_text()
            passed('Java registration and borrowing write .txt data; assistant HTTP requests reach AIHelper and ai_log.txt')
            response = urllib.request.urlopen(urllib.request.Request(base + '/api/agent/chat', data=urllib.parse.urlencode({'message': 'Help me reduce plastic'}).encode(), headers={'Authorization': 'Bearer ' + token}), timeout=30)
            events = [json.loads(line) for line in response.read().decode().splitlines() if line]
            assert any(e.get('type') == 'done' and e.get('source') == 'ai' for e in events), events
            assert 'Fixture streamed reply' in (data / 'ai_log.txt').read_text()
            passed('The actual React chat endpoint runs Java AI streaming and logs its reply')
            Provider.fail = True
            failed_answer = call('/api/assistant', {'question': 'How do I borrow?'}, token)
            assert failed_answer['source'] == 'offline' and failed_answer['reply']
            Provider.fail = False
            passed('Provider failure returns the existing offline answer while the application stays usable')
            stop()
            start()
            token = login()
            assert call('/api/me/profile', token=token)['profile'] == saved
            assert call('/api/me', token=token)['user']['userId'] == student_id
            assert call('/api/me', token=token)['user']['openRecord']['recordId'] == borrowed['recordId']
            admin = login('admin@um.edu.my')
            admin_profile = call('/api/me/profile', token=admin)['profile']
            assert admin_profile['displayName'] == 'Committee Profile' and admin_profile['photoDataUrl'] == ''
            passed('After stopping and restarting Java, both profiles, photos, preferences, registration and loan data reload correctly')
            stop()
            (data / 'config.txt').write_text(config.replace('GEMINI_API_KEY=' + KEY, 'GEMINI_API_KEY='), encoding='utf-8')
            start()
            token = login()
            assert call('/api/config')['aiConfigured'] is False
            fallback = call('/api/assistant', {'question': 'When is my box due?'}, token)
            assert fallback['source'] == 'offline' and fallback['reply'] and fallback['note']
            assert call('/api/me/profile', token=token)['profile'] == saved
            passed('Missing-key fallback works through the Java HTTP API without preventing login or profile access')
            stop()
            (data / 'config.txt').write_text(config, encoding='utf-8')
            start()
            assert all(hashlib.sha256(p.read_bytes()).hexdigest() == digest for p, digest in before.items())
            passed('All existing owner .txt data and private config files remain unchanged by the tests')
            RESULT.write_text('\n'.join(results) + '\n', encoding='utf-8')
            if args.state_file:
                args.state_file.write_text(json.dumps({'url': base, 'data': str(data), 'work': str(work), 'studentEmail': 'assignment@siswa.um.edu.my'}, indent=2), encoding='utf-8')
            print('Completed', sum(line.startswith('PASS:') for line in results), 'checks.', flush=True)
            if args.keep_server:
                print('ISOLATED_BROWSER_TEST_READY ' + base, flush=True)
                while True:
                    time.sleep(1)
        finally:
            stop()
            log.close()
    provider.shutdown()


if __name__ == '__main__':
    main()
