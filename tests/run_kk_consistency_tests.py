"""KK-only counters, retired identifiers, active-loan migration and distance API checks."""
import base64
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def main():
    info = subprocess.run(['java', '-XshowSettings:properties', '-version'], capture_output=True, text=True)
    home = Path(next(line.split('=', 1)[1].strip() for line in (info.stdout + info.stderr).splitlines() if 'java.home =' in line))
    suffix = '.exe' if os.name == 'nt' else ''
    java, javac = str(home / ('bin/java' + suffix)), str(home / ('bin/javac' + suffix))
    checks = []
    def passed(text): checks.append(text); print('PASS:', text, flush=True)
    with tempfile.TemporaryDirectory(prefix='ecobox-kk-consistency-') as directory:
        work = Path(directory); classes = work / 'classes'; classes.mkdir()
        subprocess.run([javac, '--release', '17', '-encoding', 'UTF-8', '-d', str(classes), *map(str, sorted((ROOT / 'java/src/ecobox').glob('*.java')))], check=True)
        now = int(time.time())
        (work / 'schema_version.txt').write_text('2\n')
        (work / 'config.txt').write_text('OSM_ROUTING=off\nAUTO_EMAIL=off\n')
        (work / 'users.txt').write_text('ADMIN|A001|Test PIC|admin@um.edu.my|COMMITTEE|PIC|+600000000\nSTUDENT|U001|Test Student|test@siswa.um.edu.my|KK8|999|999|999|ACTIVE\nSTUDENT|U003|Mei Ling|u2309999@siswa.um.edu.my|UNASSIGNED|99|99|99|BLOCKED\n')
        (work / 'containers.txt').write_text('WS-01|AVAILABLE|99|LOC-KK2\nWS-11|IN_USE|99|LOC-KK11\nKK8-01|AVAILABLE|99|LOC-KK8\nKK8-02|AVAILABLE|99|LOC-KK8\nKK8-03|AVAILABLE|99|LOC-KK8\n')
        (work / 'locations.txt').write_text('LOC-NOVI|Novi Cafe|KPS|3.12|101.65|0|08:00-20:00\n')
        records = [f'OLD|U001|WS-01|LOC-NOVI|LOC-NOVI|{now-100000}|{now+1000}|{now-90000}|old-photo|RETURNED', f'BLOCKED|U003|WS-11|LOC-NOVI|-|{now-11*86400}|{now-8*86400}|0|-|BORROWING']
        records += [f'ONTIME|U001|KK8-01|LOC-KK8|LOC-KK1|{now-7200}|{now+200000}|{now-3600}|p1|RETURNED', f'LATE|U001|KK8-02|LOC-KK8|LOC-KK2|{now-5*86400}|{now-2*86400}|{now-86400}|p2|RETURNED', f'PIC|U001|KK8-03|LOC-KK8|PIC-A001|{now-12*86400}|{now-9*86400}|{now-3600}|-|OVERDUE_RESOLVED']
        for i in range(25): records.append(f'NEW-{i}|U001|KK8-01|LOC-KK8|LOC-KK8|{now-10000-i*120}|{now+200000-i*120}|{now-5000-i*120}|photo-{i}|RETURNED')
        (work / 'records.txt').write_text('\n'.join(records) + '\n')
        with socket.socket() as listener: listener.bind(('127.0.0.1', 0)); port = listener.getsockname()[1]
        base = f'http://127.0.0.1:{port}'
        env = os.environ.copy()
        env.update(EXTERNAL_SERVICES_MODE='mock', GEMINI_API_KEY='', GMAIL_USER='', GMAIL_APP_PASSWORD='', SMTP_USER='', SMTP_APP_PASSWORD='', RESEND_API_KEY='', OSM_ROUTING='off', WEB_ROOT=str(ROOT / 'ai-studio-app/dist'))
        process = None
        log = (work / 'server.log').open('w')
        def call(path, data=None, token='', expected=200):
            request = urllib.request.Request(base + path, data=None if data is None else urllib.parse.urlencode(data).encode(), headers={'Authorization': 'Bearer ' + token} if token else {})
            try:
                with urllib.request.urlopen(request, timeout=20) as response: status, body = response.status, response.read()
            except urllib.error.HTTPError as error: status, body = error.code, error.read()
            assert status == expected, (path, status, expected)
            return json.loads(body)
        def start():
            nonlocal process
            process = subprocess.Popen([java, '-cp', str(classes), 'ecobox.MainApp', '--web', '--port', str(port)], cwd=work, env=env, stdout=log, stderr=log)
            for _ in range(100):
                try: call('/api/health'); return
                except (OSError, AssertionError): time.sleep(0.05)
            raise AssertionError('Server did not start')
        def stop():
            if process and process.poll() is None: process.terminate(); process.wait(timeout=10)
        def login(email): return call('/api/auth/login', {'email': email, 'password': 'ecobox123'})
        try:
            start()
            student = login('test@siswa.um.edu.my'); blocked = login('u2309999@siswa.um.edu.my'); admin = login('admin@um.edu.my')
            user = student['user']; loan = blocked['user']['openRecord']
            assert user['returnCount'] == user['cycles'] == 28 and user['borrowCount'] == 28
            assert user['plasticG'] == 840 and user['points'] == 260 and len(user['history']) == 20
            assert not any(row['recordId'] == 'OLD' for row in user['history'])
            league = call('/api/league')['league']
            assert len(league) == 13 and {row['kkCode'] for row in league} == {f'KK{i}' for i in range(1, 14)}
            assert league[0]['kkCode'] == 'KK8' and league[0]['returns'] == 26
            assert [row['kkCode'] for row in league[1:]] == [f'KK{i}' for i in range(1, 14) if i != 8]
            assert all(row['returns'] == row['plasticG'] == 0 for row in league[1:])
            assert next(row for row in league if row['kkCode'] == 'KK2')['members'] == 0
            map_colleges = call('/api/college-activity')['colleges']
            assert all(row['rank'] == 0 for row in map_colleges if row['code'] in {'KK9', 'KK13'})
            assert all(row['hub'] for row in map_colleges if row['rank'] > 0)
            assert next(row for row in map_colleges if row['code'] == 'KK13')['borrowed'] == 1
            assert next(row for row in map_colleges if row['code'] == 'KK8')['rank'] == 1
            passed('KK returns include late/PIC returns, exclude old pilot records and remain exact beyond the 20-row history limit')
            assert (work / 'migration_backup_v32/records.txt').read_text().splitlines() == records
            assert 'WS-01' in (work / 'migration_backup_v32/container-code-mapping.txt').read_text()
            assert 'LEGACY_ARCHIVED' in (work / 'records.txt').read_text()
            passed('Original data and code mappings are backed up; historical rows remain archived without inflating totals')
            assert blocked['user']['status'] == 'BLOCKED' and blocked['user']['kkCode'] == 'KK13'
            assert loan['containerId'].startswith('KK11-') and loan['borrowLocId'] == 'LOC-KK11' and loan['borrowLocName'] == 'KK11 EcoBox hub'
            assert loan['borrowTime'] == now-11*86400 and loan['dueTime'] == now-8*86400
            assert 'WS-' not in json.dumps(loan) and 'Novi' not in json.dumps(loan)
            passed('Blocked demo loan has a KK container and matching KK hub, with its original deadline and block preserved')
            for row in (work / 'containers.txt').read_text().splitlines(): assert not row.startswith('WS-')
            for code in ['WS-01', 'ws01', '1', 'box1']:
                call('/api/borrow', {'containerId': code, 'locId': 'LOC-KK2'}, student['token'], expected=400)
            assert call('/api/me', token=student['token'])['user']['openRecord'] is None
            passed('Inventory contains KK codes only; retired WS, numeric and incomplete codes cannot borrow')
            before_stock = next(h for h in call('/api/locations')['locations'] if h['zone'] == 'KK11')['stock']
            call('/api/admin/unblock', {'studentEmail': 'u2309999@siswa.um.edu.my'}, admin['token'])
            resolved = call('/api/me', token=blocked['token'])['user']
            assert resolved['returnCount'] == resolved['cycles'] == 1 and resolved['plasticG'] == 30 and resolved['points'] == 0
            hubs = call('/api/locations')['locations']
            assert next(h for h in hubs if h['zone'] == 'KK11')['stock'] == before_stock + 1
            assert sum(h['returns'] for h in hubs) == call('/api/stats')['stats']['cycles'] == 29
            passed('Committee return counts once, awards no points, restores stock and agrees with per-hub totals')
            distances = call('/api/locations?lat=3.1176356&lng=101.6572283')['locations']
            assert len(distances) == 11 and distances[0]['zone'] == 'KK2' and distances[0]['walkMeters'] == 0
            assert all('walkMeters' in h and 'walkMinutes' in h for h in distances)
            assert [h['walkMeters'] for h in distances] == sorted(h['walkMeters'] for h in distances)
            passed('All participating hubs have sorted walking distances from a selected campus starting point without API keys')
            code = next(row.split('|')[0] for row in (work / 'containers.txt').read_text().splitlines() if row.endswith('|LOC-KK2') and '|AVAILABLE|' in row)
            call('/api/borrow', {'containerId': code, 'locId': 'LOC-KK2'}, student['token'])
            subprocess.run([java, str(ROOT / 'tests/FixturePhoto.java'), str(work / 'photo.jpg')], check=True)
            photo = 'data:image/jpeg;base64,' + base64.b64encode((work / 'photo.jpg').read_bytes()).decode()
            call('/api/return', {'locId': 'LOC-KK1', 'photo': photo}, student['token'])
            returned = call('/api/me', token=student['token'])['user']
            assert returned['borrowCount'] == returned['returnCount'] == returned['cycles'] == 29 and returned['points'] == 270
            assert call('/api/stats')['stats']['cycles'] == 30
            passed('A converted KK container can borrow and return across hubs, advancing all exact counters by one')
            snapshot = (work / 'records.txt').read_text(); backup_hash = hashlib.sha256((work / 'migration_backup_v32/records.txt').read_bytes()).hexdigest()
            stop(); start()
            after = login('test@siswa.um.edu.my')['user']
            assert after['returnCount'] == 29 and after['points'] == 270
            assert (work / 'records.txt').read_text() == snapshot
            assert hashlib.sha256((work / 'migration_backup_v32/records.txt').read_bytes()).hexdigest() == backup_hash
            passed('Restarting the migration is idempotent and never overwrites the original backup')

            # A first upgrade must allocate 110 TOTAL boxes, including legacy open loans.
            stop(); work = work / 'initial-inventory'; work.mkdir()
            env['INITIAL_KK_STOCK'] = '10'
            (work / 'config.txt').write_text('OSM_ROUTING=off\nAUTO_EMAIL=off\n')
            (work / 'users.txt').write_text('ADMIN|A001|Test PIC|admin@um.edu.my|COMMITTEE|PIC|+600000000\nSTUDENT|U001|Test One|one@siswa.um.edu.my|KK2|0|0|0|ACTIVE\nSTUDENT|U002|Test Two|two@siswa.um.edu.my|KK11|0|0|0|BLOCKED\n')
            (work / 'containers.txt').write_text(''.join(
                f'WS-{i:02}|{"IN_USE" if i in (1, 11) else "AVAILABLE"}|0|LOC-KK{2 if i <= 10 else 11}\n'
                for i in range(1, 21)))
            (work / 'locations.txt').write_text('LOC-NOVI|Original counter|KPS|3.12|101.65|18|08:00-20:00\n')
            (work / 'records.txt').write_text(
                f'LOAN-1|U001|WS-01|LOC-NOVI|-|{now-3600}|{now+255600}|0|-|BORROWING\n'
                f'LOAN-2|U002|WS-11|LOC-NOVI|-|{now-11*86400}|{now-8*86400}|0|-|BORROWING\n')
            start()
            stats = call('/api/stats')['stats']
            assert stats['boxesTotal'] == 110 and stats['boxesAvailable'] == 108 and stats['boxesOut'] == 2, stats
            rows = [line.split('|') for line in (work / 'containers.txt').read_text().splitlines()]
            assert len(rows) == 110
            for hub in call('/api/locations')['locations']:
                inventory = [row for row in rows if row[3] == hub['locId']]
                assert len(inventory) == 10 and sum(row[1] == 'AVAILABLE' for row in inventory) == hub['stock']
            for email, record_id in [('one@siswa.um.edu.my', 'LOAN-1'), ('two@siswa.um.edu.my', 'LOAN-2')]:
                assert login(email)['user']['openRecord']['recordId'] == record_id
            admin = login('admin@um.edu.my')['token']
            call('/api/admin/hub-stock', {'locId': 'LOC-KK2', 'stock': 8}, admin)
            stats = call('/api/stats')['stats']
            assert stats['boxesTotal'] == 109 and stats['boxesAvailable'] == 107 and stats['boxesOut'] == 2
            assert len((work / 'containers.txt').read_text().splitlines()) == 110
            stop(); start()
            assert call('/api/stats')['stats']['boxesTotal'] == 109
            admin = login('admin@um.edu.my')['token']
            call('/api/admin/hub-stock', {'locId': 'LOC-KK2', 'stock': 9}, admin)
            assert call('/api/stats')['stats']['boxesTotal'] == 110
            assert len((work / 'containers.txt').read_text().splitlines()) == 110
            call('/api/admin/hub-stock', {'locId': 'LOC-KK2', 'stock': 10}, admin)
            assert call('/api/stats')['stats']['boxesTotal'] == 111
            stop(); start()
            stats = call('/api/stats')['stats']
            assert stats['boxesTotal'] == 111 and stats['boxesAvailable'] + stats['boxesOut'] == 111
            passed('First migration allocates 110 including borrowed boxes; retired stock is excluded, reactivation reuses rows and deliberate stock increases survive restart')
        finally: stop(); log.close()
    (ROOT / 'tests/KK-CONSISTENCY-RESULTS-v32.txt').write_text('\n'.join('PASS: ' + item for item in checks) + '\n', encoding='utf-8')


if __name__ == '__main__': main()
