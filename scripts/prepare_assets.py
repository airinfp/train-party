import os, glob, json, re, sys
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'recording', 'assets', 'img')
OUT = os.path.join(ROOT, 'app', 'public', 'assets')
os.makedirs(os.path.join(OUT, 'heroes'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'cards'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'ui'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'bg'), exist_ok=True)
files = glob.glob(os.path.join(SRC, '*'))
loc = json.load(open(glob.glob(os.path.join(ROOT, 'recording', 'assets', 'fetch', '*zh-cn.json'))[0], encoding='utf-8-sig'))

def find_file(token):
    for p in files:
        if token in os.path.basename(p): return p
    return None

def convert(src, dst, fmt='PNG', max_size=None, bg=(0,0,0,0)):
    im = Image.open(src)
    if fmt == 'JPEG' or fmt == 'JPG':
        if im.mode in ('RGBA','LA','P'):
            im = im.convert('RGBA'); base = Image.new('RGB', im.size, (22,26,66)); base.paste(im, mask=im.split()[-1]); im = base
        else: im = im.convert('RGB')
        if max_size: im.thumbnail((max_size, max_size), Image.LANCZOS)
        im.save(dst, 'JPEG', quality=88, optimize=True)
    else:
        im = im.convert('RGBA')
        if max_size: im.thumbnail((max_size, max_size), Image.LANCZOS)
        im.save(dst, 'PNG', optimize=True)

# 1 heroes
heroes = ['aventurine','blade','danheng','evernight','firefly','guiji','huohua','kafka','march7th','silverwolf','sparkle','sunday','yaoguang','trailblazer_female','trailblazer_male']
for h in heroes:
    url = loc.get(f'hero_avatar_portrait_{h}', '')
    if not url: print('NO URL', h); continue
    token = url.rstrip('/').split('/')[-1].split('.')[0]
    p = find_file(token)
    if not p: print('NO FILE', h, token); continue
    convert(p, os.path.join(OUT, 'heroes', h + '.png'), 'PNG', 420)
print('heroes done')

# 2 cards
card_files = {}
for p in files:
    b = os.path.basename(p)
    m = re.search(r'card_([a-z_]+?)_(?:red|blue|orange)\.', b)
    if m and m.group(1) != 'back':
        card_files[m.group(1)] = p
for kind, p in card_files.items():
    convert(p, os.path.join(OUT, 'cards', kind + '.png'), 'PNG', 420)
    print('card', kind, '<-', os.path.basename(p))

# 3 backgrounds / UI by token mappings
mapping = {
    'battle_background': ('bg/battle.jpg', 'JPG', 1800),
    'kv_bg.': ('bg/lobby.jpg', 'JPG', 1800),
    'result_background': ('bg/result.jpg', 'JPG', 1800),
    'collection_bg': ('bg/collection.jpg', 'JPG', 1600),
    'pick_bg': ('bg/pick.jpg', 'JPG', 1800),
    'loading_page_bg': ('bg/loading.jpg', 'JPG', 1600),
    'battle_table': ('ui/table.png', 'PNG', 1100),
    'card_back': ('ui/card_back.png', 'PNG', 360),
    'btn-start.': ('ui/btn_start.png', 'PNG', 600),
    'btn-start-hover': ('ui/btn_start_hover.png', 'PNG', 600),
    'panel-rule': ('ui/panel_rule.png', 'PNG', 1000),
    'panel-grid-frame': ('ui/panel_grid.png', 'PNG', 800),
    'dialog-panel.ad5': ('ui/dialog_panel.png', 'PNG', 1400),
    'chat-panel.417': ('ui/chat_panel.png', 'PNG', 700),
    'input-background': ('ui/input_bg.png', 'PNG', 900),
    'ally-icon': ('ui/ally_icon.png', 'PNG', 200),
    'locked-ticket': ('ui/locked_ticket.png', 'PNG', 400),
    'item-frame': ('ui/item_frame.png', 'PNG', 300),
    'collection_detail_bg': ('ui/collection_detail_bg.png', 'PNG', 900),
    'result_dialog_panel': ('ui/result_dialog.png', 'PNG', 1000),
    'result_winner_bg': ('ui/result_winner_bg.png', 'PNG', 400),
    'result_card_glow': ('ui/result_glow.png', 'PNG', 400),
    'avatar_self_static': ('ui/avatar_self.png', 'PNG', 300),
    'avatar_default_static': ('ui/avatar_default.png', 'PNG', 300),
    'pick_team_mask': ('ui/pick_mask.png', 'PNG', 300),
    'pick_team_empty': ('ui/pick_empty.png', 'PNG', 600),
    'pick_team_frame': ('ui/pick_frame.png', 'PNG', 300),
    'a2cdd11670-backplate': ('ui/backplate.png', 'PNG', 800),
    '3af0c9aae4-showtime_band_down': ('ui/band_down.png', 'PNG', 800),
    'a76ee969b7-showtime_band_up': ('ui/band_up.png', 'PNG', 800),
    'f8a6797fa4-showtime_band_up_two': ('ui/band_up2.png', 'PNG', 800),
    'a769860210-showtime_band_solo': ('ui/band_solo.png', 'PNG', 800),
    '8b0b3fd5cf-panel-bg': ('ui/panel_bg.png', 'PNG', 600),
    'e38917f488-modal-panel': ('ui/modal_panel.png', 'PNG', 1000),
    'be5d387426-modal-tip-panel': ('ui/tip_panel.png', 'PNG', 900),
    '4207025db4-modal-title-bar': ('ui/title_bar.png', 'PNG', 800),
    'fe7af60957-header': ('ui/header.png', 'PNG', 800),
    '2e058375a4-logo2': ('ui/logo2.png', 'PNG', 400),
}
for token, (rel, fmt, size) in mapping.items():
    p = find_file(token)
    if not p: print('MISSING', token); continue
    dst = os.path.join(OUT, rel)
    try:
        convert(p, dst, fmt, size)
        print('ui', rel, '<-', os.path.basename(p))
    except Exception as e:
        print('ERR', token, e)
# favicon
ico = find_file('favicon-mi.ico')
if ico:
    Image.open(ico).save(os.path.join(OUT, 'favicon.ico'))
# make a tiny manifest
manifest = {'heroes': sorted(os.listdir(os.path.join(OUT, 'heroes'))), 'cards': sorted(os.listdir(os.path.join(OUT, 'cards'))), 'generated': len(os.listdir(OUT + '/heroes')) + len(os.listdir(OUT + '/cards'))}
json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('TOTAL bytes', sum(os.path.getsize(os.path.join(dp, f)) for dp, dn, fn in os.walk(OUT) for f in fn))
