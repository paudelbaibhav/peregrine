import sys,json; sys.argv=['x','/tmp/none']; sys.path.insert(0,'/home/user/peregrine/tools/check'); from lists import GAPS,NOGAP
O=json.load(open('/tmp/gap.json')); op=[]
for s,w,_,b in O:
    o=w==1 or b<.6
    if o and op and s-op[-1][1]<=6: op[-1][1]=s
    elif o: op.append([s,s])
print('game open', op)
for a,b,c in GAPS:
    m=[g for g in op if g[0]<b+12 and g[1]>a-12]; print((a,b),m, '' if m else 'MISSING')
print('extra',[g for g in op if not any(g[0]<b+12 and g[1]>a-12 for a,b,_ in GAPS)])
