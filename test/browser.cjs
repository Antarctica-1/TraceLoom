// Optional integration test. Supply playwright-core via NODE_PATH and install Edge.
const {chromium}=require('node:module').createRequire(require('node:path').resolve('eval/package.json'))('playwright-core')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const {mkdtempSync,readFileSync}=require('node:fs')
const {tmpdir}=require('node:os')
const assert=require('node:assert/strict')
;(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'TraceLoom-record-'))
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
 try {
  for(const mode of ['good','bad']){
    const ctx=await browser.newContext({recordHar:{path:join(dir,mode+'.har'),content:'embed'}})
    await ctx.route('**/*',route=>{
      const api=route.request().url().includes('/data')
      return route.fulfill({status:api&&mode==='bad'?503:200,contentType:api?'application/json':'text/html',
        body:api?'{"demo":"SYNTH_PRIVATE"}':'<title>local fixture</title>'})
    })
    const page=await ctx.newPage()
    await page.goto('https://fixture.invalid/')
    await page.evaluate(async()=>{await (await fetch('/data?key=SYNTH_PRIVATE',{headers:{'X-Example':'SYNTH_PRIVATE'}})).text()})
    await ctx.close()
  }
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network request')})
  await page.goto(pathToFileURL('TraceLoom.html').href)
  async function load(id,file){
    const f=page.waitForEvent('filechooser')
    await page.click('#'+id)
    await (await f).setFiles(join(dir,file))
  }
  await page.click('#reset')
  await load('current','bad.har')
  await page.waitForSelector('#rows tr.error',{timeout:4000})
  await load('baseline','good.har')
  await page.waitForSelector('#detail:has-text("200 → 503")',{timeout:4000})
  for(const [id,name] of [['download','output.har'],['save','output.md']]){
    if(id==='save')await page.click('#preview')
    const d=page.waitForEvent('download')
    await page.click('#'+id)
    await (await d).saveAs(join(dir,name))
    const data=readFileSync(join(dir,name),'utf8')
    assert.doesNotMatch(data,/SYNTH_PRIVATE|fixture\.invalid/)
    assert.match(data,/503/)
  }
  await page.click('.close')
  await load('check','output.har')
  await page.waitForSelector('#subject:has-text("Verified")',{timeout:4000})
  assert.deepEqual(errors,[])
  console.log('PASS '+browser.version()+' recorded pair, status change, HAR + Markdown, local-only, revalidation')
 } finally {await browser.close()}
})()
