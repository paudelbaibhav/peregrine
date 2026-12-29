import sys; from cmp import *
out,job,cols,w=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); al=json.load(open('sel.json')); ks=[min(al,key=lambda k:abs(P[k]['s']-int(s))) for s in sys.argv[5:]]
print(sheet(out,job,ks,w,cols,top=.34))
