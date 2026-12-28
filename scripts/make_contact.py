import json, glob, os, sys, re
from PIL import Image, ImageDraw
sys.stdout.reconfigure(encoding='utf-8')
root = 'train-party/recording'
loc = json.load(open(glob.glob(root + '/assets/fetch/*zh-cn.json')[0], encoding='utf-8-sig'))
imgs = {os.path.basename(p): p for p in glob.glob(root + '/assets/img/*')}
def find(url):
    if not url: return None
    h = url.rstrip('/').split('/')[-1].split('.')[0]
    for name, p in imgs.items():
        if h in name: return p
    return None
heroes = ['aventurine','blade','danheng','evernight','firefly','guiji','huohua','kafka','march7th','silverwolf','sparkle','sunday','yaoguang','trailblazer_female','trailblazer_male']
for kind in ['portrait','fullbody','strip']:
    files = [(h, find(loc.get(f'hero_avatar_{kind}_{h}'))) for h in heroes]
    print(kind, [(h, os.path.basename(f) if f else None) for h, f in files])
    cell = 220
    sheet = Image.new('RGB', (cell*5, (cell+30)*3), (32, 36, 76))
    d = ImageDraw.Draw(sheet)
    for i, (h, f) in enumerate(files):
        if not f: continue
        try:
            im = Image.open(f).convert('RGBA')
            im.thumbnail((cell-10, cell-10))
            x = (i%5)*cell; y = (i//5)*(cell+30)
            # checkerboard
            bg = Image.new('RGBA', (cell, cell), (70, 75, 115, 255))
            bg.alpha_composite(im, ((cell-im.width)//2, (cell-im.height)//2))
            sheet.paste(bg.convert('RGB'), (x, y))
            d.text((x+8, y+cell+4), f'{h} [{kind}]', fill='white')
        except Exception as e: print('err', h, e)
    outp = f'{root}/contact_{kind}.jpg'
    sheet.save(outp, quality=85)
    print('saved', outp)
