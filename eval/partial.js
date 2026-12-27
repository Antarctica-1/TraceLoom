// Real browser requests to local frameworks. The oracle is the launch order,
// held outside the request. Simulate exporters dropping optional stack frames.
import {chromium} from 'playwright-core'
import express from 'express'
import Fastify from 'fastify'
import {Hono} from 'hono'
import {serve} from '@hono/node-server'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {analyze,project,verify} from '../src/core.js'
import {pathToFileURL} from 'node:url'
const previous=process.env.BASELINE_CORE
  ? (await import(pathToFileURL(process.env.BASELINE_CORE))).analyze : null

async function start(kind){
  const host='127.0.0.1'
  if(kind==='Fastify'){
    const app=Fastify()
    app.get('/',async()=> 'Ready')
    app.get('/items',async()=> 'ok')
    return {url:await app.listen({host,port:0}),close:()=>app.close()}
  }
  let server
  if(kind==='Hono'){
    const app=new Hono()
    app.get('/',c=>c.text('Ready'))
    app.get('/items',c=>c.text('ok'))
    server=serve({fetch:app.fetch,hostname:host,port:0})
  }else{
    const app=express()
    app.get('/',(_,res)=>res.send('Ready'))
    app.get('/items',(_,res)=>res.send('ok'))
    server=app.listen(0,host)
  }
  if(!server.listening)await once(server,'listening')
  return {url:'http://'+host+':'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))}
}
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
const root=mkdtempSync(join(tmpdir(),'loom-har-'))
try{
  console.log(browser.version())
  for(const kind of ['Express','Hono','Fastify']){
    const service=await start(kind)
    try{
      const docs=[],truth=[]
      for(const reverse of [false,true]){
        const path=join(root,kind+reverse+'.har')
        const ctx=await browser.newContext({recordHar:{path}})
        const order=Array.from({length:24},(_,i)=>reverse?(i*7+3)%24:i)
        truth.push(order)
        const page=await ctx.newPage()
        await page.goto(service.url)
        // Four operations x six callers. Neither component alone is unique.
        const frames=[]
        const cdp=await ctx.newCDPSession(page)
        await cdp.send('Network.enable')
        cdp.on('Network.requestWillBeSent',e=>{
          if(e.request.url.endsWith('/items?q=x'))frames.push(e.initiator)
        })
        await page.route('**/caller*.js',route=>route.fulfill({
          contentType:'application/javascript',
          body:'export function load(){return fetch("/items?q=x").then(r=>r.text())}'
        }))
        await page.evaluate(async order=>{
          const funcs=await Promise.all(Array.from({length:6},(_,i)=>
            import('/caller'+i+'.js').then(module=>module.load)))
          for(const n of order)if(await funcs[n%6]()!=='ok')throw Error('unexpected response')
        },order)
        await ctx.close()
        const doc=JSON.parse(readFileSync(path))
        const entries=doc.log.entries=doc.log.entries.filter(e=>e.request.url.endsWith('/items?q=x'))
        assert.equal(entries.length,24)
        assert.equal(frames.length,24)
        entries.forEach((e,i)=>{
          const stack=frames[i].stack
          const url=stack.callFrames[0].url
          assert.ok(url.endsWith('/caller'+order[i]%6+'.js'))
          e._initiator={url,stack:reverse&&i%3===0?undefined:stack}
          e._traceloomOperation='step'+Math.floor(order[i]/6)
        })
        docs.push(doc)
      }
      if(previous){
        const old=previous(docs[1],docs[0]).rows.filter(r=>r.reference)
        console.log(kind,'baseline automatic',old.length)
      }
      const {rows}=analyze(docs[1],docs[0])
      const automatic=rows.filter(r=>r.reference)
      const correct=automatic.filter(r=>truth[1][r.index]===truth[0][r.reference.index])
      console.log(kind,{eligible:24,automatic:automatic.length,correct:correct.length})
      assert.equal(correct.length,24)
      // Dropping operations makes each caller indistinguishable from three peers.
      for(const d of docs)for(const e of d.log.entries)delete e._traceloomOperation
      assert.equal(analyze(docs[1],docs[0]).rows.filter(r=>r.reference).length,0)
      assert.equal(verify(project(rows)),24)
      assert.doesNotMatch(JSON.stringify(project(rows)),/caller|127\.0\.0\.1|step\d/)
    }finally{await service.close()}
  }
}finally{await browser.close();rmSync(root,{recursive:true,force:true})}
