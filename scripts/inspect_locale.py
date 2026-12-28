import sys, json, re
p = sys.argv[1]
d = json.load(open(p, encoding='utf-8-sig'))
print('COUNT', len(d))
pat = sys.argv[2] if len(sys.argv) > 2 else ''
for k, v in d.items():
    if pat and not re.search(pat, k, re.I):
        continue
    s = str(v).replace('\n', ' ')[:260]
    print(f'{k} = {s}')
