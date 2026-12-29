import sys; from cmp import *
job,a,b,pre=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
al=sorted([k for k in json.load(open('sel.json')) if a<=P[k]['s']<b and os.path.exists(f"/home/user/pc/{job}/high-s{P[k]['s']}.webp")],key=lambda k:P[k]['s'])
for i in range(0,len(al),12): print(pre+str(i//12),[P[k]['s'] for k in al[i:i+12]],sheet(f'/tmp/{pre}{i//12}.jpg',job,al[i:i+12],500,4,top=.34))
