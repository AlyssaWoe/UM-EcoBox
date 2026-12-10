"""Java API regression tests. Standard Python + JDK only; no real providers or project data are used."""
import base64
import datetime as dt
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
RESULTS = []



def passed(message):
    RESULTS.append(message)
    print('PASS:', message, flush=True)


class GeminiStub(http.server.BaseHTTPRequestHandler):
    outcome = 'accept'
    requests_seen = 0

    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.path.endswith(':generateContent')
        assert self.headers.get('x-goog-api-key') == 'integration-placeholder-key'
        assert body['contents'][0]['parts'][1]['inline_data']['mime_type'] == 'image/jpeg'
        assert body['generationConfig']['response_schema']['properties']['containsContainer']['type'] == 'BOOLEAN'
        GeminiStub.requests_seen += 1
        if self.outcome == 'error':
            self.send_response(503); self.end_headers(); self.wfile.write(b'{}'); return
        result = {'containsContainer': self.outcome == 'accept', 'reason': 'Local HTTP contract fixture.'}
        if self.outcome == 'malformed':
            result = {'reason': 'No boolean decision.'}
        reply = {'candidates': [{'content': {'parts': [{'text': json.dumps(result)}]}}]}
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers()
        self.wfile.write(json.dumps(reply).encode())


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def main():
    java_info = subprocess.run(['java', '-XshowSettings:properties', '-version'], capture_output=True, text=True)
    java_home = next(line.split('=', 1)[1].strip() for line in (java_info.stdout + java_info.stderr).splitlines() if 'java.home =' in line)
    java = str(Path(java_home) / 'bin' / ('java.exe' if os.name == 'nt' else 'java'))
    javac = str(Path(java_home) / 'bin' / ('javac.exe' if os.name == 'nt' else 'javac'))
    stub = http.server.ThreadingHTTPServer(('127.0.0.1', 0), GeminiStub)
    threading.Thread(target=stub.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(prefix='ecobox-workflows-') as temp:
        work = Path(temp)
        classes = work / 'classes'; classes.mkdir()
        sources = sorted((ROOT / 'java/src/ecobox').glob('*.java'))
        subprocess.run([javac, '--release', '17', '-encoding', 'UTF-8', '-d', str(classes), *map(str, sources)], check=True)
        for name in ['a', 'b', 'c']:
            args = [java, str(ROOT / 'tests/FixturePhoto.java'), str(work / (name + '.jpg'))]
            if name != 'a': args.append(name)
            subprocess.run(args, check=True)
        photo = 'data:image/jpeg;base64,' + base64.b64encode((work / 'a.jpg').read_bytes()).decode()
        photo_b = 'data:image/jpeg;base64,' + base64.b64encode((work / 'b.jpg').read_bytes()).decode()
        photo_c = 'data:image/jpeg;base64,' + base64.b64encode((work / 'c.jpg').read_bytes()).decode()
        env = os.environ.copy()
        for key in ['EXTERNAL_SERVICES_MODE', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'SMTP_USER', 'SMTP_APP_PASSWORD', 'RESEND_API_KEY', 'EMAIL_FROM', 'EMAIL_ALLOW_TO', 'MOCK_IMAGE_RESULT', 'PORT', 'INITIAL_KK_STOCK']:
            env.pop(key, None)
        env.update({key: '' for key in ['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'SMTP_USER', 'SMTP_APP_PASSWORD', 'RESEND_API_KEY', 'EMAIL_FROM', 'EMAIL_ALLOW_TO']})
        env.update(GEMINI_API_KEY='integration-placeholder-key', GEMINI_BASE_URL=f'http://127.0.0.1:{stub.server_port}', OSM_ROUTING='off', WEB_ROOT=str(ROOT / 'ai-studio-app/dist'))
        (work / 'config.txt').write_text('OSM_ROUTING=off\nAUTO_EMAIL=off\n', encoding='utf-8')
        port = free_port(); base = f'http://127.0.0.1:{port}'
        process = None
        log = (work / 'server.log').open('a', encoding='utf-8')

        def mode(value, result='container'):
            (work / '.env').write_text(f'EXTERNAL_SERVICES_MODE={value}\nMOCK_IMAGE_RESULT={result}\n', encoding='utf-8')

        def call(path, data=None, token='', expected=200, raw=False):
            headers = {'Authorization': 'Bearer ' + token} if token else {}
            encoded = urllib.parse.urlencode(data).encode() if data is not None else None
            request = urllib.request.Request(base + path, data=encoded, headers=headers)
            try:
                response = urllib.request.urlopen(request, timeout=25)
            except urllib.error.HTTPError as error:
                response = error
            payload = response.read()
            assert response.status == expected, (path, response.status, payload.decode(errors='replace'))
            return payload.decode() if raw else json.loads(payload)

        def start():
            nonlocal process
            process = subprocess.Popen([java, '-cp', str(classes), 'ecobox.MainApp', '--web', '--port', str(port)], cwd=work, env=env, stdout=log, stderr=log)
            for _ in range(100):
                if process.poll() is not None:
                    raise AssertionError((work / 'server.log').read_text())
                try:
                    call('/api/health'); return
                except Exception:
                    time.sleep(.1)
            raise AssertionError('Java startup timed out')

        def stop():
            if process and process.poll() is None:
                process.terminate(); process.wait(timeout=10)

        def register(code, suffix):
            return call('/api/auth/register', {'name': 'Workflow ' + suffix, 'email': suffix + '@siswa.um.edu.my', 'kkCode': code, 'password': 'test-only-password'})

        def hubs():
            return {h['zone']: h for h in call('/api/locations')['locations']}

        def inventory_code(code):
            for line in (work / 'containers.txt').read_text().splitlines():
                fields = line.split('|')
                if fields[1] == 'AVAILABLE' and fields[3] == 'LOC-' + code:
                    return fields[0]
            raise AssertionError('Missing inventory at ' + code)

        def invariant():
            available = sum(line.split('|')[1] == 'AVAILABLE' for line in (work / 'containers.txt').read_text().splitlines())
            assert sum(h['stock'] for h in hubs().values()) == available == call('/api/stats')['stats']['stockAtStalls']

        try:
            mode('mock'); start()
            assert len(hubs()) == 11 and all(h['stock'] == 10 for h in hubs().values())
            assert call('/api/stats')['stats']['boxesTotal'] == 110
            choices = call('/api/colleges')['colleges']
            assert len(choices) == 13 and sum(c['hub'] for c in choices) == 11
            assert not next(c for c in choices if c['code'] == 'KK9')['hub']
            assert not next(c for c in choices if c['code'] == 'KK13')['hub']
            passed('13 registration choices; 11 hubs with 10 available containers; no KK9/KK13 hubs')
            a = register('KK9', 'workflowkk9'); b = register('KK13', 'workflowkk13'); c = register('KK1', 'workflowkk1')
            call('/api/auth/register', {'name': 'Invalid', 'email': 'invalid@siswa.um.edu.my', 'kkCode': 'KK14', 'password': 'test-only-password'}, expected=400)
            call('/api/auth/register', {'name': 'Duplicate', 'email': 'workflowkk9@siswa.um.edu.my', 'kkCode': 'KK2', 'password': 'test-only-password'}, expected=400)
            assert a['user']['kkCode'] == 'KK9' and b['user']['kkCode'] == 'KK13'
            assert not any('faculty' in key.lower() for key in a['user'])
            passed('KK9 and KK13 students register; invalid/duplicate registrations fail; faculty fields absent')
            admin = call('/api/auth/login', {'email': 'admin@um.edu.my', 'password': 'ecobox123'})['token']
            code = inventory_code('KK2')
            prepared = call('/api/agent/chat', {'message': 'I want to borrow ' + code + ' at KK2'}, a['token'], raw=True)
            assert 'confirm_borrow' in prepared and code in prepared and 'LOC-KK2' in prepared, prepared
            assert call('/api/me', token=a['token'])['user']['openRecord'] is None
            wrong_preparation = call('/api/agent/chat', {'message': 'I want to borrow ' + code + ' at KK3'}, a['token'], raw=True)
            assert 'confirm_borrow' not in wrong_preparation and 'WRONG_HUB' in wrong_preparation, wrong_preparation
            call('/api/borrow', {'containerId': code, 'locId': 'LOC-KK9'}, a['token'], expected=400)
            call('/api/borrow', {'containerId': code, 'locId': 'LOC-KK3'}, a['token'], expected=409)
            loan = call('/api/borrow', {'containerId': code, 'locId': 'LOC-KK2'}, a['token'])['record']
            assert loan['dueTime'] - loan['borrowTime'] == 72 * 3600 and hubs()['KK2']['stock'] == 9
            stock_stats = call('/api/stats')['stats']
            assert stock_stats['boxesTotal'] == 110 and stock_stats['boxesAvailable'] == 109 and stock_stats['boxesOut'] == 1
            call('/api/borrow', {'containerId': inventory_code('KK3'), 'locId': 'LOC-KK3'}, a['token'], expected=409)
            passed('KK9 student borrows at KK2; exact 72-hour deadline; wrong hub and second loan rejected')
            for _ in range(60):
                if 'MOCK' in (work / 'borrow_email_outbox.txt').read_text(): break
                time.sleep(.05)
            emails = list((work / 'mail_outbox').glob('*.txt'))
            assert len(emails) == 1
            email = emails[0].read_text(encoding='utf-8')
            assert loan['dueLabel'] in email and 'calendar.google.com/calendar/render' in email
            assert 'workflowkk9@siswa.um.edu.my' in email and 'MOCK EMAIL' in email
            passed('Borrowing automatically creates a mock email with the exact deadline and calendar link')
            calendar = call('/api/borrow/calendar?id=' + loan['recordId'], token=a['token'], raw=True)
            expected_date = dt.datetime.fromtimestamp(loan['dueTime'], dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
            assert 'DTSTART:' + expected_date in calendar and 'BEGIN:VCALENDAR\r\n' in calendar
            for line in calendar.split('\r\n'): assert len(line.encode('utf-8')) <= 75
            call('/api/borrow/calendar?id=' + loan['recordId'], token=b['token'], expected=401)
            passed('Authorized ICS download has the saved UTC deadline; another student cannot download it')
            call('/api/return', {'locId': 'LOC-KK3', 'photo': 'data:image/jpeg;base64,invalid', 'photoHash': '1' * 64}, a['token'], expected=422)
            call('/api/return', {'locId': 'LOC-KK13', 'photo': photo}, a['token'], expected=400)
            mode('mock', 'no-container')
            call('/api/return', {'locId': 'LOC-KK3', 'photo': photo}, a['token'], expected=422)
            mode('mock', 'error')
            call('/api/return', {'locId': 'LOC-KK3', 'photo': photo}, a['token'], expected=503)
            assert GeminiStub.requests_seen == 0 and call('/api/me', token=a['token'])['user']['openRecord']
            passed('Mock accept/reject/failure modes make no provider calls and failed checks preserve the loan')
            mode('live')
            for outcome, status in [('reject', 422), ('malformed', 503), ('error', 503)]:
                GeminiStub.outcome = outcome
                call('/api/return', {'locId': 'LOC-KK3', 'photo': photo}, a['token'], expected=status)
                assert hubs()['KK2']['stock'] == 9 and hubs()['KK3']['stock'] == 10
            GeminiStub.outcome = 'accept'
            returned = call('/api/return', {'locId': 'LOC-KK3', 'photo': photo, 'photoHash': '1' * 64}, a['token'])
            assert returned['verification']['mode'] == 'gemini' and returned['pointsEarned'] == 10
            assert hubs()['KK2']['stock'] == 9 and hubs()['KK3']['stock'] == 11
            assert returned['record']['returnLocId'] == 'LOC-KK3'
            passed('Gemini HTTP contract handles reject/malformed/503 and accepts a cross-hub KK2-to-KK3 return')
            mode('mock')
            second = call('/api/borrow', {'containerId': inventory_code('KK4'), 'locId': 'LOC-KK4'}, b['token'])['record']
            call('/api/return', {'locId': 'LOC-KK5', 'photo': photo, 'photoHash': '2' * 64}, b['token'], expected=422)
            assert call('/api/me', token=b['token'])['user']['openRecord']
            passed('Server photo fingerprint rejects replay even when the client changes its hash')
            call('/api/admin/hub-stock', {'locId': 'LOC-KK6', 'stock': 0}, a['token'], expected=401)
            call('/api/admin/hub-stock', {'locId': 'LOC-KK9', 'stock': 10}, admin, expected=400)
            call('/api/admin/hub-stock', {'locId': 'LOC-KK6', 'stock': -1}, admin, expected=400)
            call('/api/admin/hub-stock', {'locId': 'LOC-KK6', 'stock': 0}, admin)
            assert hubs()['KK6']['stock'] == 0
            assert call('/api/stats')['stats']['boxesTotal'] == 100
            call('/api/borrow', {'containerId': 'KK6-01', 'locId': 'LOC-KK6'}, c['token'], expected=409)
            call('/api/admin/hub-stock', {'locId': 'LOC-KK6', 'stock': 2}, admin)
            assert hubs()['KK6']['stock'] == 2
            assert call('/api/stats')['stats']['boxesTotal'] == 102
            invariant()
            passed('Only committee can adjust stock; no-hub/invalid stock is rejected; checked-out stock remains consistent')
            third = call('/api/borrow', {'containerId': inventory_code('KK7'), 'locId': 'LOC-KK7'}, c['token'])['record']
            # Exercise restart, late and blocked rules using isolated persisted fixtures.
            stop()
            now = int(time.time()); lines = []
            for line in (work / 'records.txt').read_text().splitlines():
                fields = line.split('|')
                if fields[0] in [second['recordId'], third['recordId']]:
                    hours = 250 if fields[0] == second['recordId'] else 80
                    fields[5] = str(now - hours * 3600); fields[6] = str(now - hours * 3600 + 72 * 3600)
                lines.append('|'.join(fields))
            (work / 'records.txt').write_text('\n'.join(lines) + '\n')
            before_count = len((work / 'containers.txt').read_text().splitlines())
            start()
            a = call('/api/auth/login', {'email': 'workflowkk9@siswa.um.edu.my', 'password': 'test-only-password'})
            b = call('/api/auth/login', {'email': 'workflowkk13@siswa.um.edu.my', 'password': 'test-only-password'})
            c = call('/api/auth/login', {'email': 'workflowkk1@siswa.um.edu.my', 'password': 'test-only-password'})
            admin = call('/api/auth/login', {'email': 'admin@um.edu.my', 'password': 'ecobox123'})['token']
            assert len((work / 'containers.txt').read_text().splitlines()) == before_count and hubs()['KK6']['stock'] == 2
            assert call('/api/borrow/calendar?id=' + loan['recordId'], token=a['token'], raw=True) == calendar
            assert b['user']['status'] == 'BLOCKED'
            reminders = call('/api/admin/reminders', token=admin)['reminders']
            assert reminders
            reminder = reminders[0]
            call('/api/admin/reminders/send', {'recordId': reminder['recordId'], 'loanDay': reminder['loanDay'], 'mode': 'send'}, admin)
            passed('Existing overdue reminder queue still sends through the local mock mail service')
            call('/api/return', {'locId': 'LOC-KK5', 'photo': photo_b}, b['token'], expected=403)
            late = call('/api/return', {'locId': 'LOC-KK8', 'photo': photo_b}, c['token'])
            assert late['pointsEarned'] == 0 and late['record']['returnLocId'] == 'LOC-KK8'
            call('/api/admin/unblock', {'studentEmail': 'workflowkk13@siswa.um.edu.my'}, admin)
            assert call('/api/me', token=b['token'])['user']['status'] == 'ACTIVE'
            invariant()
            passed('Restart preserves inventory, hub adjustments and calendars; late return earns zero points; day-10 block and committee return work')
            photo_list = call('/api/admin/return-photos', token=admin)['photos']
            assert photo_list and (work / 'return_photos' / (loan['recordId'] + '.jpg')).is_file()
            report = call('/api/admin/report/esg', {}, admin)['content']
            assert 'KK' in report and 'faculty' not in report.lower()
            serialized = json.dumps(call('/api/admin/overview', token=admin))
            assert 'faculty' not in serialized.lower()
            passed('Committee photo review/reporting remain available and no faculty fields remain in API payloads')
            # Live mode without SMTP credentials must keep the loan and durable retry entry.
            mode('live')
            call('/api/borrow', {'containerId': inventory_code('KK10'), 'locId': 'LOC-KK10'}, a['token'])
            for _ in range(60):
                text = (work / 'borrow_email_outbox.txt').read_text()
                if 'Delivery failed' in text: break
                time.sleep(.05)
            assert 'Delivery failed' in text, text + '\nSERVER LOG:\n' + (work / 'server.log').read_text(errors='ignore')
            assert call('/api/me', token=a['token'])['user']['openRecord']
            passed('Unavailable live mail credentials leave a durable retry and do not roll back borrowing')
            assert not any('integration-placeholder-key' in p.read_text(errors='ignore') for p in work.glob('*_log.txt'))
            passed('Provider credentials do not enter application logs')
            stop(); env['GEMINI_API_KEY'] = ''; start()
            a = call('/api/auth/login', {'email': 'workflowkk9@siswa.um.edu.my', 'password': 'test-only-password'})
            call('/api/return', {'locId': 'LOC-KK11', 'photo': photo_c}, a['token'], expected=503)
            assert call('/api/me', token=a['token'])['user']['openRecord']
            passed('Missing Gemini key in live mode gives a clear service error while other application features continue')
            # Upgrade an old pipe-delimited account without inventing its residential college.
            stop(); work = work / 'legacy'; work.mkdir(); mode('mock')
            (work / 'users.txt').write_text('STUDENT|LEGACY|Legacy Student|legacy@siswa.um.edu.my|Old course field|20|60|2|ACTIVE\n')
            (work / 'containers.txt').write_text('WS-01|AVAILABLE|2\n')
            (work / 'locations.txt').write_text('LOC-NOVI|Original counter|KPS|3.1202745|101.6562345|1|08:00-20:00\n')
            (work / 'records.txt').write_text(f'REC-101|LEGACY|WS-01|LOC-NOVI|LOC-NOVI|{now-10000}|{now+249200}|{now-9000}|old-hash|RETURNED\n')
            start()
            legacy = call('/api/auth/login', {'email': 'legacy@siswa.um.edu.my', 'password': 'ecobox123'})
            assert legacy['user']['kkCode'] == 'UNASSIGNED' and legacy['user']['points'] == 0 and legacy['user']['cycles'] == 0
            assert legacy['user']['history'] == []
            assert 'REC-101' in (work / 'migration_backup_v32/records.txt').read_text()
            assert (work / 'migration_backup_v21/users.txt').is_file()
            call('/api/borrow', {'containerId': inventory_code('KK2'), 'locId': 'LOC-KK2'}, legacy['token'], expected=400)
            call('/api/me/college', {'kkCode': 'KK9'}, legacy['token'])
            call('/api/borrow', {'containerId': inventory_code('KK2'), 'locId': 'LOC-KK2'}, legacy['token'])
            call('/api/return', {'locId': 'LOC-KK3', 'photo': photo_c}, legacy['token'])
            assert 'Old course field' not in (work / 'users.txt').read_text()
            count = len((work / 'containers.txt').read_text().splitlines()); stock = hubs()['KK2']['stock']
            stop(); start()
            assert len((work / 'containers.txt').read_text().splitlines()) == count and hubs()['KK2']['stock'] == stock
            passed('Legacy accounts are preserved, pilot history is backed up and excluded from KK totals; KK choice and repeated restarts are safe')
        finally:
            stop(); log.close(); stub.shutdown()
    target = ROOT / 'tests/WORKFLOW-RESULTS.txt'
    target.write_text('\n'.join('PASS: ' + x for x in RESULTS) + '\n\nReal Gmail delivery and Gemini accuracy require the user’s credentials; external contracts were exercised using local fixtures.\n', encoding='utf-8')
    print(f'Completed {len(RESULTS)} workflow checks. Results: {target}', flush=True)


if __name__ == '__main__':
    main()
