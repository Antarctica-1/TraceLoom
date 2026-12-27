import test from 'node:test'
import assert from 'node:assert/strict'
import {demo,gqlDemo} from '../src/demo.js'
import {analyze,project,verify,markdown,findings} from '../src/core.js'
import {configure} from '../src/adapters.js'
import {operationRecorder} from '../tools/operations.js'

test('synthetic secret canaries stay out of both share formats and rows',()=>{
  const doc=demo(), e=doc.log.entries[0]
  const tags=['eyJhbGciOiJub25lIn0.fake.signature','sk-synthetic-only','student@example.invalid','cookie-CANARY','canary.internal','PRIVATE_BODY']
  e.request.url='https://user:pwd@canary.internal/PRIVATE_BODY?key='+tags[0]
  e.request.headers=[{name:'Authorization',value:tags[1]}]
  e.request.cookies=[{name:'session',value:tags[3]}]
  e.response.content={text:tags[2],size:43817,mimeType:'application/json'}
  e.timings={dns:12,connect:18,wait:60,send:10,receive:10}
  const data=analyze(doc,demo(true))
  for(const detailed of [false,true]){
    const out=project(data.rows,detailed)
    assert.equal(verify(out),13)
    const share=JSON.stringify(data)+JSON.stringify(out)+markdown(data.rows,data,detailed)
    for(const tag of tags)assert.ok(!share.includes(tag),tag)
    if(detailed){
      const item=out.log.entries[0]
      assert.equal(item.timings.dns,10)
      assert.equal(item._traceLoom.size,'1–99 KiB')
      item._traceLoom.size=tags[0]
      assert.throws(()=>verify(out))
    }
  }
})
test('OpenAPI servers, Swagger base path and diagnostics',()=>{
  const paths={'/orders/{id}':{}}
  for(const config of [{servers:[{url:'https://api.example.invalid/{prefix}',variables:{prefix:{default:'v2'}}}]},{basePath:'/v2'}]){
    const inspect=configure({...config,paths})
    assert.equal(inspect(new URL('https://api.example.invalid/v2/orders/123'),{},{}).protocol,'OpenAPI')
    assert.equal(inspect(new URL('https://api.example.invalid/v20/orders/123'),{},{}).protocol,'HTTP')
  }
  assert.throws(()=>configure({servers:[{url:'bad'}]}),/servers\[0\]/)
  assert.throws(()=>configure({services:[['x']]}),/services\[0\]\[0\]/)
})
test('full reports include multiple incidents, missing calls and groups, subsets omit global context',()=>{
  const data=analyze(demo(),demo(true))
  const report=markdown(data.rows,data)
  assert.match(report,/P50/)
  assert.match(findings(data.rows),/401.*503.*1030.*620.*460/)
  assert.doesNotMatch(markdown(data.rows.slice(0,1),data),/P50|401|503/)
  const gql=analyze(gqlDemo(),gqlDemo(true))
  assert.equal(gql.rows[5].business,true)
  assert.equal(gql.rows[5].resource,'API')
  assert.equal(gql.rows[1].resource,'static')
  assert.match(markdown(gql.rows,gql),/仅在基线中出现的请求（1）/)
})
test('legacy minor versions still require exact known structure',()=>{
  const out=project(analyze(demo()).rows)
  for(const v of ['0.2.0','0.5.0','0.5.2','0.5.3']){
    out.log.creator.version=v
    assert.equal(verify(out),13)
  }
  out.log.creator.version='0.5.2-secret'
  assert.throws(()=>verify(out))
})
test('operation recorder does not annotate outside awaited actions',async()=>{
  const doc=demo(), t=Date.parse(doc.log.entries[0].startedDateTime)
  let time=t+100
  const recorder=operationRecorder(()=>time)
  await recorder.step('PRIVATE_STEP',async()=>{time+=30})
  recorder.annotate(doc)
  assert.deepEqual(doc.log.entries.slice(0,3).map(e=>e._traceloomOperation),[undefined,'PRIVATE_STEP',undefined])
  assert.doesNotMatch(JSON.stringify(analyze(doc)),/PRIVATE_STEP/)
})
