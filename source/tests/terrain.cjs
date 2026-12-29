// Verify both levels of vector data, the local texture pyramid and browser zoom.
// No game files, save reads, network requests or user names.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const db=require('../../data/relief.json'),tex=require('../../data/tiles.json'),book=require('../../data/book.json');
const link=pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString();
function checkFiles(){
 const groups=new Map(),blocks=new Set();
 let all=0,shapes=0,tiles=0;
 for(const [l,levels]of Object.entries(tex.layers)){
  for(const [z,[w,h]]of levels.entries()){
   for(let y=0;y<h;y+=tex.step)for(let x=0;x<w;x+=tex.step){
     const file='tiles/'+l+'/'+z+'/'+x/tex.step+'-'+y/tex.step+'.webp';
     const bytes=fs.readFileSync(file);
     assert.equal(bytes.toString('ascii',8,12),'WEBP');
     tiles++;
   }
  }
 }
 assert.equal(tiles,239);
 for(const [name,id,l,x,z,x0,z0,x1,z1,y0,y1,n,n2]of db.rows){
   assert.ok(!blocks.has(name));blocks.add(name);
   if(!groups.has(id))groups.set(id,[]);
   groups.get(id).push({l,x,z,x0,z0,x1,z1,y0,y1});
   for(const [key,bytes,level]of [['f',n,1],['l',n2,3]]){
     const source=fs.readFileSync('tiles/relief/'+key+name+'.css','utf8');
     assert.equal(source.length,bytes);assert.ok(source.length<4000000);
     assert.ok(source.startsWith('#relief-'+key+name+'{--atlas-data:"')&&source.endsWith('"}'));
     const payload=Buffer.from(source.split('"')[1],'base64'),raw=zlib.inflateSync(payload).toString();
     const [step,outer,rows]=JSON.parse(raw);
     assert.equal(step,(id==='m60'||id==='m61'?5:3)*level);
     assert.ok(/^[Mz 0-9]*$/.test(outer));
     for(const [height,shape]of rows){
        assert.ok(Number.isFinite(height)&&/^[Mz 0-9]+$/.test(shape));shapes++;
     }
     all++;
   }
 }
 const missing=[],mapped={};
 for(const n of book.nodes){
   if(!n.xyz)continue;
   const {block}=n.departure||n,id=block.startsWith('m60')||block.startsWith('m61')?block.slice(0,3):block;
   const [l,x,z]=n.p;
   if(!groups.get(id)?.some(b=>b.l===l&&b.x+b.x0*.25-4<=x&&b.x+b.x1*.25+4>=x&&b.z+b.z0*.25-4<=z&&b.z+b.z1*.25+4>=z))missing.push(n.id);
   else mapped[l]=(mapped[l]||0)+1;
 }
 console.log('PASS',all,'geometry bundles',groups.size,'scenes',shapes,'height bands',tiles,'WebP tiles. In bounds',mapped,'outside or edge',missing.length);
 assert.deepEqual(missing,[]);
}
async function ui(browser,dpr){
 const page=await browser.newPage({viewport:{width:dpr>1?1256:1440,height:dpr>1?790:900},deviceScaleFactor:dpr,locale:'zh-CN'});
 const errors=[],traffic=[],geometry=[];
 page.on('pageerror',e=>errors.push(e.message.slice(0,160)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))});
 page.on('request',r=>{if(/^https?:/.test(r.url()))traffic.push(r.resourceType());if(r.url().includes('/tiles/relief/'))geometry.push(r.url())});
 await page.addInitScript(require('./observe-tiles.cjs'));
 await page.addInitScript(()=>{
   // Both legacy modes used to change what happened when users zoomed in.
   localStorage.setItem('grace-atlas.v2.ground',devicePixelRatio===1?'ground':'art');
   window.paintInfo={layers:{},relief:0,duration:[]};
   const g=CanvasRenderingContext2D.prototype,original=g.drawImage,fill=g.fill;
   g.drawImage=function(...args){
    if(this.canvas.id!=='atlas')return original.apply(this,args);
    const file=tileSource(args[0]),m=file.match(/\/tiles\/guide-[a-f0-9]+\/(\d)\/(\d)\/(\d+)-(\d+)\.webp/);
    if(m){paintInfo.layers[m[1]+'-'+m[2]]=true;paintInfo.layers[m[1]]=true}
    if(file.endsWith('underground.png'))throw Error('low-resolution screenshot on guide');
    return original.apply(this,args);
   };
   g.fill=function(...args){if(args[0] instanceof Path2D&&args[1]==='evenodd')paintInfo.relief++;return fill.apply(this,args)};
 });
 const click=async(a,k,scope='')=>page.locator(scope+' [data-action="'+a+'"]'+(k==null?'':'[data-key="'+k+'"]')).first().click({timeout:3500});
 const pic=async name=>{
   await page.waitForTimeout(550);
   if(dpr===1)await page.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'});
 };
 const query=async(q,i)=>{
    await page.locator('#query').fill(q);
    await click('inspect',String(i),'#railBody');
 };
 const waitTile=async k=>page.waitForFunction(k=>!!paintInfo.layers[k],k,{timeout:8000});
 const waitMap=async text=>page.waitForFunction(t=>document.querySelector('#keyline').textContent.includes(t)&&document.querySelector('#atlas').dataset.terrain==='off',text,{timeout:6500});
 try{
   await page.goto(link);await page.waitForSelector('html[data-loaded=true]');
   await query('壶村',751);await waitTile('0');await pic('hd-jar');
   const initial=await page.locator('#keyline').innerText();assert.match(initial,/视野内/);assert.doesNotMatch(initial,/高清地图|备用底图/);
   await click('ground-view',751,'#detail');await waitMap('视野内');await pic('close-jar');
   await click('close-side',null,'#detail');await click('fit');await query('钩爪护符',535);
   await click('ground-view','535','#detail');await waitMap('视野内');await pic('close-castle');
   await click('close-side',null,'#detail');await click('relief');assert.ok((await page.locator('#dialog').innerText()).includes('115 米'));
   await click('ground-floor','0');await click('ground-floor','-5');assert.ok((await page.locator('#dialog').innerText()).includes('110 米'));
   await click('ground-floor','5');await click('close-modal');await waitMap('仅附近高度 115 米');await waitMap('同层标记');
   await click('relief');await page.locator('#floorPins').uncheck();await click('close-modal');await waitMap('仅附近高度 115 米');
   await page.waitForFunction(()=>!document.querySelector('#keyline').textContent.includes('同层标记'));
   await click('relief');await page.locator('#floorPins').check();await click('close-modal');await waitMap('同层标记');
   await pic('close-floor');
   await click('layer','1');await query('希芙拉河岸',1395);await click('ground-view',1395,'#detail');await waitTile('1');await waitMap('视野内');
   await pic('close-river');
   await click('layer','2');await query('幽影城正门',4824);await waitTile('2');await pic('hd-shadow');
   await click('ground-view',4824,'#detail');await waitMap('视野内');await pic('close-shadow');
   assert.deepEqual(geometry,[],'unexpected contour request on a world map');
   await click('layer','3');await query('大赐福',810);
   await page.waitForFunction(()=>document.querySelector('#keyline').textContent.includes('圆桌厅堂')&&document.querySelector('#atlas').dataset.terrain==='ready');
   await pic('close-hold');
   await click('layer','0');await click('fit');await click('relief');
   assert.equal(await page.locator('#dialog [data-action=ground-mode]').count(),0);
   await click('close-modal');
   await query('壶村',751);await click('close-side',null,'#detail');await click('zoom-in');await click('zoom-in');
   await waitMap('视野内');
   assert.equal(await page.evaluate(()=>localStorage.getItem('grace-atlas.v2.ground')),dpr===1?'ground':'art');
   assert.deepEqual(traffic,[]);assert.deepEqual(errors,[]);
   console.log('PASS offline browser DPR',dpr,'original maps, independent floor filter, underground, DLC, roundtable',JSON.stringify(await page.evaluate(()=>paintInfo.layers)));
 }catch(e){await pic('terrain-failure');console.error(errors.slice(0,3));throw e}
 finally{await page.close()}
}
(async()=>{
 checkFiles();
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 try{for(const dpr of [1,2])await ui(b,dpr)}
 finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,380));process.exitCode=1});
