// Same group contents, coordinates, radii and order as the original loop.
const assert=require('node:assert/strict');
const {distribute}=require('../web/clusters.js').AtlasClusters;
let seed=4911;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function old(bins){
 const hits=[];
 for(const b of bins.values()){
    const n=b.ids.length;
    const x=b.sx/n,y=b.sy/n,r=n>1?Math.min(17,11.8+Math.log(n)*.96):12;
    const tooClose=hits.find(p=>Math.abs(p.x-x)<24&&Math.abs(p.y-y)<24&&Math.hypot(p.x-x,p.y-y)<p.r+r-3);
    if(tooClose){tooClose.ids.push(...b.ids);tooClose.r=Math.max(13,r,tooClose.r)}
    else hits.push({x,y,r,ids:b.ids});
 }
 return hits;
}
let total=0,combined=0;
for(const w of [1,149,360,1065,1920,3340,4219]){
 for(let pass=0;pass<12;pass++){
   const bins=[];
   for(let i=0;i<900;i++){
     const x=pass%2?(rand()*(w+50)-25):Math.round(rand()*(w+36)/24)*24-24;
     const y=pass%3?(rand()*(w*.65+50)-25):Math.round(rand()*(w*.65+34)/24)*24-24;
     const count=rand()<.7?1:Math.floor(rand()*37)+1;
     bins.push({sx:x*count,sy:y*count,ids:Array.from({length:count},(_,k)=>i*100+k)});
   }
   const got=[];
   distribute(structuredClone(bins),w,got);const expected=old(bins);
   assert.deepEqual(got,expected);
   total+=bins.length;combined+=got.length;
 }
}
console.log('PASS',total,'input groups and',combined,'matching hit targets up to 4219 px');
