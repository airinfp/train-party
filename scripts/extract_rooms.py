import json, sys, collections, os, re
sys.stdout.reconfigure(encoding='utf-8')
p, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
lines = open(p, encoding='utf-8', errors='replace').read().splitlines()
rooms = collections.defaultdict(lambda: {'snapts': {}, 'events': {}, 'other': []})
for ln, line in enumerate(lines, 1):
    try: r = json.loads(line)
    except: continue
    if r.get('dir') != 'recv' or 'payload' not in r: continue
    m = re.search(r'room_id=(\d+)', r.get('ws') or '')
    ws_room = m.group(1) if m else ''
    try: d = json.loads(r['payload'])
    except Exception:
        rooms['bad_payload']['other'].append((r.get('t'), len(r.get('payload') or '')))
        continue
    if not isinstance(d, dict): continue
    rid = None
    if 'snapshot' in d and isinstance(d['snapshot'], dict):
        w = d['snapshot']
        inner = w.get('snapshot', {})
        rid = str(w.get('room_id') or inner.get('room_id') or ws_room or '')
        if rid:
            seq = int(w.get('state_seq') or inner.get('state_seq') or 0)
            rooms[rid]['snapts'][seq] = (r.get('t'), w)
    elif 'presentation_events' in d:
        for e in d['presentation_events'].get('events', []):
            # room id often inside snapshot event
            rid2 = None
            rid2 = str((e.get('snapshot') or {}).get('room_id') or ws_room or '')
            if rid2:
                rooms[rid2]['events'][int(e.get('source_seq') or e.get('seq') or 0)] = e
            else:
                rooms['unknown']['events'][int(e.get('source_seq') or e.get('seq') or 0)] = e
    elif 'player_speech' in d or 'npc_response_started' in d or 'player_speech_ack' in d or 'nq_options' in d:
        rooms['chat']['other'].append((r.get('t'), d))
for rid, R in rooms.items():
    seqs = sorted(R['snapts'])
    print(f'ROOM {rid}: snapshots={len(seqs)} seq {seqs[:1]}..{seqs[-1:]} events={len(R["events"])}')
    if not seqs: continue
    last = R['snapts'][seqs[-1]][1]
    json.dump(last, open(os.path.join(outdir, f'room_{rid}_last_snapshot.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    evs = [R['events'][k] for k in sorted(R['events'])]
    json.dump(evs, open(os.path.join(outdir, f'room_{rid}_events.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('  event kinds:', collections.Counter(e.get('kind') for e in evs).most_common())
    s = last.get('snapshot', last)
    pub = s.get('view', {}).get('public', {})
    print('  players:', [(x.get('id'), x.get('hero_id'), x.get('snack_count'), x.get('alive'), x.get('hand_count')) for x in pub.get('players', [])])
    print('  round', s.get('round_count'), 'turn', s.get('turn_count'), 'phase', pub.get('phase'), 'settlement', bool(s.get('settlement')))
# chat
print('CHAT messages', len(rooms['chat']['other']))
print('BAD payloads', len(rooms['bad_payload']['other']), 'max length', max((x[1] for x in rooms['bad_payload']['other']), default=0))
json.dump(rooms['chat']['other'], open(os.path.join(outdir, 'chat_messages.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
