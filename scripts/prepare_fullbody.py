import os, glob, json, sys
from PIL import Image
sys.stdout.reconfigure(encoding='utf-8')
root = 'train-party/recording'; out = 'train-party/app/public/assets/heroes/full'; os.makedirs(out, exist_ok=True)
loc = json.load(open(glob.glob(root + '/assets/fetch/*zh-cn.json')[0], encoding='utf-8-sig'))
files = glob.glob(root + '/assets/img/*')
for key, url in loc.items():
    if not key.startswith('hero_fullbody_') or not url: continue
    hero = key.replace('hero_fullbody_', '')
    fn = url.split('/')[-1]
    p = next((f for f in files if fn in os.path.basename(f)), None)
    if not p: print('MISS', hero, fn); continue
    im = Image.open(p).convert('RGBA')
    # 裁掉官方立绘四周的透明留白（不裁掉任何角色像素，只缩紧包围盒），保持原始官方美术
    bbox = im.getbbox()
    if bbox:
        l, t, r, b = bbox; pad = 10
        im = im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))
    im.thumbnail((420, 420), Image.LANCZOS)
    dst = os.path.join(out, hero + '.png'); im.save(dst, 'PNG', optimize=True)
    print(hero, im.size, os.path.getsize(dst))
print('done', len(os.listdir(out)))
