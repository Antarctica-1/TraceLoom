// Browser-generated HARs from three locally running upstream projects.
import Fastify from 'fastify'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync,readFileSync } from 'node:fs'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { analyze, project, markdown, verify } from '../src/core.js'
import { analyze as previous } from './v03/core.js'
const root=mkdtempSync(join(tmpdir(),'loom-local-'))
const versions=JSON.parse(readFileSync('eval/package.json')).dependencies
const host='127.0.0.1'
const report=[]
async function launch(name){
  if(name==='fastify'){
    const app=Fastify({logger:false})
    app.get('/',()=> 'ready')
    app.post('/api/order',{schema:{body:{type:'object',required:['sku'],properties:{sku:{type:'string'}}}}},
      async req=>({sku:req.body.sku}))
    const origin=await app.listen({host,port:0})
    return {origin,close:()=>app.close()}
  }
  if(name==='hono'){
    const app=new Hono()
    app.get('/',c=>c.text('ready'))
    app.get('/api/search',c=>c.json({q:c.req.query('q')}))
    const srv=serve({fetch:app.fetch,hostname:host,port:0})
    await once(srv,'listening')
    return {origin:'http://'+host+':'+srv.address().port,close:()=>new Promise(r=>srv.close(r))}
  }
  // Isolate the Vite web root from HAR files and keep it on the checkout drive.
  const webRoot=mkdtempSync(join(process.cwd(),'eval','.loom-fixture-'))
  writeFileSync(join(webRoot,'fixture.txt'),'local fixture')
  writeFileSync(join(webRoot,'module.ts'),'export const demo: number = 42')
  const server=await createServer({root:webRoot,configFile:false,envFile:false,logLevel:'error',server:{host,port:0,hmr:false},optimizeDeps:{noDiscovery:true}})
  await server.listen()
  return {origin:'http://'+host+':'+server.httpServer.address().port,close:()=>server.close()}
}
const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
try{
 for(const name of ['fastify','hono','vite']){
  const service=await launch(name)
  try{
   const docs=[]
   for(const after of [false,true]){
     const path=join(root,name+after+'.har')
     const ctx=await browser.newContext({recordHar:{path,content:'embed'}})
     const page=await ctx.newPage()
     const start=await page.goto(service.origin+(name==='vite'?'/fixture.txt':'/'))
     assert.equal(start.status(),200,name+' fixture did not load')
     console.log(name,after?'reordered':'baseline')
     const replies=await page.evaluate(async ({name,after})=>{
       const ids=Array.from({length:24},(_,i)=>after?23-i:i)
       return Promise.all(ids.map(async id=>{
         const sku='PRIVATE_TEST_'+id
         let url,init
         if(name==='fastify'){
           url='/api/order'
           init={method:'POST',headers:{'content-type':'application/json'},
             body:JSON.stringify(after?{qty:1,sku}:{sku,qty:1})}
         }else if(name==='hono'){
           url='/api/search?'+(after?'page=1&q='+sku:'q='+sku+'&page=1')
         }else url='/module.ts?variant='+sku
         const response=await fetch(url,init)
         const body=await response.text()
         return {id,status:response.status,matched:response.ok&&body.includes(name==='vite'?'42':sku)}
       }))
     },{name,after})
     await ctx.close()
     assert.deepEqual(replies.filter(r=>!r.matched),[],name+' response validation failed')
     const doc=JSON.parse(readFileSync(path,'utf8'))
     doc.log.entries=doc.log.entries.filter(e=>/\/(api\/(order|search)|module\.ts)(\?|$)/.test(e.request.url))
     assert.equal(doc.log.entries.length,24)
     docs.push(doc)
   }
   const truth=(doc,i)=>{
     const req=doc.log.entries[i].request
     return (req.postData?.text||req.url).match(/PRIVATE_TEST_\d+/)[0]
   }
   function measure(engine){
     const {rows}=engine(docs[1],docs[0])
     const automatic=rows.filter(r=>r.reference)
     const correct=automatic.filter(r=>truth(docs[1],r.index)===truth(docs[0],r.reference.index)).length
     const clean=project(rows)
     assert.equal(verify(clean),24)
     assert.doesNotMatch(JSON.stringify(clean)+markdown(rows),/PRIVATE_TEST_|127\.0\.0\.1|api\/order|module\.ts/)
     return {automatic:automatic.length,correct}
   }
   const result={name,version:versions[name],eligible:24,before:measure(previous),after:measure(analyze)}
   assert.equal(result.after.correct,24)
   report.push(result)
  } finally{await service.close()}
 }
 console.table(report)
 writeFileSync('eval/projects-result.json',JSON.stringify({browser:browser.version(),report},null,2))
}finally{await browser.close()}
