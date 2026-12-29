import fs from 'fs'; const {openProvinceNode}=await import('/home/user/road/province/node.js'); const {L}=await openProvinceNode(); const V=JSON.parse(fs.readFileSync('/home/user/web/all.json'));
const g=(x,y)=>L.height(x,y), id=process.argv[2]; 
const views=V.sort((a,b)=>parseInt(a.name)-parseInt(b.name)).map(v=>{const [x,y,h,w,q,f]=v.cam,c=Math.cos(q)*50,tx=x+Math.cos(w)*c,ty=y+Math.sin(w)*c; return {name:'s'+v.name.split('_')[0],cam:[x,y,h,tx,ty,g(x,y)+h+Math.sin(q)*50-g(tx,ty),f].map(a=>+a.toFixed(3))};});
fs.writeFileSync(`/mnt/project-files/new-world/check/jobs/${id}.json`,JSON.stringify({id,runs:[{name:'high',query:'q=high',size:[800,600],views}]})); console.log(views.length,views[0]);
