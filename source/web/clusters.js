// Stable, screen-space collision lookup. Match the first overlapping group in
// drawing order, including negative positions just outside the visible map.
(function(out){
 'use strict';
 function distribute(bins,w,hits){
    const stride=Math.ceil(w/24)+8;
    const cells=new Map();
    for(const b of bins.values()){
       const n=b.ids.length;
       const x=b.sx/n,y=b.sy/n,r=n>1?Math.min(17,11.8+Math.log(n)*.96):12;
       const cell=Math.floor(x/24)+Math.floor(y/24)*stride;
       let found=hits.length;
       // Same 24px broad phase as the pairwise test, considering every
       // adjacent grid square. Ring radius can change when a group grows.
       for(let u=cell-stride;u<=cell+stride;u+=stride)for(let k=u-1;k<=u+1;k++){
          const items=cells.get(k);
          if(items)for(const i of items){
             if(i>=found)break;
             const p=hits[i];
             if(Math.abs(p.x-x)<24&&Math.abs(p.y-y)<24&&Math.hypot(p.x-x,p.y-y)<p.r+r-3){found=i;break}
          }
       }
       if(found<hits.length){
          const near=hits[found];near.ids.push(...b.ids);near.r=Math.max(13,r,near.r);
       }else{
          let items=cells.get(cell);
          if(!items){items=[];cells.set(cell,items)}
          items.push(hits.length);hits.push({x,y,r,ids:b.ids});
       }
    }
 }
 out.AtlasClusters={distribute};
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis);
