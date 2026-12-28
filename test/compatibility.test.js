import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {analyze,project,verify,markdown} from '../src/core.js'
import {demo} from '../src/demo.js'
const cli=(...args)=>spawnSync(process.execPath,['src/cli.js',...args],{encoding:'utf8'})
test('baseline-first HAR CLI never overwrites an input and distinguishes failures',()=>{
  const files=['examples/baseline.har','examples/incident.har']
  const report=cli('report',...files)
  assert.equal(report.status,0)
  assert.match(report.stdout,/90 → 1120/)
  assert.doesNotMatch(report.stdout,/private-demo|example\.invalid|orders/)
  assert.equal(cli('gate',...files).status,1)
  assert.equal(cli('gate',files[0],files[0]).status,0)
  assert.equal(cli('gate',files[0],'missing.har').status,2)
})
const shapes=[
 ['unavailable phases',{timings:{blocked:-1,dns:-1,connect:-1,send:0,wait:10,receive:0}},'other'],
 ['absent timings',{timings:undefined},'other'],
 ['cancelled',{time:-1,response:{status:0}},'other'],
 ['fetch with missing stack',{_resourceType:'fetch',_initiator:{stack:{}}},'API'],
 ['XHR case',{_resourceType:'XHR'},'API'],
 ['stylesheet by MIME',{response:{status:200,content:{mimeType:'text/css; charset=utf-8'}}},'static'],
 ['JSON by MIME',{response:{status:200,content:{mimeType:'application/problem+json'}}},'API'],
 ['preflight',{_resourceType:'preflight'},'other']
]
for(const [name,extra,kind] of shapes)test('HAR variant '+name,()=>{
  const doc=demo()
  const e=Object.assign(doc.log.entries[0],extra)
  if(name==='preflight')e.request.method='OPTIONS'
  const data=analyze(doc)
  const r=data.rows[0]
  assert.equal(r.resource,kind)
  if(name==='cancelled')assert.ok(r.labels.includes('失败'))
  if(name==='unavailable phases')assert.deepEqual(r.parts.slice(0,3),[null,null,null])
  assert.equal(verify(project(data.rows,true)),13)
  assert.doesNotMatch(markdown(data.rows,data,true),/example\.invalid|private-demo/)
})
