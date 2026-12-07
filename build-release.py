from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
from datetime import datetime
from tempfile import TemporaryDirectory
import subprocess

base = Path(__file__).resolve().parent
commands = [['node', '--check', 'omniai-checkin.js'], ['node', '--check', 'test.js'], ['node', 'test.js']]
outputs = []
for command in commands:
    p = subprocess.run(command, cwd=base, capture_output=True, text=True)
    outputs.append('$ ' + ' '.join(command) + '\n' + p.stdout + p.stderr)
    print(p.stdout, end='')
    if p.returncode:
        print(p.stderr)
        raise SystemExit(p.returncode)
report = '# OmniAI 1.0.0 发布验证\n\n' + datetime.now().astimezone().isoformat(timespec='seconds') + '\n\n'
report += '所有请求均为离线 VM mock；未执行真实登录/签到、未在 Surge 实机运行。\n\n'
report += '独立审查发现的 JSC clearTimeout 缺失问题已修复，并纳入回归；旧 Surge 版本不支持，配置/流量查看的凭据保护仍由使用者负责。\n\n'
report += '```text\n' + '\n'.join(outputs) + '\n```\n'
(base / 'TEST-RESULTS.md').write_text(report, encoding='utf-8')
names = ['.gitignore', 'OmniAI.sgmodule', 'omniai-checkin.js', 'README.md', 'encode-parameters.html', 'test.js', 'API-NOTES.md', 'TEST-RESULTS.md', 'build-release.py']
manifest = ''.join(sha256((base/n).read_bytes()).hexdigest() + '  ' + n + '\n' for n in names)
(base/'SHA256SUMS').write_text(manifest, encoding='utf-8')
names.append('SHA256SUMS')
archive = base / 'OmniAI-Surge-Checkin-v1.0.0.zip'
with ZipFile(archive, 'w', ZIP_DEFLATED) as z:
    for n in names:
        z.write(base/n, n)
with ZipFile(archive) as z:
    assert z.testzip() is None
    assert z.namelist() == names
    for n in names:
        assert z.read(n) == (base/n).read_bytes()
    with TemporaryDirectory(prefix='omniai-release-', dir='/tmp') as d:
        z.extractall(d)
        p = subprocess.run(['node', 'test.js'], cwd=d, capture_output=True, text=True)
        if p.returncode:
            print(p.stdout + p.stderr)
            raise SystemExit(p.returncode)
        print('独立解压回归：' + p.stdout.strip().splitlines()[-1])
print('Archive: ' + str(archive))
print('Files: ' + str(len(names)))
print('Bytes: ' + str(archive.stat().st_size))
print('SHA256: ' + sha256(archive.read_bytes()).hexdigest())
