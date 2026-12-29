import fs from 'fs';
const {openProvinceNode}=await import('/home/user/road/province/node.js'); const {land:P,L}=await openProvinceNode();
const D=P.roads.filter(R=>R.dual); const q=L.newAt(); const LAP=JSON.parse(fs.readFileSync('/mnt/project-files/new-world/check/index/lap.json'));
// along the lap: is the middle between the two ways open (1) or strip, width of the way driven, strip's width
const O=[]; for(let s=15900;s<31750;s+=2){const [x,y]=LAP[s]; let b=[1e9]; for(const R of D)for(let r=R.from;r<=R.to;r++){const e=(R.x[r]-x)**2+(R.y[r]-y)**2; if(e<b[0])b=[e,R,r];} const [,R,r]=b; O.push([s,L.at(R.x[r],R.y[r],q).what,+R.w[r].toFixed(1),+(2*R.g[r]-R.w[r]).toFixed(1)]);}
fs.writeFileSync('/tmp/gap.json',JSON.stringify(O));
