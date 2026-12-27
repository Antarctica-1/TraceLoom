const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {writeFileSync}=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:1280,height:800}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const mark='<svg viewBox="0 0 100 100" style="width:100%;height:100%" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="24" fill="#103341"/><g stroke-width="8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="M15 29H39L61 71H85" stroke="#59e1ba"/><path d="M15 71H39L61 29H85" stroke="#ffffff"/><path d="M15 50H26M74 50H85" stroke="#59e1ba"/></g></svg>'
 for(const size of [16,32,48,128,300]){
   await page.setViewportSize({width:size,height:size})
   await page.setContent('<body style="margin:0;padding:'+(size===128?16:0)+'px">'+mark+'</body>')
   await page.screenshot({path:size===300?'store/logo300.png':'extension/icon'+size+'.png',omitBackground:true})
 }
 for(const [width,height] of [[440,280],[1400,560]]){
   const large=width>500
   await page.setViewportSize({width,height})
   const bars=Array.from({length:12},(_,i)=>'<rect x="'+(i*38+6)+'" y="'+(i*26+8)+'" rx="6" height="13" width="'+[32,19,83,46,160,77,180,24,86,45,39,64][i]+'" fill="'+([4,6,8].includes(i)?'#ff946e':'#61dcba')+'"/>').join('')
   await page.setContent(`<body style="margin:0;background:#103341;color:#f4fffa;font-family:Segoe UI,sans-serif"><svg viewBox="0 0 540 340" style="position:absolute;right:-2%;bottom:0;width:${large?53:34}%;opacity:${large?1:0.65}">${bars}</svg><main style="position:absolute;top:18%;left:8%"><div style="width:5em;font-size:${large?22:12}px">${mark}</div><strong style="font-size:${large?104:47}px;letter-spacing:-.045em">TraceLoom</strong><div style="font-size:${large?34:18}px;margin-top:10px;color:#8de7ce">本地比对请求，脱敏分享故障</div></main></body>`)
   await page.screenshot({path:'store/promo'+width+'.png'})
 }
 await page.setViewportSize({width:1280,height:800})
 await page.goto(pathToFileURL('TraceLoom.html').href)
 await page.screenshot({path:'preview.png',fullPage:true})
 // Local preview of the packaged panel. No actual browser traffic is supplied.
 await page.addInitScript(()=>{window.chrome.devtools={network:{onRequestFinished:{removeListener(){}}}}})
 await page.goto(pathToFileURL('extension/panel.html').href)
 await page.click('#demo')
 await page.screenshot({path:'store/01-panel.png'})
 await page.click('#ctxDemo')
 await page.evaluate(()=>window.scrollTo(0,document.querySelector('.stats').offsetTop-15))
 assert.match(await page.innerText('#detail'),/9 → 6/)
 await page.screenshot({path:'store/04-context.png'})
 await page.click('#demo')
 await page.click('#filters button:text("失败")')
 await page.click('#groupCount')
 await page.locator('#rows tr').nth(1).click()
 await page.evaluate(()=>window.scrollTo(0,document.querySelector('.stats').offsetTop-15))
 await page.screenshot({path:'store/02-failures.png'})
 await page.click('#focus')
 await page.click('#preview')
 await page.screenshot({path:'store/03-preview.png'})
 assert.deepEqual(errors,[])
 console.log('rendered store assets')
 }finally{await browser.close()}
})()
