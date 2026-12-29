import fs from 'fs';
const root=process.argv[2], out=process.argv[3];
const {openProvinceNode}=await import(root+'/province/node.js'); const v=await openProvinceNode(); const {land:P,L,homes,streets,plants}=v;
const LAP=JSON.parse(fs.readFileSync('/mnt/project-files/new-world/check/index/lap.json'));
const O={roads:P.roads.map(R=>({name:R.name,n:R.n,from:R.from,to:R.to,ds:R.ds,dual:R.dual,keys:Object.keys(R)})),keys:Object.keys(P)};
O.R=P.roads.map(R=>({name:R.name,ds:R.ds,from:R.from,to:R.to,x:[...R.x].map(a=>+a.toFixed(1)),y:[...R.y].map(a=>+a.toFixed(1)),g:[...R.g],w:[...R.w],bl:[...R.builtL],br:[...R.builtR]}));
O.lines=P.lines.map((l,i)=>({i,kind:l.kind,half:l.half,name:l.name,p:Array.from(P.lineP.slice(2*l.at,2*(l.at+l.n)),a=>+a.toFixed(1))})).filter(l=>{for(let k=0;k<l.p.length;k+=2)if(l.p[k]>-2200&&l.p[k]<4200&&l.p[k+1]>-7900&&l.p[k+1]<6200)return true;return false;});
O.poles=streets.lines.flat().filter(p=>p.big).map(p=>[+p.x.toFixed(1),+p.y.toFixed(1),p.high?1:0]);
const K=P.kerbs; O.kerbs=K.runs.map(r=>({island:!!r.island,ring:!!r.ring,p:Array.from(K.p.slice(2*r.at,2*(r.at+r.n)),a=>+a.toFixed(1)),kind:Array.from(K.kind.slice(r.at,r.at+r.n)),w:Array.from(K.w.slice(r.at,r.at+r.n))}));
// trees near the road
const cells=new Set(); for(let i=0;i<LAP.length;i+=20){const [x,y]=LAP[i];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)cells.add(`${Math.floor(x/48)+a},${Math.floor(y/48)+b}`);}
O.trees=[];for(const c of cells){const [i,j]=c.split(',').map(Number);for(const t of plants.cellTrees(i,j))O.trees.push([t.kind,+(t.x).toFixed(1),+(t.y).toFixed(1),+(t.scale||t.k||1).toFixed(2)]);}
O.life=[];O.faces=[];const sq=new Set();for(let i=0;i<LAP.length;i+=40){const [x,y]=LAP[i];for(const dx of[-30,30])for(const dy of[-30,30])sq.add(`${Math.floor((x+dx)/256)},${Math.floor((y+dy)/256)}`);}
for(const c of sq){const [i,j]=c.split(',').map(Number);const b=streets.block(i,j,0);O.life.push([i,j,b.life]);if(b.signs)O.faces.push([b.ox,b.oy,Array.from(b.signs)]);}
fs.writeFileSync(out,JSON.stringify(O)); console.log(O.roads,O.lines.length,O.poles.length,O.trees.length,O.trees[0],JSON.stringify(O.life[0]).slice(0,400));
O.open=P.roads.map(R=>R.open); O.mouths=P.roads.map(R=>R.mouths); fs.writeFileSync(out,JSON.stringify(O)); console.log(JSON.stringify(O.open[0]).slice(0,300),JSON.stringify(O.mouths[0]).slice(0,300));
