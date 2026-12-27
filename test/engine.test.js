import test from 'node:test'
import assert from 'node:assert/strict'
import {demo} from '../src/demo.js'
import {analyze,parse,stats,verify,project,markdown,findings} from '../src/core.js'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const run=()=>analyze(demo(),demo(true))
test('paired incident and stage attribution',()=>{
 const {rows,missing}=run()
 assert.equal(missing.length,0)
 assert.deepEqual(stats(rows),{count:13,errors:4,slow:3,p95:1120,removed:[13,13,13,13]})
 assert.match(findings(rows),/401 共 3 次/)
 assert.equal(rows[6].driver,'等待响应 +1030 ms')
 assert.deepEqual(rows.at(-1).labels,['失败','新增','重复'])
})
test('query and dynamic id normalization, missing and repeat alignment',()=>{
 const doc=demo(), b=demo(true)
 doc.log.entries[4].request.url='https://api.example.invalid/v2/profile/50?private=999'
 doc.log.entries.splice(9,1)
 const {rows,missing}=analyze(doc,b)
 assert.equal(rows[4].candidate.ms,120)
 assert.equal(rows[4].reference,null)
 assert.equal(missing.length,1)
 assert.equal(rows[8].candidate.ms,240)
 assert.equal(rows[8].reference,null)
})
test('untrusted text never copied into HAR or markdown',()=>{
 const d=demo(),x=d.log.entries[0],secret='MARKER_PRIVATE'
 d.log.pages=[{title:secret}]
 x.request.method=secret
 x.request.url='https://'+secret+'@private.example.invalid/'+secret+'?q='+secret+'#'+secret
 x.request.postData={text:secret,params:[{name:secret,value:secret}]}
 x.request.headers.push({name:secret,value:secret})
 x.request.cookies.push({name:'sid',value:secret})
 x.response.redirectURL=secret
 x.response.cookies=[{value:secret}]
 x.response.content={text:btoa(secret),encoding:'base64',mimeType:secret}
 x.response.statusText=secret
 x._meta={secret}
 const snapshot=JSON.stringify(d)
 const {rows}=analyze(d,demo(true))
 assert.equal(JSON.stringify(d),snapshot)
 for(const output of [JSON.stringify(project(rows)),markdown(rows)]) {
   for(const needle of [secret,secret.toLowerCase(),btoa(secret),'private-demo','example.invalid','2026-'])
     assert.ok(!output.includes(needle))
 }
 assert.equal(rows[0].method,'OTHER')
})
test('rebase and verify selected request subset',()=>{
 const d=project(run().rows.slice(4,7))
 assert.equal(verify(parse(JSON.stringify(d))),3)
 assert.equal(d.log.entries[0].startedDateTime,'2000-01-01T00:00:00.000Z')
 assert.equal(d.log.entries[2].response.status,503)
})
for(const [name,change] of Object.entries({
  extension:d=>d.log.entries[0]._note='private',
  headers:d=>d.log.entries[0].request.headers.push({value:'private'}),
  pages:d=>d.log.pages=[],
  url:d=>d.log.entries[0].request.url+='?secret',
  timings:d=>d.log.entries[1].time=5,
  body:d=>d.log.entries[0].response.content.text='private',
  date:d=>d.log.entries[0].startedDateTime='2024-01-01'
}))test('reject export modification '+name,()=>{
 const doc=project(run().rows);change(doc);assert.throws(()=>verify(doc))
})
test('invalid input and limits',()=>{
 assert.throws(()=>parse('{'))
 for(const entries of [[],[null],Array(20001).fill(null)])assert.throws(()=>analyze({log:{entries}}))
 const d=demo();d.log.entries[0].response.status='200';assert.throws(()=>analyze(d))
 assert.throws(()=>project([]))
})
test('no baseline does not imply new requests',()=>{
 const {rows}=analyze(demo())
 assert.equal(stats(rows).slow,0)
 assert.ok(rows.every(r=>!r.labels.includes('新增')))
})
test('CLI exits, verify and no overwrite',()=>{
 const dir=mkdtempSync(join(tmpdir(),'TraceLoom-'))
 const cli=(...args)=>spawnSync(process.execPath,['src/cli.js',...args]).status
 const path=join(dir,'clean.har'),file='examples/incident.har'
 assert.equal(cli('clean',file,path),0)
 assert.equal(cli('verify',path),0)
 assert.equal(cli('verify',file),2)
 assert.equal(cli('gate',file,join(dir,'result.md'),'examples/baseline.har'),1)
 assert.equal(cli('report',file,path),2)
 assert.equal(verify(parse(readFileSync(path,'utf8'))),13)
})
