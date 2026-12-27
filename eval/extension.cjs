const {chromium}=require('playwright-core'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=path.resolve(process.env.EXTENSION_DIR||'extension')
 const channel=process.env.BROWSER||'msedge'
 const ctx=await chromium.launchPersistentContext('',{channel,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--auto-open-devtools-for-tabs',...(channel==='chrome'?[]:['--disable-extensions-except='+dir,'--load-extension='+dir]),'--lang=en-US']})
 try{
 console.log(channel,ctx.browser()?.version())
 if(channel==='chrome'){
   const session=await ctx.browser().newBrowserCDPSession()
   const {id}=await session.send('Extensions.loadUnpacked',{path:dir})
   await new Promise(r=>setTimeout(r,1200))
   assert.ok((await session.send('Extensions.getExtensions')).extensions.some(x=>x.id===id&&x.enabled&&x.version===require('../package.json').version))
 }
 let page=ctx.pages()[0]
 let count=0
 await ctx.route('https://fixture.invalid/**',r=>r.fulfill({status:r.request().url().includes('/items')&&++count>1?503:200,contentType:'text/html',body:'<script>async function same(){await(await fetch(\"/poll?page=1\")).text()} async function firstAction(){await same()} async function secondAction(){await same()}</script>'}))
 await page.goto('https://fixture.invalid/')
 if(channel==='chrome'){
    const first=page
    const next=ctx.waitForEvent('page')
    await first.evaluate(()=>{window.open('https://fixture.invalid/','_blank')})
    page=await next
    await page.waitForLoadState()
    await first.close()
 }
 const cdp=await ctx.newCDPSession(page)
 const pause=n=>page.waitForTimeout(n)
 async function target(pattern){
   for(let i=0;i<30;i++){
     const t=(await cdp.send('Target.getTargets')).targetInfos.find(t=>pattern.test(t.url))
     if(t)return t.targetId
     await pause(150)
   }
   console.log((await cdp.send('Target.getTargets')).targetInfos.map(t=>[t.type,t.url.slice(0,80)])); throw Error('Missing target '+pattern)
 }
 async function connect(pattern){
   const {sessionId}=await cdp.send('Target.attachToTarget',{targetId:await target(pattern),flatten:false})
   let seq=0
   return async expression=>{
     const id=++seq
     const answer=new Promise(resolve=>{
       function receive(m){
         if(m.sessionId===sessionId&&JSON.parse(m.message).id===id){cdp.off('Target.receivedMessageFromTarget',receive);resolve(JSON.parse(m.message))}
       }
       cdp.on('Target.receivedMessageFromTarget',receive)
     })
     await cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true,userGesture:true,awaitPromise:true}})})
     const obj=await answer
     if(obj.error||obj.result?.exceptionDetails)throw Error(JSON.stringify(obj))
     return obj.result.result.value
   }
 }
 if(channel!=='chrome')await target(/extension:.*devtools.html/)
 await pause(1000)
 const dev=await connect(/^devtools:/)
 const tabs=await dev(`(async()=>{
 const ui=await import('./ui/legacy/legacy.js')
 const pane=ui.InspectorView.InspectorView.instance().tabbedPane
 const ids=pane.tabIds()
 const id=ids.find(id=>id.includes('extension')||id.includes('TraceLoom'))
 if(id)pane.selectTab(id,true)
 return ids
 })()`)
 console.log(tabs)
 const panel=await connect(/extension:.*panel.html/)
 await pause(450)
 const press=id=>panel("document.getElementById('"+id+"').click()")
 const info=()=>panel("document.getElementById('recordInfo').textContent")
 for(const phase of ['good','bad']){
   await press('rec')
   await page.evaluate(async phase=>{await (await fetch('/items')).text()},phase)
   await pause(400)
   console.log(await info())
   await press('rec')
   console.log(await info())
 }
 assert.match(await panel("document.getElementById('detail').textContent"),/200 → 503/)
 await press('snapshot');await pause(500)
 assert.match(await info(),/Imported|已导入/)
 await press('reset')
 for(const role of ['base','current']){
   await panel("document.getElementById('role').value='"+role+"'")
   await press('rec')
   for(const fn of (role==='base'?['firstAction','secondAction']:['secondAction','firstAction'])){
     await page.evaluate(fn=>window[fn](),fn)
     await pause(150)
   }
   await pause(350);await press('rec')
 }
 const inspect=()=>panel("state.rows.map(r=>[r.evidence,r.match,r.reference?.index])")
 const stack=await inspect()
 console.log('stack',stack)
 assert.deepEqual(stack.map(x=>x[2]),[1,0])
 assert.ok(stack.every(x=>(x[0]&4)&&x[1]==='上下文一致'))
 await press('reset')
 for(const role of ['base','current']){
   await panel("document.getElementById('role').value='"+role+"'")
   await press('rec')
   for(let step=0;step<2;step++){
     await press('step');await pause(100)
     await page.evaluate(()=>window.same())
     await pause(180)
   }
   await pause(400);await press('rec')
 }
 const marked=await inspect()
 console.log('steps',marked)
 assert.deepEqual(marked.map(x=>x[2]),[0,1])
 assert.ok(marked.every(x=>x[1]==='上下文一致'))
 await press('ctxDemo')
 assert.match(await panel("document.getElementById('detail').textContent"),/9 → 6/)
 await press('reset')
 assert.ok(await panel("document.getElementById('board').hidden"))
 require('node:fs').writeFileSync('eval/'+channel+'-panel.json',JSON.stringify({channel,version:ctx.browser().version(),recording:'200 → 503',snapshot:true,stack,marked,cleared:true},null,2))
 console.log('PASS real extension panel, user-triggered recording + baseline + snapshot')
 }finally{await ctx.close()}
})()
