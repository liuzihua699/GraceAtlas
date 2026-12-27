const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:922},locale:'zh-CN'});
  page.on('pageerror',e=>console.log('error',e.message,e.stack?.slice(0,350)));
  page.on('console',v=>{if(v.type()==='error')console.log(v.text().slice(0,220))});
  await page.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString());
  await page.waitForTimeout(750);
  console.log(await page.evaluate(()=>document.documentElement.dataset.loaded+' '+document.getElementById('railBody').textContent.substring(0,100)));
  await page.screenshot({path:'work/start.png'});
 }finally{await browser.close()}
})().catch(e=>{console.log(e);process.exitCode=1});
