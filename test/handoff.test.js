import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {analyze,markdown,project,verify} from '../src/core.js'
import {demo,gqlDemo} from '../src/demo.js'

test('ticket and full report use selection order and exclude unselected failures and paths',()=>{
  const data=analyze(demo(),demo(true))
  const selected=[data.rows[6],data.rows[10]]
  const ticket=markdown(selected,data,false,true)
  const full=markdown(selected,data,true)
  assert.match(ticket,/E001.*503.*90 → 1120/)
  assert.match(ticket,/E002.*620/)
  assert.match(full,/\| E001 \| 0 \|/)
  assert.match(full,/- E001 R007/)
  assert.doesNotMatch(full+ticket,/401|private-demo|example\.invalid|orders|P50|E007/)
  assert.doesNotMatch(ticket,/排查提示|请求明细|分段耗时/)
  assert.equal(verify(project(selected)),2)
})
test('ticket reflects missing baseline records only at full scope',()=>{
  const data=analyze(gqlDemo(),gqlDemo(true))
  assert.match(markdown(data.rows,data,false,true),/仅在基线中出现的请求（1）/)
  assert.doesNotMatch(markdown(data.rows.slice(0,1),data,false,true),/仅在基线|GraphQL/)
  assert.match(markdown(analyze(demo()).rows,null,false,true),/未加载基线/)
})
test('ticket caps issue groups, complete report retains every request',()=>{
  const input=demo()
  input.log.entries.forEach(e=>e.response.status=504)
  const data=analyze(input)
  const t=markdown(data.rows,data,false,true)
  assert.equal(t.match(/^- \*\*E/gm).length,5)
  assert.match(t,/其余异常组/)
  assert.equal(markdown(data.rows,data).match(/^\| E/gm).length,13)
})
test('CLI ticket output is masked, incompatible options are rejected',()=>{
  const run=(...args)=>spawnSync(process.execPath,['src/cli.js','report','examples/baseline.har','examples/incident.har','--ticket',...args],{encoding:'utf8'})
  assert.equal(run().status,0)
  assert.match(run().stdout,/交接清单/)
  assert.doesNotMatch(run().stdout,/refresh|orders|private-demo|example\.invalid/)
  assert.equal(run('--json').status,2)
})
