// Real browser distributions; loopback only. Truth stays outside the HAR.
import {chromium} from 'playwright-core'
import express from 'express'
import {once} from 'node:events'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import assert from 'node:assert/strict'
import {analyze,project,verify,markdown} from '../src/core.js'
import {pathToFileURL} from 'node:url'

const versions=JSON.parse(readFileSync('eval/package.json')).dependencies
const app=express()
for(const [id,file] of Object.entries({axios:'axios/dist/axios.min.js',jquery:'jquery/dist/jquery.min.js',superagent:'superagent/dist/superagent.min.js'})){
  app.get('/'+id+'.js',(_,res)=>res.sendFile(resolve('eval/node_modules',file)))
}
app.use('/ky',express.static(resolve('eval/node_modules/ky/distribution')))
app.get('/',(_,res)=>res.send('<title>Loopback client</title>'))
app.get('/poll',(_,res)=>res.set('Cache-Control','no-store').json({ok:true}))
app.get('/items', (req,res)=>res.json({sku:req.query.sku}))
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
const root=mkdtempSync(join(tmpdir(),'loom-client-'))
const server=app.listen(0,'127.0.0.1')
async function capture(client,after){
  const path=join(root,client+after+'.har')
  const ctx=await browser.newContext({recordHar:{path}})
  const origin='http://127.0.0.1:'+server.address().port
  const page=await ctx.newPage()
  await page.goto(origin)
  if(client!=='ky')await page.addScriptTag({url:origin+'/'+client+'.js'})
  const session=await ctx.newCDPSession(page)
  const calls=[]
  await session.send('Network.enable')
  session.on('Network.requestWillBeSent',ev=>{
    if(ev.request.url===origin+'/poll')calls.push(ev.initiator)
  })
  const steps=['home','basket','review','profile','help','confirm']
  if(after)steps.splice(2,0,'shipping')
  const ids=[0,1,2,3,4,5,6,7,8,9,10,11]
  if(after)ids.reverse()
  await page.evaluate(async({client,steps,ids,after})=>{
    const ky=client==='ky'?(await import('/ky/index.js')).default:null
    async function read(url){
      if(ky)return ky(url).json()
      if(client==='jquery')return window.jQuery.getJSON(url)
      if(client==='axios')return (await window.axios.get(url)).data
      return (await window.superagent.get(url)).body
    }
    for(const step of steps)if(!(await read('/poll')).ok)throw Error(step)
    for(const id of ids){
      const sku='LOCAL_ONLY_'+id
      const query=after?'page=1&sku='+sku:'sku='+sku+'&page=1'
      if((await read('/items?'+query)).sku!==sku)throw Error('unexpected response')
    }
  },{client,steps,ids,after})
  await ctx.close()
  const doc=JSON.parse(readFileSync(path))
  const entries=doc.log.entries=doc.log.entries.filter(e=>/^\/(poll|items)$/.test(new URL(e.request.url).pathname))
  assert.equal(entries.length,steps.length+ids.length)
  assert.equal(calls.length,steps.length)
  for(const [i,step] of steps.entries()){
    assert.equal(entries[i].request.url,origin+'/poll')
    assert.ok(calls[i].stack?.callFrames.length)
    entries[i]._initiator=calls[i]
    entries[i]._traceloomOperation=step
  }
  return {doc,labels:steps.concat(ids)}
}
try{
  await once(server,'listening')
  for(const name of ['axios','jquery','superagent','ky']){
    const old=await capture(name,false),now=await capture(name,true)
    for(const allowExpansion of [false,true]){
      const {rows}=analyze(now.doc,old.doc,{allowExpansion})
      const auto=rows.filter(r=>r.reference)
      const correct=auto.filter(r=>now.labels[r.index]===old.labels[r.reference.index])
      console.log(name,versions[name],{allowExpansion,automatic:auto.length,correct:correct.length,eligible:18})
      assert.equal(correct.length,auto.length)
      assert.equal(auto.length,allowExpansion?18:12)
      assert.equal(verify(project(rows)),19)
      assert.doesNotMatch(JSON.stringify(project(rows))+markdown(rows),/LOCAL_ONLY_|127\.0\.0\.1|shipping/)
    }
    if(name==='axios'){
      const ui=await browser.newPage()
      await ui.goto(pathToFileURL(resolve('TraceLoom.html')).href)
      const result=await ui.evaluate(({a,b})=>{
        install(a,b,false)
        const count=()=>state.rows.filter(r=>r.reference).length
        const counts=[count()]
        for(let i=0;i<2;i++){
          if(document.getElementById('strict').hidden)throw Error('missing switch')
          document.getElementById('strict').click()
          counts.push(count())
        }
        return counts
      },{a:now.doc,b:old.doc})
      assert.deepEqual(result,[12,18,12])
      await ui.click('#growthDemo')
      await ui.locator('#rows input').first().uncheck()
      await ui.click('#strict')
      assert.equal(await ui.locator('#rows input:checked').count(),3)
      assert.equal(await ui.getByRole('button',{name:'Extra matches 3',exact:true}).count(),1)
      await ui.click('#lang')
      await ui.getByRole('button',{name:'增量推断 3',exact:true}).click()
      assert.equal(await ui.locator('#rows tr').count(),3)
      await ui.click('#growthDemo')
      assert.equal(await ui.locator('#quality').innerText().then(s=>s.includes('已配对 0')),true)
    }
  }
}finally{
  await browser.close()
  server.close()
  rmSync(root,{recursive:true,force:true})
}
