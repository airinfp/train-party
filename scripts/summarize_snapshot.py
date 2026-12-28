import json, sys, re
sys.stdout.reconfigure(encoding='utf-8')
w = json.load(open(sys.argv[1], encoding='utf-8'))
s = w.get('snapshot', w)
print('WRAPPER', {k: v for k, v in w.items() if k != 'snapshot'})
print('TOP', {k: v for k, v in s.items() if k not in ('view', 'legal_actions', 'action_presentations')})
v = s.get('view', {})
print('\nPRIVATE', json.dumps(v.get('private'), ensure_ascii=False, indent=1)[:6000])
pub = v.get('public', {})
print('\nPUBLIC keys', list(pub))
for p in pub.get('players', []):
    print('\nPLAYER', json.dumps(p, ensure_ascii=False, indent=1)[:5000])
print('\nOTHER PUBLIC')
for k, val in pub.items():
    if k == 'players': continue
    js = json.dumps(val, ensure_ascii=False)
    print(k, js[:3000])
print('\nLEGAL ACTIONS', json.dumps(s.get('legal_actions'), ensure_ascii=False, indent=1)[:12000])
print('\nPRESENTATIONS', json.dumps(s.get('action_presentations'), ensure_ascii=False, indent=1)[:9000])
