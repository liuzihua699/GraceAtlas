'use strict';
const {openGuide}=require('./guide-simple.cjs'),assert=require('node:assert/strict');
const presets=[[320,625],[375,667],[390,844],[480,880],[720,800],[721,620],[810,640],[940,720],[1024,768],[1161,640],[1280,720],[1440,900],[1920,1080],[2560,1080]];
const views=['map','loot','side','more','explore'];
const failed=[];
async function test(dpr,pairs){
 const {b,p,errors,nav,shot,act}=await openGuide({width:pairs[0][0],height:pairs[0][1]},dpr);
 try{
  const inspect=async name=>{
   const issues=await p.evaluate(async name=>{
    for(let k=0;k<3;k++)await new Promise(requestAnimationFrame);
    const issues=[],inside=(r,x,y)=>r.left<=x&&x<=r.right&&r.top<=y&&y<=r.bottom;
    const unique=(sel)=>document.querySelector(sel);
    if(document.scrollingElement.scrollWidth>innerWidth+1)issues.push('page overflow');
    const atlas=unique('#atlas'),r=atlas.getBoundingClientRect();
    if(atlas.width!==Math.round(r.width*devicePixelRatio)||atlas.height!==Math.round(r.height*devicePixelRatio))issues.push('native DPI');
    const ids=['.header','.workspace','.rail','#railBody','#railBody .desk-actions','.desk-links','.desk-copy','.desk-page h1','.bar','#layers','#detail','#filters','#dialog'];
    for(const id of ids){
     const e=unique(id);
     if(e?.clientWidth&&e.scrollWidth>e.clientWidth+3)issues.push('over '+id);
    }
    if(name==='map'&&innerHeight>=690){
     const primary=unique('#railBody .desk-cta'),q=primary.getBoundingClientRect();
     if(q.bottom>innerHeight+1)issues.push('primary below fold');
    }
    if(['map','loot','side','more','explore'].includes(name)){
     const buttons=[...document.querySelectorAll('.header button,#mapShortcuts button,.desk-actions button,.desk-links button,.bar button')];
     const conflicts=[];
     for(const e of buttons){
       const a=e.getBoundingClientRect();
       if(!a.width||getComputedStyle(e).visibility==='hidden')continue;
       if(a.left<-.5||a.right>innerWidth+.5)issues.push('edge '+e.dataset.action);
       if(a.top>=innerHeight||a.bottom>innerHeight)continue;
       if(conflicts.some(q=>inside(q,a.x+a.width*.5,a.y+a.height*.5)))issues.push('conflict '+e.dataset.action);
       conflicts.push(a);
       if(!e.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)))issues.push('covered '+e.dataset.action+' '+e.dataset.key);
     }
    }
    return issues;
   },name);
   if(issues.length)failed.push([name,await p.viewportSize(),dpr,issues]);
  };
  for(const [width,height] of pairs){
   await p.setViewportSize({width,height});
   for(const name of views){await nav(name);await inspect(name)}
   if(width===320||width===810||width===2560)await shot('explore-'+width);
   await nav('map');
   if(width===320||width===810||width===2560||dpr===2)await shot('main-'+width+'-'+dpr);
   await act('inspect',null,'#railBody');await inspect('detail');await act('close-side',null,'#detail');
   await act('desk-mode');await inspect('route');await p.keyboard.press('Escape');
   if(width===320||width===390||width===721||dpr===2){
    await p.locator('#query').click();await p.locator('#query').fill('壶村');await inspect('search');
    await act('inspect',751,'#railBody');await inspect('search details');
    await p.keyboard.press('Escape');await p.keyboard.press('Escape');
   }
   console.log('layout',width,height,dpr);
  }
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
}
(async()=>{
 await test(1,presets);await test(2,[[1920,1080]]);
 if(failed.length)console.log(JSON.stringify(failed).slice(0,2500));
 assert.equal(failed.length,0);
 console.log('PASS five main views, details and route switch at fifteen sizes, keyboard and 4K DPI');
})().catch(e=>{console.error(e);process.exitCode=1});
