import json,os,sys,rasterio,shapely
sys.path.insert(0,'.')
from lib import *
from rasterio.features import rasterize
from rasterio.windows import from_bounds
from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',VSI_CACHE='TRUE',CURL_CA_BUNDLE=os.path.expanduser('~/.ccr/ca-bundle.crt'))
import urllib.request,subprocess
if not os.path.exists('/tmp/sp/man39.json'):
    nm=[l for l in json.loads(subprocess.check_output(['curl','-s','https://storage.googleapis.com/storage/v1/b/open-buildings-temporal-data/o?prefix=v1/manifests/39&fields=items(name)']))['items']]; print(nm)
    n=[x['name'] for x in nm if '32644' in x['name'] and '2023' in x['name']][0]; subprocess.check_call(['curl','-s','-o','/tmp/sp/man39.json','https://storage.googleapis.com/open-buildings-temporal-data/'+n])
_,g=rd('bld'); g=shapely.make_valid(g); g=np.array([max(shapely.get_parts(x),key=shapely.area) if shapely.get_type_id(x)>3 else x for x in g]); C=shapely.get_coordinates(shapely.centroid(g)); 
R=pickle.load(open('data/main.pkl','rb')); L=shapely.LineString(R['up']); d=shapely.distance(L,shapely.points(C)); near=np.nonzero(d<2700)[0]; print(len(near))
O_=np.array([OX,OY]); G=shapely.transform(g[near],lambda c:c+O_); CC=C[near]+O_
man=json.load(open('/tmp/sp/man39.json')); T=[]
for ts in man['tilesets']:
    for s in ts['sources']: a=s['affineTransform']; T.append((a['translateX'],a['translateY'],'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/3'+s['uris'][0]))
keys={}
for n,c in enumerate(CC): keys.setdefault((int(c[0]//1000),int(c[1]//1000)),[]).append(n)
def block(it):
    (i,j),ks=it; bx=(i*1000-40,j*1000-40,i*1000+1040,j*1000+1040); ims=[]
    for t in T:
        if t[0]<bx[2] and t[0]+12500>bx[0] and t[1]>bx[1] and t[1]-12500<bx[3]:
            with rasterio.open('/vsicurl/'+t[2]) as r: ims.append(r.read(window=from_bounds(*bx,r.transform),boundless=True,fill_value=0))
    im=np.max(np.nan_to_num(np.stack(ims)),0); tr=rasterio.transform.from_origin(bx[0],bx[3],.5,.5); lab=rasterize([(G[k],n+1) for n,k in enumerate(ks)],im.shape[1:],transform=tr,dtype='int32')
    f=lab.ravel(); o=np.argsort(f,kind='stable'); f=f[o]; h=im[1].ravel()[o]; p=im[2].ravel()[o]; e=np.searchsorted(f,np.arange(1,len(ks)+2)); out=[]
    for n,k in enumerate(ks): q=h[e[n]:e[n+1]]; w=p[e[n]:e[n+1]]; out.append((near[k],np.percentile(q,75) if len(q) else 0,w.mean() if len(w) else 0))
    return out
with ThreadPoolExecutor(12) as ex: O=[x for l in ex.map(block,keys.items()) for x in l]
np.save('data/h.npy',np.array(O)); print(len(O),np.percentile(np.array(O)[:,1],[10,50,90,99]))
