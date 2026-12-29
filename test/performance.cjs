// Edge runs locally with synthetic data. Durations are informational, DOM size is enforced.
const {chromium}=require('node:module').createRequire(require('node:path').resolve('eval/package.json'))('playwright-core')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
;(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true})
  try{
    for(const file of [...process.argv.slice(2),'TraceLoom.html']){
      const page=await browser.newPage()
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network')})
      await page.goto(pathToFileURL(file).href)
      const result=await page.evaluate(async()=>{
        const entries=Array.from({length:20000},(_,i)=>({
          request:{method:'GET',url:'https://sample.invalid/api/items/'+i+'?token=LOCAL_SECRET'},
          startedDateTime:new Date(1700000000000+i*10).toISOString(),time:12,
          response:{status:i%100===0?503:200,content:{text:'x'.repeat(1100)}}
        }))
        const blob=new File([JSON.stringify({log:{entries}})],'large.har')
        const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
        const t=performance.now()
        await openFile(blob,'current')
        await tick()
        const importMs=Math.round(performance.now()-t)
        const search=document.getElementById('search')
        const samples=[]
        for(const value of ['/items/1','/items/19','/items/199','/items/1999','/items/19999','']){
          const start=performance.now()
          search.value=value
          search.dispatchEvent(new Event('input'))
          document.querySelector('table').getBoundingClientRect()
          samples.push(Math.round(performance.now()-start))
        }
        const start=performance.now()
        for(let i=0;i<10;i++){
          const buttons=document.querySelectorAll('#more button')
          buttons[buttons.length===1?0:2].click()
          document.querySelector('table').getBoundingClientRect()
        }
        await tick()
        return {bytes:blob.size,count:document.querySelector('#scope').textContent,importMs,
          searchMedianMs:samples.sort((a,b)=>a-b)[2],tenPagesMs:Math.round(performance.now()-start),
          rendered:document.querySelectorAll('#rows tr').length}
      })
      console.log(result)
      assert.match(result.count,/20000/)
      if(file==='TraceLoom.html'){
        assert.equal(result.rendered,100)
        await page.locator('#more button').last().click()
        await page.locator('#rows button').last().click()
        assert.equal(await page.innerText('#ordinal'),'#20000')
        await page.click('#mask')
        assert.doesNotMatch(await page.innerText('body'),/LOCAL_SECRET|sample\.invalid/)
      }
      assert.deepEqual(errors,[])
      await page.close()
    }
  }finally{await browser.close()}
})()
