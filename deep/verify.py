"""Show the passage behind a flag, so it can be confirmed in the paper's own words.
python verify.py <folder> <PMCID> <regex> [<regex> ...]"""
import sys, re, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scan
folder, pid = sys.argv[1], sys.argv[2]
t, tabs, ab, refs = scan.read(os.path.join(folder, pid + '.xml'))
print(f'### {pid}  {len(t)} characters, {len(tabs)} tables')
for pat in sys.argv[3:]:
    hits = list(re.finditer(pat, t))
    print(f'--- "{pat}": {len(hits)} match(es)')
    for m in hits[:4]:
        print('   >', scan.squash(t[max(0, m.start() - 280):m.start() + 260])[:520])
