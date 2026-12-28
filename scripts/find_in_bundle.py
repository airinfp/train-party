import sys, re, io, os, json
path = sys.argv[1]
terms = sys.argv[2:]
s = open(path, encoding='utf-8', errors='ignore').read()
print('LEN', len(s))
for term in terms:
    idx = [m.start() for m in re.finditer(re.escape(term), s)]
    print(f'\n=== {term} ({len(idx)}) ===')
    for i in idx[:12]:
        frag = s[max(0, i-350): i+900].replace('\n', ' ')
        print(f'--- @{i}\n{frag}')
