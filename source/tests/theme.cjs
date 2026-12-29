// Real browser, local manual profile only. No player saves, game, or remote dependencies.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 p.setDefaultTimeout(6000);
 const errors=[],net=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message,e.stack?.slice(0,170))});
 p.on('request',r=>{if(/^http/.test(r.url()))net.push(r.resourceType())});
 const action=(a,k,root='')=>p.locator(root+' [data-action="'+a+'"]'+(k==null?'':'[data-key="'+k+'"]')).first().click();
 const loaded=()=>p.waitForSelector('html[data-loaded=true]');
 const theme=async t=>assert.equal(await p.locator('html').getAttribute('data-theme'),t);
 const reports=[];
 const inspect=async(name,picture=true)=>{
   await p.waitForTimeout(420);
   if(picture)await p.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'});
   const problems=await p.evaluate(()=>{
    const conflicts=[],issues=[];
    const color=s=>s.match(/[\d.]+/g)?.map(Number)||[255,255,255,1];
    const over=(a,b)=>a.slice(0,3).map((c,k)=>c*(a[3]??1)+b[k]*(1-(a[3]??1)));
    const lum=rgb=>rgb.reduce((s,x,i)=>{x/=255;return s+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4))},0);
    const controls=[...document.querySelectorAll('.header button')].filter(b=>b.offsetWidth);
    for(const [i,el]of controls.entries()){
      const r=el.getBoundingClientRect();
      if(r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+1)conflicts.push(el.id||el.dataset.action);
      for(const b of controls.slice(i+1)){
        const s=b.getBoundingClientRect();
        if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+.7&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+.7)conflicts.push(el.id+' + '+b.id);
      }
    }
    for(const el of document.querySelectorAll('.header *,.rail *,.panel *,.dialog *,.binding')){
      if(el instanceof SVGElement||!el.offsetWidth||!el.offsetHeight||el.closest('button:disabled,.padkey,.keyline,.compass'))continue;
      const text=[...el.childNodes].find(t=>t.nodeType===3&&t.textContent.trim());
      if(!text)continue;
      const cs=getComputedStyle(el),stack=[];
      for(let n=el;n;n=n.parentElement){
        const s=getComputedStyle(n);
        const bg=s.backgroundImage.match(/rgba?\([^)]+\)/)?.[0]||s.backgroundColor;
        stack.push(color(bg));if((stack.at(-1)[3]??1)===1)break;
      }
      const bg=stack.reverse().reduce((b,a)=>over(a,b),[255,255,255]);
      const f=lum(over(color(cs.color),bg))+.05,v=lum(bg)+.05;
      const ratio=Math.max(f,v)/Math.min(f,v);
      if(ratio<(parseFloat(cs.fontSize)>=19?3:4.45))issues.push([el.className,text.textContent.trim().slice(0,9),+ratio.toFixed(2)]);
    }
    return {conflicts,issues:issues.slice(0,10)};
   });
   if(problems.issues.length||problems.conflicts.length)reports.push([name,problems]);
 };
 try{
   await p.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString());await loaded();
   await theme('dawn');await inspect('dawn');
   await action('theme');await theme('night');await inspect('night');
   await p.reload();await loaded();await theme('night');await action('theme');await theme('dawn');
   await p.reload();await loaded();await theme('dawn');
   await action('nav','explore');await action('filters');await inspect('dawn-filters');await action('filters');
   await action('nav','more');await action('connect',null,'#railBody');await inspect('dawn-save');await action('close-modal');
   for(const section of ['route','npc','video','stats']){await action('nav',section==='npc'?'side':'more','#tabs');await action('nav',section,'#railBody');await inspect('dawn-'+section,false)}
   await action('nav','map');await p.locator('#query').fill('钩爪护符');
   await action('inspect',535,'#railBody');await action('ground-view',535,'#detail');
   await p.waitForFunction(()=>document.querySelector('#keyline').innerText.includes('高清地图')&&document.getElementById('atlas').dataset.terrain==='off');
   await inspect('dawn-castle');
   await action('path-view',null,'#detail');
   await p.waitForSelector('#projection[data-surface=ready]',{timeout:7000});
   await inspect('dawn-preview');
   await action('close-modal',null,'#dialog');
   await action('theme');await theme('night');await inspect('night-castle');
   await action('theme');await theme('dawn');await action('home');
   for(const width of [1920,1440,1400,1366,1321,1280,1111,1000,930,891,800,751,721,720,420,390,375,360,320]){
     await p.setViewportSize({width,height:width>1200?800:740});
     if(width===390){
      assert.ok(await p.locator('#railBtn').isHidden());
      assert.ok(await p.locator('#railBody [data-action=follow-plan]').isVisible());
      assert.ok(await p.locator('#atlas').isVisible());
     }
     await inspect('dawn-'+width,[390,930].includes(width));
   }
   fs.writeFileSync('work/theme-report.json',JSON.stringify(reports,null,2));
   if(reports.length)console.log('Review',reports.length,JSON.stringify(reports.slice(0,3)).slice(0,680));
   assert.equal(net.length,0);assert.deepEqual(errors,[]);
   assert.ok(reports.every(([,r])=>!r.conflicts.length),'header overflow');
   assert.ok(reports.every(([,r])=>!r.issues.length),'low contrast');
   console.log('PASS light, dark, persistence, mobile controls, 19 widths, readable text, original map and 3D preview and zero network requests');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e).slice(0,400));process.exitCode=1});
