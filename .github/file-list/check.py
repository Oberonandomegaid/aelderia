"""Second line of defence: every file in this project must be exactly the one on the reviewed list. It cannot approve anything."""
import hashlib, json, os, subprocess, sys
here = '.github/file-list/list.json'
want = json.load(open(here, encoding='utf-8'))
want.pop(here, None)
out = subprocess.run(['git', 'ls-files', '-s', '-z'], capture_output=True, check=True).stdout.decode().split('\0')[:-1]
have, bad = set(), []
for line in out:
    info, path = line.split('\t', 1)
    if path == here:
        continue
    have.add(path)
    if info.split()[0] != '100644':
        bad.append('unusual file: ' + path)
    elif path not in want:
        bad.append('not on the list: ' + path)
    elif hashlib.sha256(open(path, 'rb').read()).hexdigest() != want[path]:
        bad.append('changed: ' + path)
bad += ['missing: ' + p for p in set(want) - have]
print('\n'.join(sorted(bad)[:50]) or 'All %d files match the reviewed list.' % len(have))
sys.exit(1 if bad or len(have) < 100 else 0)
