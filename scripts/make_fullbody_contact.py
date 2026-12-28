import json, glob, os, sys
from PIL import Image, ImageDraw
sys.stdout.reconfigure(encoding='utf-8')
root = 'train-party/recording'
loc = json.load(open(glob.glob(root + '/assets/fetch/*zh-cn.json')[0], encoding='utf-8-sig'))
files = glob.glob(root + '/assets/img/*')
keys = [k for k in loc if k.startswith('hero_fullbody_') and loc[k]]
print('fullbody keys', keys)
cell_w, cell_h = 240, 360
cols = 5
rows = (len(keys) + cols - 1) // cols
sheet = Image.new('RGB', (cell_w * cols, (cell_h + 26) * rows), (30, 33, 78))
d = ImageDraw.Draw(sheet)
for i, k in enumerate(sorted(keys)):
    fn = loc[k].split('/')[-1]
    p = next((f for f in files if fn in os.path.basename(f)), None)
    if not p: print('missing', k); continue
    im = Image.open(p).convert('RGBA'); print(k, os.path.basename(p), im.size)
    im.thumbnail((cell_w - 12, cell_h - 12), Image.LANCZOS)
    bg = Image.new('RGBA', (cell_w, cell_h), (60, 64, 120, 255)); bg.alpha_composite(im, ((cell_w - im.width)//2, cell_h - im.height))
    x = (i % cols) * cell_w; y = (i // cols) * (cell_h + 26)
    sheet.paste(bg.convert('RGB'), (x, y)); d.text((x + 8, y + cell_h + 5), k.replace('hero_fullbody_', ''), fill='white')
out = root + '/contact_fullbody.jpg'; sheet.save(out, quality=88); print('saved', out)
