import sys; sys.argv=['x','/tmp/none']; sys.path.insert(0,'/home/user/peregrine/tools/check'); from cmp import *; from lists import MASTS
al=json.load(open('sel.json')); T=[]
for m in MASTS+[18640]:
    k=min(al,key=lambda k:abs(m-P[k]['s']-55) + (99 if P[k]['s']>m-25 else 0)); a,b=both(k,'027-check',560,top=0,r=False); a=a.crop((180,0,560,340)); b=b.crop((180,0,560,340)); I=Image.new('RGB',(380,680)); I.paste(a,(0,0)); I.paste(b,(0,340)); ImageDraw.Draw(I).text((4,4),f"{m} from {P[k]['s']}",fill='red',font=F); T.append(I)
W=Image.new('RGB',(8*384,2*684),'white'); [W.paste(t,(i%8*384,i//8*684)) for i,t in enumerate(T)]; W=W.resize((2000,int(W.size[1]*2000/W.size[0])),Image.LANCZOS); W.save('/tmp/Mm.jpg',quality=86)
