import json, sys, collections, re
sys.stdout.reconfigure(encoding='utf-8')
evs = json.load(open(sys.argv[1], encoding='utf-8'))
mode = sys.argv[2] if len(sys.argv) > 2 else 'types'
if mode == 'types':
    c = collections.Counter(); cp = collections.Counter()
    for e in evs:
        g = e.get('game')
        if not g: continue
        c[g.get('type')] += 1; cp[(g.get('type'), g.get('params'))] += 1
    for k, n in c.most_common(): print(n, k)
    print('--- with params')
    for (k, p), n in cp.most_common(): print(n, k, '/', p)
elif mode == 'focus':
    pat = re.compile(r'card\.used|card\.effect_resolved|hp|damage|lose|heal|game\.(?!phase_changed|turn_changed)|card\.revealed|card\.drawn|skill\.(used|resolved)|alliance|dying|final|settlement|eliminated|round', re.I)
    for e in evs:
        if 'snapshot' in e and len(e) <= 8: continue
        g = e.get('game') or {}
        typ = g.get('type', '')
        txt = e.get('render_text', '').replace('\n', ' | ')
        if typ and (pat.search(typ) or typ in ('card.used','card.effect_resolved')) or (not typ and txt and ('失去' in txt or '回复' in txt or '离场' in txt or '濒死' in txt or '回合' in txt or '轮' in txt)):
            print(f"{e.get('source_seq')}/{e.get('state_seq')} [{typ}/{g.get('params','')}] {txt[:420]}")
