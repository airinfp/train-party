import json, sys, re, collections
sys.stdout.reconfigure(encoding='utf-8')
evs = json.load(open(sys.argv[1], encoding='utf-8'))
mode = sys.argv[2] if len(sys.argv) > 2 else 'compact'
kind = collections.Counter()
for e in evs:
    if 'snapshot' in e and len(e) <= 8:
        kind['SNAPSHOT'] += 1
        if mode == 'full':
            print(e.get('source_seq'), e.get('state_seq'), 'SNAPSHOT', e['snapshot'].get('boundary'))
        continue
    typ = ''
    if 'game' in e: typ = e['game'].get('type', '') + (('/' + str(e['game'].get('params'))) if e['game'].get('params') else '')
    elif 'talk' in e: typ = 'TALK'
    elif 'sticker' in e: typ = 'STICKER'
    elif 'alliance_invitation' in e or 'alliance_invitation_result' in e: typ = 'ALLIANCE'
    elif 'identification' in e: typ = 'IDENTIFY'
    elif 'legal_action' in str(list(e)): typ = 'OTHER'
    kind[typ] += 1
    txt = e.get('render_text', '')
    if mode == 'full':
        print(f"{e.get('source_seq')}/{e.get('state_seq')} [{typ}] {txt}")
        if typ.startswith('card.') or not txt:
            print('   JSON', json.dumps(e, ensure_ascii=False)[:500])
print('\nKINDS', kind)
