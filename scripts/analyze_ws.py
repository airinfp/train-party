import json, sys, collections, os, re
sys.stdout.reconfigure(encoding='utf-8')
p = sys.argv[1]
outdir = sys.argv[2] if len(sys.argv) > 2 else None
lines = open(p, encoding='utf-8', errors='replace').read().splitlines()
print('lines', len(lines))
byurl = collections.Counter(); dirc = collections.Counter(); topkeys = collections.Counter()
records = []
errors = 0
for ln, line in enumerate(lines, 1):
    try:
        r = json.loads(line)
    except Exception as e:
        errors += 1; continue
    byurl[r.get('ws')] += 1; dirc[r.get('dir')] += 1
    if r.get('dir') == 'recv' and 'payload' in r:
        try:
            d = json.loads(r['payload'])
        except Exception:
            continue
        ks = tuple(sorted(d.keys())) if isinstance(d, dict) else ('list',)
        topkeys[ks] += 1
        records.append((ln, r.get('t'), r.get('ws'), d))
print('errors', errors, 'dir', dirc)
print('urls', byurl)
print('topkeys', topkeys.most_common(20))
# summarize each nice payload
for ln, t, ws, d in records:
    if not isinstance(d, dict): continue
    if set(d) <= {'heartbeat'} or set(d) <= {'pong'} or set(d) <= {'acked'}:
        continue
    desc = []
    for k in d:
        v = d[k]
        if k == 'snapshot':
            inner = v.get('snapshot', v) if isinstance(v, dict) else {}
            desc.append('snapshot:' + ':'.join(str(inner.get(x)) for x in ['room_id','turn_count','state_seq','phase']) + ('' if not inner.get('settlement') else ' SETTLE:'+str(inner.get('settlement',{}).get('phase'))))
        elif k == 'events':
            kinds = []
            for e in v:
                kind = e.get('kind')
                kinds.append(kind)
            desc.append('events[' + str(len(v)) + ']:' + ','.join(kinds))
        elif isinstance(v, dict):
            desc.append(k + ':' + ','.join(list(v)[:6]))
        else:
            desc.append(k + '=' + str(v)[:80])
    if any(not x.startswith('acked') for x in desc) or True:
        print(ln, t, (ws or '').split('room_id=')[-1], ' | '.join(desc)[:600])
