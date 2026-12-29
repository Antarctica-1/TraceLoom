// Real HTTP on loopback only. No external accounts, tokens or captured user traffic.
const express=require('express'),{buildSchema,graphql}=require('graphql')
const {chromium}=require('playwright-core')
const {mkdtempSync,readFileSync,unlinkSync,rmdirSync}=require('node:fs')
const {join}=require('node:path'),{tmpdir}=require('node:os')
const {once}=require('node:events'),assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
;(async()=>{
 const {analyze,project,verify,markdown}=await import('../src/core.js')
 const api=express(),site=express()
 const schema=buildSchema('type Query { account: String, health: String }')
 site.get('/',(_,res)=>res.send('<title>TraceLoom</title>'))
 const servers=[],files=[],dir=mkdtempSync(join(tmpdir(),'loom-ci-'))
 async function listen(app){
   const server=app.listen(0,'127.0.0.1')
   servers.push(server)
   await once(server,'listening')
   return 'http://127.0.0.1:'+server.address().port
 }
 let browser,bad=false,preflight=0
 try{
   const origin=await listen(site)
   api.use((req,res,next)=>{
     res.set('Access-Control-Allow-Origin',origin)
     if(req.method==='OPTIONS'){
       preflight++
       res.set('Access-Control-Allow-Headers','Content-Type, X-Test')
       res.set('Access-Control-Allow-Methods','POST')
       return res.sendStatus(204)
     }
     next()
   })
   api.use(express.json())
   api.post('/graphql',async(req,res)=>{
     const rootValue={health:'ok',account:()=>{if(bad)throw Error('PRIVATE_MARKER');return 'PRIVATE_MARKER'}}
     res.json(await Promise.all(req.body.map(({query})=>graphql({schema,rootValue,source:query}))))
   })
   api.get('/events',(_,res)=>res.type('text/event-stream').end('data: PRIVATE_MARKER\n\n'))
   const url=await listen(api)
   browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
   const logs=[]
   for(const fault of [false,true]){
     bad=fault
     const path=join(dir,bad?'incident.har':'base.har')
     files.push(path)
     const ctx=await browser.newContext({recordHar:{path,content:'embed'}})
     try{
       const page=await ctx.newPage()
       await page.goto(origin)
       await page.evaluate(async url=>{
         const response=await fetch(url+'/graphql',{method:'POST',headers:{'Content-Type':'application/json','X-Test':'PRIVATE_MARKER'},
           body:JSON.stringify([{query:'{health}'},{query:'{account}'}])})
         await response.json()
         await (await fetch(url+'/events')).text()
       },url)
     }finally{await ctx.close()}
     logs.push(JSON.parse(readFileSync(path,'utf8')))
   }
   assert.ok(preflight>0)
   const result=analyze(logs[1],logs[0])
   const batch=result.rows.filter(r=>r.method==='POST'&&r.protocol==='GraphQL')
   assert.equal(batch.length,1)
   assert.ok(batch[0].known&&batch[0].business&&batch[0].status===200)
   assert.equal(batch[0].reference,null)
   assert.ok(result.rows.some(r=>r.resource==='SSE'))
   const out=project(result.rows,true)
   assert.equal(verify(out),result.rows.length)
   const run=spawnSync(process.execPath,['src/cli.js','gate',...files,'--json'],{encoding:'utf8'})
   assert.equal(run.status,1)
   assert.equal(JSON.parse(run.stdout).business,1)
   assert.doesNotMatch(JSON.stringify(out)+markdown(result.rows,result,true)+run.stdout,/PRIVATE_MARKER|127\.0\.0\.1|account|health/)
   console.log('PASS Express, GraphQL batch, cross-origin preflight, SSE MIME, CLI gate and masked outputs')
 }finally{
   await browser?.close()
   for(const s of servers)s.close()
   for(const path of files)try{unlinkSync(path)}catch(e){if(e.code!=='ENOENT')throw e}
   rmdirSync(dir)
 }
})()
