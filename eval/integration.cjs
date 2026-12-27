// Fixed dependency versions in eval/package-lock.json. Only bind to loopback.
const server=require('json-server'),{buildSchema,graphql}=require('graphql')
const {chromium}=require('playwright-core')
const {mkdtempSync,readFileSync,writeFileSync}=require('node:fs')
const {tmpdir}=require('node:os'),{join}=require('node:path'),assert=require('node:assert/strict')
async function serve(bad){
  const app=server.create()
  const schema=buildSchema('type Query { account: String, cart: String }')
  app.use(server.bodyParser)
  app.get('/',(_,res)=>res.type('html').send('<title>TraceLoom local integration</title>'))
  app.post('/graphql',async(req,res)=>{
    const rootValue={account:()=>{if(bad)throw Error('PRIVATE_MARKER');return 'PRIVATE_MARKER'},cart:'empty'}
    res.json(await graphql({schema,rootValue,source:req.body.query,operationName:req.body.operationName}))
  })
  app.use(server.router({posts:[{id:1,title:'PRIVATE_MARKER'},...bad?[]:[{id:2,title:'ok'}]]}))
  return new Promise(resolve=>{const http=app.listen(0,'127.0.0.1',()=>resolve(http))})
}
;(async()=>{
 const {analyze,project,markdown,verify}=await import('../src/core.js')
 const dir=mkdtempSync(join(tmpdir(),'loom-integration-'))
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',headless:true})
 const servers=[]
 try{
  const logs=[],origins=[]
  for(const bad of [false,true]){
    const http=await serve(bad);servers.push(http)
    const origin='http://127.0.0.1:'+http.address().port
    origins.push(origin)
    const path=join(dir,bad?'after.har':'before.har')
    const ctx=await browser.newContext({recordHar:{path,content:'embed'}})
    const page=await ctx.newPage()
    await page.goto(origin)
    await page.evaluate(async bad=>{
      for(const id of bad?[2,1]:[1,2])await(await fetch('/posts/'+id)).text()
      for(const id of bad?[2,1]:[1,2])await(await fetch('/posts?_page='+id+'&_limit=1')).text()
      for(const operationName of bad?['Cart','Account']:['Account','Cart']){
        await(await fetch('/graphql',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({operationName,query:'query '+operationName+' { '+operationName.toLowerCase()+' }'})})).text()
      }
    },bad)
    await ctx.close()
    logs.push(JSON.parse(readFileSync(path,'utf8')))
  }
  const settings={...require('../examples/project.json'),services:[origins]}
  const {rows}=analyze(logs[1],logs[0],settings)
  const data=rows.filter(r=>r.protocol!=='HTTP')
  assert.equal(data.length,6)
  const truth=e=>{
    const u=new URL(e.request.url)
    return u.pathname+u.search+(e.request.postData?.text||'')
  }
  for(const r of data)assert.equal(truth(logs[1].log.entries[r.index]),truth(logs[0].log.entries[r.reference.index]))
  assert.equal(data.filter(r=>r.status===404&&r.reference.status===200).length,1)
  assert.equal(data.filter(r=>r.business&&r.status===200&&!r.reference.business).length,1)
  const output=project(rows)
  assert.equal(verify(output),rows.length)
  assert.doesNotMatch(JSON.stringify(output)+markdown(rows),/127\.0\.0\.1|PRIVATE_MARKER|Account|Cart|\/posts/)
  const result={browser:browser.version(),jsonServer:require('json-server/package.json').version,graphql:require('graphql').version,
    requestsChecked:data.length,correctMatches:6,httpRegressions:1,graphqlErrorsWithHttp200:1,markerResiduals:0}
  console.log(result)
  writeFileSync('eval/integration-result.json',JSON.stringify(result,null,2))
 }finally{await browser.close();for(const s of servers)s.close()}
})()
