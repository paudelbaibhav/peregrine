"""The road network of the one big world, in the game's own metres (x east, y north, heights above the sea).
Roads are laid class by class and a smaller road starts and ends ON a bigger one, so everything joins. This file is the whole plan; make_net.py writes
the roads that are BUILT so far into worlds/bhaktapur/roads.js, make_land.py makes the land that carries them.
   node tools/world/loop.mjs /tmp/loop.json     (the lap and the stream, as they are in the game)
   python3 tools/world/make_net.py && python3 tools/world/make_land.py"""
import json, os, itertools
import numpy as np
from math import *
from scipy.interpolate import splprep, splev, RBFInterpolator
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.join(HERE, '..', '..')
LOOP = json.load(open('/tmp/loop.json')); LP = np.array(LOOP['points'])      # x y h heading bank width s wallL wallR k grade
STEP = 5.0
TODAY = np.vstack([LP[:, :3][::2], LP[:1, :3]])

# the roads that stand in the game so far (step 1: the highway round and the main roads that join it to the first lap)
BUILT = ['Rajmarg', 'Purano Sahar road', 'Karnali road', 'Purba road', 'Nadi road', 'Summit road',
         'Nagbeli road', 'Chiya road', 'Chiya lane', 'Danda road',      # step 2: the western hills
         'Karnali bridge', 'South bank west', 'Jungle road', 'Jungle west', 'Jungle cut 1', 'Jungle cut 2', 'Bagar road', 'Gaun lane',      # step 3: over the Karnali, and the jungle
         'Jharana road', 'Jhulunge road', 'Khola road', 'Baluwa road', 'Baluwa north', 'Baluwa cut', 'Uttar road', 'Khet lane',      # step 4: the dry north and the gorge
         *['Galli %d' % n for n in range(1, 10)],      # step 5: the old city's alleys, and the new city
         'Naya Sahar marg', 'Bazar marg', 'Pashchim road south', 'Pashchim road', 'Pashchim road north', 'Mandir road south', 'Mandir road', 'Tudal road south', 'Tudal road']

def arc(xy):
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(xy,axis=0).T))]; q=np.arange(0,s[-1],STEP); q=np.r_[q,s[-1]] if s[-1]-q[-1]>1 else q; return np.c_[np.interp(q,s,xy[:,0]),np.interp(q,s,xy[:,1])]
def flow(p,closed=False):
    p=np.array(p,float)
    if len(p)==2: return arc(p)
    if closed: p=np.vstack([p,p[:1]])
    u=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T)**.55)]; t,_=splprep(p.T,u=u/u[-1],s=0,k=min(3,len(p)-1),per=closed); return arc(np.array(splev(np.linspace(0,1,4000),t)).T)
def street(p,r=14):
    """straights with rounded corners (streets, alleys, hairpins)"""
    P=[np.array(q[:2],float) for q in p]; R=[(q[2] if len(q)>2 else r) for q in p]; out=[P[0]]
    for a,b,c,r_ in zip(P[:-2],P[1:-1],P[2:],R[1:-1]):
        u=(a-b)/np.linalg.norm(a-b);v=(c-b)/np.linalg.norm(c-b);an=acos(np.clip(u@v,-1,1))
        if an>pi-.02: out.append(b);continue
        t=min(r_/tan(an/2),.499*np.linalg.norm(a-b),.499*np.linalg.norm(c-b)); r2=t*tan(an/2); C=b+(u+v)/np.linalg.norm(u+v)*r2/sin(an/2); A=b+u*t;B=b+v*t; a0=atan2(*(A-C)[::-1]);d=(atan2(*(B-C)[::-1])-a0+pi)%(2*pi)-pi; m=max(3,int(abs(d)*r2/2)); out+=[C+r2*np.array([cos(a0+d*k/m),sin(a0+d*k/m)]) for k in range(m+1)]
    out.append(P[-1]); return arc(np.array(out))
class Road: pass
ROADS=[]; NAMES={}
def near(x,y,skip=()):
    best=(1e9,None,None)
    for r in ROADS:
        if r.name in skip: continue
        i=np.hypot(r.xy[:,0]-x,r.xy[:,1]-y).argmin(); d=hypot(*(r.xy[i]-(x,y)))
        if d<best[0]: best=(d,r,i)
    return best
def road(name,cls,pts,kind=flow,closed=False,join=(True,True),surf='asphalt',zz=None,**kw):
    pts=list(pts); r=Road(); r.via=pts; r.name=name;r.cls=cls;r.closed=closed;r.surf=surf;r.J=[None,None];r.zz=zz;r.kw=kw
    if not closed:
        for e in(0,1):
            if join[e]:
                q=pts[-e]; d,o,i=near(q[0],q[1]); 
                if d>90: print('  far join',name,e,round(d),o.name)
                pts[-e]=(*o.xy[i],*q[2:]); r.J[e]=(o,i)
    r.xy=kind(pts,closed) if kind is flow else kind(pts,**({'r':kw['r']} if 'r' in kw else {})); ROADS.append(r); NAMES[name]=r; return r

# ---- today's road is part of it
r=Road();r.name='today';r.cls='main';r.closed=True;r.surf='mixed';r.J=[None,None];r.zz=None;r.kw={};r.xy=TODAY[:,:2];r.z=TODAY[:,2];ROADS.append(r);NAMES['today']=r
# ---- the highway: a ring through every part of the land
road('Rajmarg','highway',[(150,-800),(520,-850),(880,-860),(1230,-740),(1500,-640),(1610,-400),(1760,-140),(1700,160),(1610,430),(1740,720),(1620,1000),(1330,1170),(1000,1310),(650,1230),(250,1340),(-170,1230),(-520,1370),(-880,1300),(-1190,1080),(-1240,750),(-1410,420),(-1390,80),(-1530,-180),(-1450,-520),(-1130,-740),(-780,-860),(-420,-760),(-120,-850)],closed=True,zz=[1287,1287,1286,1290,1296,1312,1334,1343,1340,1346,1346,1340,1328,1320,1318,1322,1330,1342,1350,1347,1338,1322,1310,1302,1294,1288,1287,1287])
# ---- main roads
road('Purano Sahar road','main',[(-155,53),(-215,34),(-350,-20),(-720,-60),(-1100,-85),(-1400,-120),(-1520,-150)],zz=[1300,1301,1310,1302,1302,1305,1311])
road('Karnali road','main',[(290,0),(287,-60),(250,-300),(165,-540),(150,-690),(150,-800)],zz=[1299.7,1301.5,1304,1293.5,1288.5,1287])
# over the Karnali and along its south bank: one road, straight over the long bridge, round to the east and back over the steel bridge to the highway
road('Karnali bridge','main',[(150,-800),(150,-1560,120),(600,-1420,420),(1080,-1500,420),(1480,-1370,420),(1800,-1268,88),(1800,-760,120),(1530,-615)],kind=street,r=200)
road('South bank west','main',[(-930,-835),(-890,-950,120),(-890,-1480,130),(-640,-1555,300),(-250,-1470,420),(172,-1520)],kind=street,r=200)
road('Purba road','main',[(893,731),(1080,830),(1300,690),(1500,560),(1690,500)],zz=[1276.7,1297,1321,1335,1342])
road('Nadi road','main',[(600,0),(660,-4),(820,-40),(1150,-40),(1420,-60),(1640,-104),(1755,-140)],zz=[1299.9,1302.5,1314.5,1316,1321,1328,1332])
road('Summit road','main',[(61,967),(-70,1070),(30,1180),(10,1300)],zz=[1357,1347,1345,1338])
road('Jharana road','track',[(1600,1030),(1740,1160),(1880,1216),(2000,1238),(2110,1210),(2270,1080),(2400,860),(2330,560),(2430,250),(2360,-120),(2420,-420),(2290,-650),(2120,-722),(1950,-752),(1790,-850)],surf='gravel')
road('Jhulunge road','track',[(1735,-60),(1840,70),(1930,118),(2060,120),(2190,120),(2300,140),(2430,240)],surf='gravel')
road('Khola road','track',[(2370,700),(2240,740),(2170,600),(2150,420),(2108,240),(2112,60),(2140,-150),(2122,-380),(2150,-540),(2265,-668)],surf='gravel',zz=[1354,1338,1318,1296,1278,1271,1268,1265,1270,1285])
# Nagbeli, "like a snake": twelve hairpins stacked up one spur, as on the BP Highway above Sindhuli: a zigzag whose legs open and close, no two as long, each bowed to the hill
NAG=dict(foot=np.array([-600.,300.]),up=np.array([-.80,.60]),z=(1319.,1431.),
  bends=[(14,-92,14),(43,70,13),(76,-78,16),(106,96,14),(134,-60,13),(166,84,17),(200,-108,14),(229,58,13),(260,-86,15),(294,104,16),(325,-64,13),(356,88,18)])      # each bend a circle: how far up the spur, how far to its side (-: left, looking up), how wide
def snake(a,b):      # from a to b round those circles, the road drawn tight between them like a belt, each leg a little bowed
    u=NAG['up'];v=np.array([u[1],-u[0]]); C=[(NAG['foot']+u*q[0]+v*q[1],q[2],1 if q[1]>0 else -1) for q in NAG['bends']]; N=[(np.array(a,float),0,1)]+C+[(np.array(b,float),0,1)]; T=[]
    for (p,r,s_),(q,w,t_) in zip(N[:-1],N[1:]):      # the straight that leaves one circle and meets the next on the side it turns
        d=q-p;L=np.linalg.norm(d);d/=L;n=np.array([-d[1],d[0]]);si=(s_*r-t_*w)/L; m=n*sqrt(1-si*si)+d*si; T.append((p-m*s_*r,q-m*t_*w))      # (the circle's middle lies to the left of a left turn)
    out=[T[0][0]]
    for k,(c,r,s_) in enumerate(C):
        A,B=T[k][1],T[k+1][0]; L=np.linalg.norm(A-out[-1]); e=(A-out[-1])/L; w=np.array([-e[1],e[0]])*((3.4,-2.6,4.2,2.2,-3.6)[k%5] if k else 0); t=np.linspace(0,1,max(3,int(L/4)))[1:]; o=out[-1]; out+=[o+(A-o)*x+w*sin(pi*x)**2 for x in t]
        a0=atan2(*(A-c)[::-1]);a1=atan2(*(B-c)[::-1]);dd=((a1-a0)*s_)%(2*pi)*s_; m=max(3,int(abs(dd)*r/2)); out+=[c+r*np.array([cos(a0+dd*x/m),sin(a0+dd*x/m)]) for x in range(1,m+1)]
    return out+[T[-1][1]]
def snaked(p,k,r=14):      # the points before the hairpins, the hairpins, the points after them
    a=street(p[:k],r);b=street(p[k:],r); return arc(gaussian_filter(np.vstack([a[:-1],arc(np.array(snake(a[-1],b[0]))),b[1:]]),(.9,0),mode='nearest'))
road('Nagbeli road','lane',[(-385,583),(-452,540,50),(-478,440,60),(-548,372),(-862,640),(-900,730,120),(-870,810,120),(-905,880,120),(-1010,935,50),(-1010,1030,45),(-930,1085,60),(-780,1055,80),(-665,1170,90),(-590,1290,120),(-560,1370)],kind=lambda p,**k:snaked(p,4))
road('Chiya road','lane',[(-330,1280),(-370,1480),(-610,1670),(-940,1600),(-1180,1740),(-1480,1600),(-1640,1270),(-1570,930),(-1720,520),(-1640,120),(-1500,-110)])
road('Chiya lane','lane',[(-940,1600),(-830,1480),(-1010,1400),(-1092,1296),(-1142,1212),(-1123,1164)])
road('Danda road','lane',[(-890,850),(-1100,790),(-1330,960),(-1570,940)])
road('Baluwa road','sand',[(-60,1300),(80,1480),(400,1605),(750,1578),(1090,1668),(1390,1530),(1420,1130)],surf='sand',zz=[1341,1319,1300.2,1302.2,1306.1,1326,1342])
road('Baluwa north','sand',[(400,1605),(560,1775),(880,1804),(1090,1668)],surf='sand',zz=[1300.2,1301.4,1303.7,1306.1])
road('Baluwa cut','sand',[(690,1255),(640,1330),(600,1450),(700,1578)],surf='sand')
road('Uttar road','track',[(1400,1510),(1640,1560),(1880,1500),(2010,1480),(2140,1500),(2330,1400),(2460,1160),(2395,880)],surf='gravel',zz=[1326,1350,1381,1396,1403,1404,1384,1361])
road('Khet lane','lane',[(1300,690),(1360,900),(1250,1080),(1300,1255)])
road('Pahad lane','lane',[(801,890),(1000,960),(930,1110),(900,1262)])
# ---- the new city: two long streets that bend with the land, the first over a flyover, and three streets across them, each in pieces from one long street to the next
road('Naya Sahar marg','street',[(-1490,-440),(-1330,-408),(-1165,-388),(-1000,-402),(-830,-430),(-660,-432),(-480,-436),(-300,-428),(-130,-452),(50,-444),(165,-462)])
road('Bazar marg','street',[(-1390,-620),(-1190,-606),(-1010,-622),(-822,-626),(-640,-598),(-445,-594),(-290,-612),(-120,-690),(20,-775)])
road('Pashchim road south','street',[(-1160,-740),(-1172,-690),(-1190,-606)])
road('Pashchim road','street',[(-1190,-606),(-1174,-500),(-1165,-388)])
road('Pashchim road north','street',[(-1165,-388),(-1138,-270),(-1158,-170),(-1160,-90)])
road('Mandir road south','street',[(-835,-815),(-846,-730),(-822,-626)])
road('Mandir road','street',[(-822,-626),(-802,-530),(-832,-428),(-858,-300),(-834,-180),(-850,-70)])
road('Tudal road south','street',[(-480,-775),(-462,-690),(-445,-594)])
road('Tudal road','street',[(-445,-594),(-468,-510),(-480,-436)])
road('Tudal road north','street',[(-480,-436),(-508,-330),(-476,-220),(-522,-130),(-505,-45)])
road('Foot road','lane',[(-1160,-85,40),(-1150,110,60),(-900,140,80),(-540,300,40)],kind=street)
road('Tole road','street',[(-500,-40,40),(-480,150,60),(-380,330,60),(-280,440,30)],kind=street)
road('Dakshin lane','street',[(187,-280,40),(480,-270,60),(640,-300,60),(800,-45,40)],kind=street)
road('Khet road','lane',[(480,-270),(520,-480),(430,-640),(470,-800)])
road('Purba lane','lane',[(1150,-40),(1230,-260),(1120,-470),(1200,-690)])
# ---- alleys of the old city: crooked, one car wide, up the ridge the town stands on. 8 goes round the other side of a house, 9 runs behind the first row of the main street
A=lambda n,p:road('Galli %d'%n,'alley',p,kind=street,surf='brick',r=9)
A(1,[(-194,250),(-150,257),(-118,247),(-95,263),(-72,297),(-32,309),(6,303),(38,314),(66,297),(95,274),(140,277),(188,291),(213,254),(237,214),(228,170),(222,122),(237,72),(245,32),(250,0)])
A(2,[(38,314),(47,337),(84,344),(120,334),(158,337),(186,317),(188,291)])
A(3,[(-155,128),(-118,125),(-84,118),(-73,150),(-60,183),(-18,197),(28,191),(57,224),(66,262),(66,297)])
A(4,[(62,0),(58,44),(70,88),(56,128),(45,160),(28,191)])
A(5,[(70,88),(108,101),(150,105),(186,113),(222,122)])
A(6,[(-60,183),(-88,222),(-95,263)])
A(7,[(150,105),(145,150),(154,186),(135,226),(140,277)])
A(8,[(62,111),(84,117),(86,142),(49,151)])
A(9,[(-84,118),(-79,86),(-54,62),(-12,57),(24,66),(60,60)])
# ---- south of the river
road('Jungle road','dirt',[(262,-1530),(268,-1680),(480,-1800),(790,-1690),(1130,-1810),(1500,-1720),(1710,-1520),(1640,-1310)],surf='dirt')
road('Jungle west','dirt',[(268,-1680),(-120,-1760),(-480,-1690),(-600,-1530)],surf='dirt')
road('Jungle cut 1','dirt',[(480,-1800),(640,-1610),(700,-1430)],surf='dirt')
road('Jungle cut 2','dirt',[(1130,-1810),(1180,-1640),(1090,-1500)],surf='dirt')
road('Bagar road','sand',[(1330,-1420),(1230,-1230),(960,-1275),(700,-1260),(560,-1415)],surf='sand')
road('Gaun lane','lane',[(-870,-1420),(-1200,-1520),(-1300,-1720),(-900,-1790),(-650,-1700),(-480,-1690)],surf='dirt')


# ---------------------------------------------------------------- heights
def line(p,n=900):
    p=np.array(p,float);t,_=splprep(p.T,s=0,k=3);return np.array(splev(np.linspace(0,1,n),t)).T
KAR=line([(2950,-600),(2450,-830),(1950,-1010),(1450,-990),(900,-1110),(400,-1060),(-100,-1120),(-600,-1220),(-1100,-1160),(-1600,-1310),(-2350,-1280)]); KW=1257.
# the khola: it rises under the shelf the first lap's river springs from, runs down the deep old valley under the Nadi road, and by a gorge under the highway into the Karnali
KHOLA=line([(962,418),(985,320),(1022,220),(1052,140),(1072,70),(1112,10),(1150,-50),(1190,-110),(1235,-172),(1295,-218),(1365,-258),(1428,-312),(1452,-395),(1438,-490),(1402,-590),(1372,-692),(1335,-800),(1272,-900),(1190,-985)],700); KHOLAz=np.interp(np.linspace(0,1,700),[0,.35,.75,1],[1264,1260.4,1258,1257]); KHOLAw=np.interp(np.linspace(0,1,700),[0,.3,1],[3.2,5.0,7.5])
GO=line([(2000,1225),(2010,1080),(2070,880),(2090,700),(2100,480),(2050,280),(2055,60),(2085,-150),(2055,-400),(2110,-600),(2160,-930)]);GOz=np.interp(np.linspace(0,1,900),[0,.06,.6,1],[1284,1281,1264,1257])
UP=line([(1960,2300),(2040,2000),(1960,1750),(2015,1480),(2000,1240)],400);UPz=np.interp(np.linspace(0,1,400),[0,.7,1],[1420,1391,1388])
_m=json.load(open(HERE+'/base/terrain.json')); _N,_F=_m['near'],_m['far']; HN=np.fromfile(HERE+'/base/height_near.f32','f4').reshape(_N['ny'],_N['nx'])+1300; HF=np.fromfile(HERE+'/base/height_far.f32','f4').reshape(_F['ny'],_F['nx'])+1300
def old(x,y):
    x=np.atleast_1d(np.asarray(x,float));y=np.atleast_1d(np.asarray(y,float)); i=(x-_N['minX'])/4; j=(y-_N['minY'])/4; ins=(i>=0)&(j>=0)&(i<=_N['nx']-1)&(j<=_N['ny']-1)
    return np.where(ins,map_coordinates(HN,[j,i],order=1,mode='nearest'),map_coordinates(HF,[(y-_F['minY'])/16,(x-_F['minX'])/16],order=1,mode='nearest'))
C=[(-1400,1200,1375),(-1120,640,1432),(-950,650,1428),(-890,870,1436),(-1120,800,1440),(-1330,960,1420),(-1560,930,1404),(-1270,500,1408),(-1720,520,1370),(-1640,120,1325),(-1950,900,1390),(-1950,300,1340),(-1950,-300,1318),(-1500,-130,1310),(-1420,-560,1300),(-1100,-400,1304),(-700,-400,1302),(-400,-400,1300),(-900,-60,1306),(-800,170,1316),(-600,250,1312),(-1950,-900,1296),(-1000,-830,1288),(-450,-790,1286),(150,-780,1287),(150,-500,1294),(500,-300,1300),(700,-800,1288),(1200,-690,1292),(1200,-300,1312),(1450,-100,1322),(1570,-520,1300),(1740,-140,1334),(1500,300,1335),(1680,330,1343),(1300,690,1330),(1080,830,1300),(1730,760,1346),(1580,1110,1344),(1350,950,1352),(1000,1000,1352),(1180,1300,1328),(700,1255,1322),(250,1330,1318),(-250,1270,1322),(-650,1330,1336),(-1080,1190,1352),(-450,1000,1362),(-600,800,1372),(-600,600,1345),(-370,1480,1352),(-610,1670,1372),(-940,1600,1392),(-900,1400,1380),(-1180,1740,1398),(-1480,1600,1404),(-1640,1270,1396),(-1300,1420,1412),(-1900,1700,1410),(-800,1950,1395),(0,1850,1345),(100,1480,1306),(400,1600,1301),(750,1540,1299),(1090,1650,1302),(1390,1530,1308),(560,1770,1303),(880,1800,1304),(1700,1800,1390),(1640,1560,1345),(1880,1500,1385),(2140,1500,1408),(2330,1400,1404),(2460,1160,1385),(2700,1500,1430),(2700,900,1400),(1900,1215,1350),(2110,1210,1352),(2270,1080,1358),(2400,860,1360),(2330,560,1346),(2430,250,1346),(1930,118,1348),(2190,120,1348),(2360,-120,1338),(2420,-420,1312),(2260,-680,1284),(1930,-650,1296),(2700,300,1370),(2700,-300,1335),(2700,-1000,1275),(2700,-1700,1272),(1850,600,1362),(1900,-200,1346),(1800,950,1356),(900,-500,1300),(-100,-600,1292),(-250,-200,1301),(300,-150,1300),(-1300,-1500,1272),(-900,-1450,1272),(-300,-1500,1271),(150,-1520,1271),(600,-1420,1270),(1100,-1500,1270),(1500,-1370,1271),(1780,-1260,1266),(300,-1750,1268),(800,-1700,1268),(1150,-1810,1267),(1700,-1500,1270),(-1200,-1720,1270),(0,-2000,1268),(1500,-2000,1268),(-1900,-1800,1271),(2300,-1500,1272),(650,1500,1340) if 0 else (250,1450,1316)]
g=[(p[0],p[1],p[2]) for p in TODAY[::30]]+[(x,y,float(old(x,y)[0])) for x in range(-150,900,150) for y in range(120,960,140)]
A_=np.array(C+g,float); RB=RBFInterpolator(A_[:,:2],A_[:,2],kernel='linear',smoothing=6,neighbors=60)
B=lambda xy:RB(np.asarray(xy,float))
BR={'Rajmarg':[(1316,1428,'x',-9999,-600)],'Nadi road':[(1084,1214,'x')],'Karnali bridge':[(-900,-1385,'y',-9999,9999,400),(-865,-1190,'y',1700)],'South bank west':[(-1015,-1385,'y')],'Jhulunge road':[(1928,2195,'x')],'Jharana road':[(2076,2182,'x',-9999,9999,9999,-600)],'Uttar road':[(1984,2042,'x')],'Naya Sahar marg':[(-1052,-580,'x')]}   # decks: straight between their ends
# ---- the dry north (Baluwa Kholsa), after the Kali Gandaki between Jomsom and Kagbeni: a wide flat bed of grey sand and pebbles that a small stream wanders over, ochre hills cut by rain on both sides,
# and one tall red cliff full of old caves, as at Chhoser. WASH: the bed's middle, its height, half its width; BALU: the stream in it
WASH=np.array([(1760,2300,1326,60),(1560,2040,1318,70),(1330,1850,1311,90),(1080,1745,1305.5,112),(800,1700,1302,150),(520,1690,1300.6,140),(260,1735,1298.6,100),(60,1880,1296,84),(-70,2060,1293,78),(-130,2300,1289,74)],float)
_t,_=splprep(WASH[:,:2].T,s=0,k=3); _u=np.linspace(0,1,700); _v=np.array(splev(_u,_t)).T; _k=[np.hypot(*(_v-q[:2]).T).argmin() for q in WASH]; WASH=np.c_[_v,[np.interp(np.arange(700),_k,WASH[:,j]) for j in (2,3)][0],np.interp(np.arange(700),_k,WASH[:,3])]
BALU=line([(1775,2300),(1590,2050),(1370,1880),(1180,1835),(1010,1845),(860,1846),(700,1838),(560,1836),(430,1800),(300,1770),(140,1830),(20,1920),(-60,2050),(-130,2300)],700); BALUz=np.interp(cKDTree(WASH[:,:2]).query(BALU)[1],np.arange(700),WASH[:,2])-.28
# the cliffs a height map can't hold (cliffs.js): the land behind each is cut as steep as it goes, and the game stands its own rock in front of it. line: along its foot, the rock on the left going along it
CLIFFS=[dict(name='gufa',look='ochre',line=[(520,1843),(590,1862),(670,1871),(760,1868),(850,1874),(930,1870),(1010,1864)],h=[14,36,46,50,47,38,16]),
        dict(name='bhir',look='gorge',line=[(2032,-190),(2040,-120),(2028,-20),(2016,60),(2013,140),(2010,230),(2016,310),(2030,390),(2050,470)],h=[16,44,58,66,70,66,60,46,18])]
FALLS=dict(road='Jharana road',at=(2000,1238),half=36,inn=7.5,out=8.3,lip=1387.,pool=1284.5)      # the road goes behind the water: metres of it under the rock to each side of `at`; the inner wall and the edge, m from the road's middle
def dryness(x,y):      # 1 in the rain shadow, 0 in the green hills (the same sum stands in the game: drynorth.js)
    s=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1)); w=34*np.sin(x*.011+1.)+22*np.sin(x*.023+y*.017)
    return np.maximum(s(1300,1430,y+w)*s(-270,-120,x+w),s(1570,1720,x+w)*s(520,900,y+w))
# the wild land south of the river (vegplace.js, grass.js, make_land.py): the roads that run through the sal forest and how far it reaches from them, the road over the river's sand,
# the open grasslands in it with grass higher than a car (x, y, how wide), the watch tower at the edge of one, the village by the lane; south of `plain` no pine grows
WILD=dict(jungle=['Jungle road','Jungle west','Jungle cut 1','Jungle cut 2'],sand=['Bagar road'],reach=300,grass=[[800,-1700,190],[1600,-1585,165],[-300,-1640,100]],tower=[915,-1655],village=['Gaun lane',420,1050],plain=-880)
SAG={'Jhulunge road':5.0}
CITY=dict(roads=['Naya Sahar marg','Bazar marg','Pashchim road south','Pashchim road','Mandir road south','Mandir road','Tudal road south','Tudal road'],reach=88)      # the new city: its ground is levelled between its streets
FLY={'Naya Sahar marg':dict(x=(-905,-752),h=1307.3,run=190)}
LOOKS={'Rajmarg':['pillars'],'Nadi road':['arch'],'Karnali bridge':['cables','truss'],'South bank west':['girder'],'Jhulunge road':['hanging'],'Jharana road':['truss'],'Uttar road':['girder'],'Naya Sahar marg':['flyover']}      # what each bridge is (netmesh.js), in the road's own order
def smooth(z,w,cl):
    w=max(1,int(w/STEP)//2*2+1);k=np.ones(w)/w;p=np.r_[z[-w:],z,z[:w]] if cl else np.r_[2*z[0]-z[w:0:-1],z,2*z[-1]-z[-2:-w-2:-1]] if len(z)>w+2 else None
    return z if p is None else np.convolve(p,k,'same')[w:w+len(z)]
# where the ground of today stands higher than the plan had it: the highway goes over it, not 30 m deep through it (x, y, height)
PINS={'Rajmarg':[(1433,1118,None),(1222,1232,1343),(1115,1286,1342),(998,1310,1336),(881,1287,1337),(767,1248,1345),(649,1230,1345),(533,1256,1340),(421,1300,1331),(306,1335,1326),(187,1333,1326),(73,1297,1332),(-39,1254,1345),(-156,1230,1343),(-273,1255,1346),(-380,1308,1342),(-488,1360,1342),(-606,1379,1343),(-724,1359,1348),(-837,1318,1355),(-947,1270,1358),(-1053,1215,1358),(-1147,1141,1360),(-1205,1038,1361),(-1399,244,1336),(-1386,125,None),(-1504,-431,None)]}
PINS['Chiya road']=[(-330,1280,None),(-370,1480,None),(-470,1590,1377),(-610,1670,1390),(-780,1640,1383),(-940,1600,1393),(-1060,1680,1398),(-1180,1740,1413),(-1330,1685,1402),(-1480,1600,1411),(-1570,1450,1398),(-1640,1270,1400),(-1570,930,None),(-1500,-110,None)]
# the tea gardens (Chiya Bari), as at Kanyam: round hills, each a dome (x, y, how high, how wide), and the cone with the flag on it; the road and its lane wind between them
KNOLLS=[(-520,1775,20,85),(-705,1552,17,66),(-765,1765,24,88),(-1052,1555,17,62),(-930,1722,22,74),(-1345,1805,24,85),(-1395,1492,21,86),(-1240,1590,15,66),(-1560,1735,27,98),(-1712,1545,22,92),(-1505,1322,21,84),(-1775,1322,25,92),(-1335,1262,17,76),(-890,1395,12,50),(-1210,1235,12,50)]
FLAG=(-1196,1846,40,74)      # the cone hill
STOPS={'Chiya road':[(-1180,1740)]}      # a row of stalls below the flag, where the road crests
TEAWAY=['Chiya road','Chiya lane']; TEASOUTH=1215      # the tea grows along these roads, north of this
LIM={'track':.115,'highway':.065,'main':.10,'lane':.115,'street':.07,'alley':.095,'sand':.09,'dirt':.08}
for r in ROADS[1:]:
    n=len(r.xy);z=B(r.xy)
    if r.zz is not None: k_=[np.hypot(r.xy[:,0]-p[0],r.xy[:,1]-p[1]).argmin() for p in r.via]; o_=np.argsort(k_); k_=np.array(k_)[o_];v_=np.array(r.zz,float)[o_]; z=np.interp(np.arange(n),np.r_[k_[-1]-n,k_,k_[0]+n],np.r_[v_[-1],v_,v_[0]]) if r.closed else np.interp(np.arange(n),k_,v_)
    if r.name=='Nagbeli road': 
        s=np.arange(n)*STEP; f=lambda x,y:np.hypot(r.xy[:,0]-x,r.xy[:,1]-y).argmin(); i0=f(*(NAG['foot']));i1=f(-862,640); z=np.interp(s,[0,s[i0],s[i1],s[f(-905,870)],s[f(-960,1075)],s[-1]],[1312,NAG['z'][0],NAG['z'][1],1433,1405,1345])
    for q in [PINS.get(r.name)]:
        if q: k_=np.array([np.hypot(r.xy[:,0]-a[0],r.xy[:,1]-a[1]).argmin() for a in q]); d_=np.array([0 if a[2] is None else a[2]-z[k] for a,k in zip(q,k_)]); o_=np.argsort(k_); z=z+np.interp(np.arange(n),k_[o_],d_[o_],period=n if r.closed else None)
    for w in(200,120): z=smooth(z,w,r.closed)
    e=[None if j is None else j[0].z[j[1]] for j in r.J]
    for k in(0,1):
        if e[k] is not None:
            d=np.arange(n)*STEP; d=d if k==0 else d[::-1]; z=z+(e[k]-z[-k])*np.clip(1-d/(max(60,min(420,n*STEP*.8)) if r.zz is None else 80),0,1)**1.3
    # hold every slope under the limit, ends kept (nearest curve that is never steeper)
    g_=LIM[r.cls]*STEP*.93; zz=np.r_[z,z,z] if r.closed else z; lo=zz.copy();up=zz.copy()
    for i in range(1,len(zz)): lo[i]=min(lo[i],lo[i-1]+g_);up[i]=max(up[i],up[i-1]-g_)
    for i in range(len(zz)-2,-1,-1): lo[i]=min(lo[i],lo[i+1]+g_);up[i]=max(up[i],up[i+1]-g_)
    z=(lo+up)/2; z=z[n:2*n] if r.closed else z; q_=np.arange(n)*g_
    if e[0] is not None: z=np.clip(z,e[0]-q_,e[0]+q_)
    if e[1] is not None: z=np.clip(z,e[1]-q_[::-1],e[1]+q_[::-1])
    if e[0] is not None: z[0]=e[0]
    if not (r.name=='Nagbeli road'): 
        z=smooth(z,45,r.closed)
        for k in(0,1):
            if e[k] is not None: z[-k]=e[k]
    if r.name in FLY:      # the flyover: up to its height, level, and down again to the street
        f=FLY[r.name]; i=[np.abs(r.xy[:,0]-x).argmin() for x in f['x']]; d_=np.maximum(np.maximum(i[0]-np.arange(n),np.arange(n)-i[1]),0)*STEP; u=np.clip(1-d_/f['run'],0,1); u=u*u*(3-2*u); z=z+(f['h']-z)*u
    r.deck=np.zeros(n,bool)
    for b in BR.get(r.name,[]):
        c=r.xy[:,1 if b[2]=='y' else 0];m=(c>min(b[:2]))&(c<max(b[:2]))
        if len(b)>3: m&=r.xy[:,0]>b[3]
        if len(b)>4: m&=r.xy[:,1]<b[4]
        if len(b)>5: m&=r.xy[:,0]<b[5]
        if len(b)>6: m&=r.xy[:,1]<b[6]
        i=np.nonzero(m)[0]; r.deck[i]=True; lo_=1266 if r.name not in('Rajmarg','Nadi road') else 0; 
        if r.name not in FLY: z[i[0]:i[-1]+1]=np.linspace(max(z[i[0]],lo_),max(z[i[-1]],lo_),i[-1]-i[0]+1)
        if r.name in SAG: t_=np.linspace(-1,1,i[-1]-i[0]+1); z[i[0]:i[-1]+1]-=SAG[r.name]*(1-t_**2)      # (a hanging bridge hangs)
    r.z=z

ROADS[0].deck=np.zeros(len(TODAY),bool)
ring=NAMES['Rajmarg']; ring.tun=(ring.xy[:,0]<-1100)&(ring.xy[:,1]>330)&(ring.xy[:,1]<1010)
