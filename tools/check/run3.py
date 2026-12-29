import sys; from cmp import *
job,a,b,pre,st=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4],int(sys.argv[5])
al=sorted([k for k in json.load(open('sel.json')) if a<=P[k]['s']<b],key=lambda k:P[k]['s']); o=[];l=-99
for k in al:
    if P[k]['s']-l>=st: o.append(k); l=P[k]['s']
for i in range(0,len(o),12): print(pre+str(i//12),[P[k]['s'] for k in o[i:i+12]],sheet(f'/tmp/{pre}{i//12}.jpg',job,o[i:i+12],500,4,top=.34,r=False))
