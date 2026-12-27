// Optional local checks, uses the installed Playwright and a private headless Edge context.
const path=require('node:path'), fs=require('node:fs')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const base=path.resolve(__dirname,'../..')
;(async()=>{
  const guide=JSON.parse(fs.readFileSync(path.join(base,'data/guide.json'),'utf8'))
  const expected=[...new Set(guide.routes.map(r=>r.group))].flatMap(g=>guide.routes.filter(r=>r.group===g))
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']})
  try{
    const page=await browser.newPage({viewport:{width:1520,height:1020},offline:true})
    const errors=[]
    page.on('pageerror',err=>errors.push(String(err)))
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
    await page.goto(pathToFileURL(path.join(base,'手柄速查.html')).href)
    const take=file=>page.screenshot({path:path.join(base,'work',file+'.png')})
    await take('manual')
    const names=[]
    for(let i=0;i<Math.ceil(expected.length/25);i++){
       await page.locator('#pages button').nth(i).click()
       names.push(...await page.locator('.person strong').allTextContents())
    }
    assert.deepEqual(names,expected.map(r=>r.name))
    for(let [query,person] of [['狼哥','半狼布莱泽'],['lani','魔女菈妮'],['赎罪','误伤后赎罪'],['幽影之地','老兵安帕赫']]){
       await page.fill('#search',query)
       await page.locator('.person').filter({hasText:person}).first().click()
       assert.equal(await page.textContent('#name'),person)
       assert.equal(await page.locator('dialog details').count(),expected.find(r=>r.name===person).steps.length)
       assert.equal(await page.locator('details[open]').count(),0)
       await page.click('dialog summary')
       assert.equal(await page.locator('details[open]').count(),1)
       await page.keyboard.press('Escape')
    }
    await page.fill('#search','xxxxxxxx没有人物')
    assert.equal(await page.isVisible('#empty'),true)
    await page.fill('#search','')
    for(let n=0;n<3;n++){
       await page.locator('#devices button').nth(n).click()
       await page.evaluate(()=>document.querySelector('#shot').decode())
       assert((await page.textContent('#brief')).includes(['View','触摸板','F6'][n]))
       assert.equal(await page.locator('.pair').count(),13)
    }
    for(const btn of await page.locator('#gallery button').all()){
       await btn.click()
       await page.evaluate(()=>document.querySelector('#shot').decode())
       assert.equal(await page.evaluate(()=>document.querySelector('#shot').naturalWidth>1000),true)
    }
    await page.locator('#gallery button').first().click()
    await page.locator('#devices button').nth(1).click()
    for(const [width,height] of [[1920,1080],[1280,720],[1024,768],[820,1050],[410,890],[330,760]]){
       await page.setViewportSize({width,height})
       await page.evaluate(()=>scrollTo(0,0))
       const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
       assert.equal(overflow,0,'horizontal overflow @'+width)
       if(width===410)await take('manual-small')
    }
    assert.deepEqual(errors,[])
    console.log('Manual OK: offline, '+names.length+' entries, 3 control schemes, gallery, 6 layouts, search and details')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
