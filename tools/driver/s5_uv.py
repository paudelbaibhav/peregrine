# parts at their base level, cut into cloth panels, one picture sheet for all of them
import bpy,bmesh,math,pickle,sys,numpy as np
from rig import *
co=B['co']; W=B['W']; dom=W.argmax(1)
ids=lambda *p:set(I[n] for n in names if n.startswith(p))
parts={}   # name -> v, f, W, chart per face, size weight per face
def add(name,vk,f,V=None,chart=None,size=None): parts[name]=dict(v=co[vk] if V is None else V,f=f,W=W[vk] if vk is not None else None,chart=chart,size=size)
def pick(gr,ok):
    s=set(B['groups'][gr]); f=[x for x in B['faces'] if all(v in s for v in x) and ok(x)]; k=sorted(set(a for x in f for a in x)); m={v:i for i,v in enumerate(k)}; return np.array(k),[[m[v] for v in x] for x in f]
def fn(V,f): a=V[f]; n=np.cross(a[2]-a[0],a[3]-a[1] if len(f)>3 else a[1]-a[0]); return n/np.maximum(np.linalg.norm(n),1e-12)
# ---- suit (the same faces, in the same order, as s3_cloth.py)
sk=np.array(sorted(set(B['groups']['helper-tights'])-set(v for v in B['groups']['helper-tights'] if co[v][2]<0.105))); mp={v:i for i,v in enumerate(sk)}; sf=[[mp[v] for v in x] for x in B['faces'] if all(v in mp for v in x)]
arm=sorted(ids('upperarm','lowerarm','wrist')); leg=sorted(ids('upperleg','lowerleg','foot','toe')); nk=sorted(ids('neck'))
wa,wl=W[sk][:,arm].sum(1),W[sk][:,leg].sum(1); V=co[sk]
ch=[];sz=[]
for f in sf:
    c=V[f].mean(0); n=fn(V,f); sd='L' if c[1]>0 else 'R'; a=wa[f].mean(); l=wl[f].mean()
    if c[2]>1.462+.10*c[0] : ch.append('collar'+('F' if c[0]>0 else 'B')); sz.append(1.); continue
    if a>.5 and abs(c[1])>.205:
        u=nrm(rest.h('wrist.'+sd)-rest.h('upperarm01.'+sd)); up=np.array([0,0,1.])-u*u[2]; bk=np.array([-.35,0,1.]); bk=nrm(bk-u*np.dot(bk,u)); ch.append('sleeve'+('T' if np.dot(n,bk)>0 else 'U')+sd); sz.append(1.55 if c[2]<1.3 else 1.3)
    elif c[2]<.915-.10*(abs(c[1])<.0)+.35*max(0,abs(c[1])-.07): ch.append('leg'+('F' if n[0]>0 else 'B')+sd); sz.append(1.25 if n[0]>0 and c[2]>.45 else .75)
    elif c[2]>.985: ch.append('torso'+('F' if n[0]>0 else 'B')+(sd if n[0]>0 else '')); sz.append(1.1 if n[0]>0 else .7)
    else: ch.append('waist'+('F' if n[0]>0 else 'B')); sz.append(1. if n[0]>0 else .7)
# lonely faces join their neighbours
def tidy(f,ch,rounds=6):
    e={}; 
    for i,x in enumerate(f):
        for k in range(len(x)): e.setdefault(tuple(sorted((x[k],x[(k+1)%len(x)]))),[]).append(i)
    nb=[[] for _ in f]
    for v in e.values():
        if len(v)==2: nb[v[0]].append(v[1]); nb[v[1]].append(v[0])
    from collections import Counter
    for _ in range(rounds):
        new=list(ch)
        for i in range(len(f)):
            c=Counter(ch[j] for j in nb[i]); 
            if c and c.most_common(1)[0][1]>=3 or (c and c[ch[i]]<=1 and len(nb[i])>=3): new[i]=c.most_common(1)[0][0]
        ch=new
    # keep only the biggest piece of each panel, hand the rest over
    seen=[-1]*len(f); comp=[]
    for i in range(len(f)):
        if seen[i]<0:
            st=[i]; seen[i]=len(comp); c=[]
            while st:
                j=st.pop(); c.append(j)
                for k in nb[j]:
                    if seen[k]<0 and ch[k]==ch[j]: seen[k]=len(comp); st.append(k)
            comp.append(c)
    big={}
    for c in comp: big[ch[c[0]]]=max(big.get(ch[c[0]],0),len(c))
    for c in sorted(comp,key=len):
        if len(c)<big[ch[c[0]]]:
            o=Counter(ch[k] for j in c for k in nb[j] if seen[k]!=seen[j]); 
            if o: t=o.most_common(1)[0][0]; [ch.__setitem__(j,t) for j in c]
    return ch
add('Suit',sk,sf,chart=tidy(sf,ch),size=sz)
# ---- gloves with a gauntlet over the sleeve
for s in 'RL':
    hb=set(SUB[I['wrist.'+s]]); wr=rest.h('wrist.'+s); ax=nrm(wr-rest.h('lowerarm01.'+s)); fa=ids('lowerarm02.'+s,'lowerarm01.'+s)
    k,f=pick('body',lambda x: all(dom[v] in hb or (dom[v] in fa and (co[v]-wr)@ax>-.062) for v in x)); V=co[k]; F0=hand_rest(s); c2=[]
    for x in f:
        n=fn(V,x); h=dom[k[x]]; nm=names[np.bincount(h).argmax()]; nn=F0.T@n; th=nm.startswith('finger1')
        c2.append(('Gp' if (nn[2]>.0 if not th else nn[2]*.8+nn[1]*-.3>0) else 'Gb')+s)
    add('Glove'+s,k,f,chart=tidy(f,c2,3),size=[2.1]*len(f))
# ---- boots
for s,sg in (('R',-1),('L',1)):
    k,f=pick('helper-tights',lambda x: all(co[v][2]<.185 and co[v][1]*sg>0 for v in x)); V=co[k].copy()
    c2=[]
    for x in f:
        c=V[x].mean(0); n=fn(V,x); ym=np.interp(c[0],[-.05,.2],[.195,.215])*sg; c2.append('Bs'+s if n[2]<-.6 and c[2]<.03 else ('Bo' if (c[1]-ym)*sg>0 else 'Bi')+s)
    add('Boot'+s,k,f,chart=tidy(f,c2,3),size=[.75]*len(f))
# ---- neck in a balaclava
nb=ids('neck'); k,f=pick('body',lambda x: any(dom[v] in nb for v in x) and all(co[v][2]<1.60 for v in x)); V=co[k]
add('Neck',k,f,chart=['Nf' if V[x].mean(0)[0]>.02 else 'Nb' for x in f],size=[.5]*len(f))
# ---- helmet, lighter
bpy.ops.wm.open_mainfile(filepath='helmet.blend')
HR=dict(Shell=.9,Visor=1.0,Lining=.35,VentTop=.45,VentBack=.45,NeckRoll=.6)
hobs=[o for o in bpy.data.objects if o.type=='MESH']
for o in hobs:
    r=HR.get(o.name)
    if r: m=o.modifiers.new('d','DECIMATE'); m.ratio=r
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); hel={}
for o in hobs:
    me=o.evaluated_get(dg).to_mesh(); hel[o.name]=(np.array([v.co[:] for v in me.vertices]),[list(p.vertices) for p in me.polygons])
for n,(v,f) in hel.items(): parts['H_'+n]=dict(v=v,f=f,W=None,chart=None,size=[{'Shell':.95,'Visor':.35,'Lining':.3}.get(n,.6)]*len(f))
# ---- webbing and metal: small swatches the harness reads
def grid(w,h,nx,ny,x0=3.): 
    v=np.array([[x0+w*i/nx,h*j/ny,0] for j in range(ny+1) for i in range(nx+1)]); return v,[[j*(nx+1)+i,j*(nx+1)+i+1,(j+1)*(nx+1)+i+1,(j+1)*(nx+1)+i] for j in range(ny) for i in range(nx)]
v,f=grid(.30,.050,12,2); parts['X_Belt']=dict(v=v,f=f,W=None,chart=['belt']*len(f),size=[1.35]*len(f))
v,f=grid(.06,.06,4,4,4.); parts['X_Metal']=dict(v=v,f=f,W=None,chart=['metal']*len(f),size=[1.2]*len(f))
# ---- one sheet
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
AV=[];AF=[];own=[];cid=[];size=[];o0=0
for n,p in parts.items():
    AV+=list(p['v']+np.array([0,0,0])); AF+=[[a+o0 for a in x] for x in p['f']]; own+=[n]*len(p['f']); cid+=[(n,c) for c in (p['chart'] or [None]*len(p['f']))]; size+=list(p['size']); p['o']=o0; o0+=len(p['v'])
me=bpy.data.meshes.new('all'); me.from_pydata([tuple(v) for v in AV],[],AF); o=bpy.data.objects.new('all',me); sc.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True); me.uv_layers.new(name='UV')
smart=np.array([c[1] is None for c in cid])
ed={}
for i,x in enumerate(AF):
    for k in range(len(x)): ed.setdefault(tuple(sorted((x[k],x[(k+1)%len(x)]))),[]).append(i)
for e in me.edges:
    l=ed[tuple(sorted(e.vertices))]; e.use_seam=len(l)!=2 or cid[l[0]]!=cid[l[1]]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE')
def sel(mask):
    bpy.ops.object.mode_set(mode='OBJECT'); me.polygons.foreach_set('select',mask.astype(bool)); me.update(); bpy.ops.object.mode_set(mode='EDIT')
sel(smart); bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.002)
sel(~smart); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH',iterations=60,margin=.002) 
bpy.ops.object.mode_set(mode='OBJECT')
uv=np.empty(2*len(me.loops)); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); ls=[p.loop_start for p in me.polygons]
# islands -> real size times weight
par_=list(range(len(AF)))
def find(a):
    while par_[a]!=a: par_[a]=par_[par_[a]]; a=par_[a]
    return a
def fuv(i): return uv[ls[i]:ls[i]+len(AF[i])]
for e,l in ed.items():
    if len(l)==2:
        a,b=l; ia=[AF[a].index(e[0]),AF[a].index(e[1])]; ib=[AF[b].index(e[0]),AF[b].index(e[1])]
        if np.abs(fuv(a)[ia]-fuv(b)[ib]).max()<1e-6: par_[find(a)]=find(b)
AV=np.array(AV); isl={}
for i in range(len(AF)): isl.setdefault(find(i),[]).append(i)
def area3(x): p=AV[x]; return sum(np.linalg.norm(np.cross(p[k]-p[0],p[k+1]-p[0]))/2 for k in range(1,len(x)-1))
def area2(u): return abs(sum((u[k][0]-u[0][0])*(u[k+1][1]-u[0][1])-(u[k][1]-u[0][1])*(u[k+1][0]-u[0][0]) for k in range(1,len(u)-1)))/2
for l in isl.values():
    s=math.sqrt(sum(area3(AF[i]) for i in l)/max(1e-12,sum(area2(fuv(i)) for i in l)))*np.mean([size[i] for i in l])
    for i in l: uv[ls[i]:ls[i]+len(AF[i])]*=s
me.uv_layers[0].data.foreach_set('uv',uv.ravel()); sel(np.ones(len(AF)))
bpy.context.scene.tool_settings.use_uv_select_sync=True
bpy.ops.uv.select_all(action='SELECT') if False else None
bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0035,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
me.uv_layers[0].data.foreach_get('uv',uvf:=np.empty(2*len(me.loops))); uv=uvf.reshape(-1,2)
print('islands',len(isl),'uv range',uv.min(0),uv.max(0),'filled',sum(area2(uv[ls[i]:ls[i]+len(AF[i])]) for i in range(len(AF))))
i=0
for n,p in parts.items():
    m=len(p['f']); p['uv']=[uv[ls[j]:ls[j]+len(AF[j])].copy() for j in range(i,i+m)]; i+=m; sc_=math.sqrt(sum(area2(u) for u in p['uv'])/sum(area3(AF[j]) for j in range(i-m,i)))
    print(n,len(p['v']),m,'mm per texel at 2048',round(1000/(sc_*2048),2),sorted(set(p['chart'] or [])))
pickle.dump(parts,open('parts.pkl','wb'))
# picture of the sheet
from PIL import Image,ImageDraw; im=Image.new('RGB',(1024,1024),(20,20,20)); d=ImageDraw.Draw(im); import zlib
for n,p in parts.items():
    for j,u in enumerate(p['uv']):
        h=zlib.crc32((n+str((p['chart'] or [0]*len(p['f']))[j])).encode()); d.polygon([(a*1023,(1-b)*1023) for a,b in u],fill=(60+h%180,60+(h>>8)%180,60+(h>>16)%180),outline=(0,0,0))
im.save('/tmp/uv.png')
