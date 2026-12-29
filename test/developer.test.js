import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {analyze,project,verify,markdown} from '../src/core.js'
import {demo} from '../src/demo.js'
const gate=(...args)=>spawnSync(process.execPath,['src/cli.js','gate','examples/baseline.har','examples/incident.har','--json',...args],{encoding:'utf8'})
test('gate compares inclusive budgets and emits only machine-readable aggregates',()=>{
  const pass=gate('--max-slow','3','--max-errors','4','--max-p95-ms','1120','--max-missing','0')
  assert.equal(pass.status,0)
  assert.equal(JSON.parse(pass.stdout).passed,true)
  const fail=gate('--max-p95-ms','1119')
  assert.equal(fail.status,1)
  assert.deepEqual(JSON.parse(fail.stdout).exceeded,['errors','slow','p95'])
  assert.doesNotMatch(fail.stdout,/private-demo|invalid|orders|https:/)
  for(const args of [['--max-errors','-1'],['--max-errors','NaN'],['--max-slow','2','--max-slow','0'],['--max-p95-ms']]){
    assert.equal(gate(...args).status,2)
  }
})
test('CI summaries show exact limits and fail on missing calls even with no errors',()=>{
  const result=spawnSync(process.execPath,['src/cli.js','gate','examples/incident.har','examples/baseline.har','--summary','--max-missing','0'],{encoding:'utf8'})
  assert.equal(result.status,1)
  assert.match(result.stdout,/missing \| 1 \| 0 \| FAIL/)
  assert.doesNotMatch(result.stdout,/private-demo|invalid|orders|https:/)
})
test('shared URLs keep independent status, MIME, headers, POST and GraphQL responses',()=>{
  const e=demo().log.entries[0]
  const make=(type,status=200)=>({...e,response:{status,content:{mimeType:type}}})
  const a=make('text/event-stream; charset=utf-8'),b=make('image/png',404)
  const c={...b,request:{...e.request,method:'POST',postData:{text:'{"secret":12}'},headers:[]}}
  const gql=text=>({...a,request:{method:'GET',url:'https://demo.invalid/graphql?operationName=Viewer'},response:{status:200,content:{text}}})
  const {rows}=analyze({log:{entries:[a,b,c,gql('{"data":{}}'),gql('{"errors":[{}]}')]}})
  assert.equal(rows[0].resource,'SSE')
  assert.equal(rows[1].resource,'static')
  assert.equal(rows[1].status,404)
  assert.notEqual(rows[1].identity,rows[2].identity)
  assert.equal(rows[2].removed[0],0)
  assert.deepEqual(rows.slice(-2).map(r=>r.business),[false,true])
})
test('a GraphQL preflight cannot mask the following GET response',()=>{
  const make=method=>({...demo().log.entries[0],request:{method,url:'https://demo.invalid/graphql?operationName=Viewer'},
    response:{status:200,content:{text:'{"errors":[{}]}'}}})
  const {rows}=analyze({log:{entries:[make('OPTIONS'),make('GET')]}})
  assert.equal(rows[0].protocol,'HTTP')
  assert.equal(rows[0].business,false)
  assert.equal(rows[1].business,true)
})
test('mixed GraphQL batch counts a failed HTTP exchange once, never pairs blindly',()=>{
  const request={method:'POST',url:'https://demo.invalid/graphql',postData:{text:'[{"query":"PRIVATE"},{"query":"PRIVATE"}]'}}
  const doc=text=>({log:{entries:[{...demo().log.entries[0],request,response:{status:200,
    content:{encoding:'base64',text:Buffer.from(text).toString('base64')}}}]}})
  const d=doc('[{"data":{}},{"errors":[{"message":"PRIVATE"}]}]')
  const {rows}=analyze(d,d)
  assert.ok(rows[0].business&&rows[0].known)
  assert.equal(rows[0].reference,null)
  assert.equal(analyze(doc('[{"data":{}}]')).rows[0].known,false)
  assert.equal(analyze(doc('[]')).rows[0].known,false)
  assert.equal(verify(project(rows)),1)
  assert.doesNotMatch(markdown(rows)+JSON.stringify(project(rows)),/PRIVATE|demo\.invalid/)
})
