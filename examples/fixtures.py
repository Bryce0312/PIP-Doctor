"""Render labelled, synthetic OCR test patterns. No patient data."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

def fixture(kind):
    pic=Image.new('RGB',(700,500),'#edf2f3')
    d=ImageDraw.Draw(pic)
    d.rounded_rectangle((14,13,686,487),48,fill='#d9e3d8',outline='#778884',width=6)
    def add(x,y,s,size,bold=False):
        d.text((x,y),s,fill='#20312d',font=ImageFont.truetype('arialbd.ttf' if bold else 'arial.ttf',size),anchor='lm')
    if kind=='bp':
        for i,(k,v) in enumerate([('SYS','124'),('DIA','78'),('PUL','69')]):
            add(73,95+150*i,k,59,True)
            add(273,95+150*i,v,100,True)
            add(491,95+150*i,'mmHg' if i<2 else 'bpm',39)
    else:
        add(85,100,'GLUCOSE',56,True)
        add(80,270,'5.6',168,True)
        add(386,289,'mmol/L',61)
    return pic
if __name__=='__main__':
    for k in ('bp','glucose'):
        fixture(k).save(Path(__file__).resolve().parents[1] / 'static' / (k+'.png'))

