from PIL import Image, ImageDraw
import glob, os, sys
sys.stdout.reconfigure(encoding='utf-8')
files = sorted(glob.glob('train-party/app/public/assets/ui/*'))
cell=220; cols=5; rows=(len(files)+cols-1)//cols
sheet=Image.new('RGB',(cell*cols,(cell+24)*rows),(44,48,100)); d=ImageDraw.Draw(sheet)
for i,p in enumerate(files):
    im=Image.open(p).convert('RGBA'); im.thumbnail((cell-10,cell-10), Image.LANCZOS)
    bg=Image.new('RGBA',(cell,cell),(82,86,142,255)); bg.alpha_composite(im,((cell-im.width)//2,(cell-im.height)//2))
    x=(i%cols)*cell; y=(i//cols)*(cell+24); sheet.paste(bg.convert('RGB'),(x,y)); d.text((x+5,y+cell+3),os.path.basename(p),fill='white')
out='train-party/recording/contact_ui.jpg'; sheet.save(out,quality=88); print('saved',out,len(files))
