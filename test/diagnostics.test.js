import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,markdown,transitions,confirmPair} from '../src/core.js'
import {demo,gqlDemo} from '../src/demo.js'
import {readFeedback,feedbackRecord} from '../src/feedback.js'
import {collect,summarize} from '../tools/feedback.js'
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const outcome=row=>row.labels.filter(k=>transitions.includes(k))
test('paired outcomes separate new, persistent and recovered errors from unpaired entries',()=>{
  const before=demo(true),now=demo()
  before.log.entries[0].response.status=502
  before.log.entries[1].response.status=404
  now.log.entries[1].response.status=503
  const data=analyze(now,before)
  const {rows}=data
  assert.deepEqual(outcome(rows[0]),['已恢复'])
  assert.deepEqual(outcome(rows[1]),['持续失败'])
  assert.deepEqual(outcome(rows[6]),['转为失败'])
  assert.ok(rows.filter(r=>!r.reference).every(r=>!outcome(r).length))
  assert.match(markdown([rows[0]],data),/转为失败 0 · 持续失败 0 · 已恢复 1/)
  const candidate=rows.find(r=>r.candidate)
  confirmPair(candidate)
  assert.deepEqual(outcome(candidate),['转为失败'])
})
test('HTTP 200 and missing GraphQL bodies do not establish a recovery',()=>{
  const baseline=gqlDemo(true),fault=gqlDemo(),incomplete=gqlDemo(true)
  delete incomplete.log.entries[5].response.content.text
  const check=(a,b)=>outcome(analyze(a,b).rows[5])
  assert.deepEqual(check(fault,baseline),['转为失败'])
  assert.deepEqual(check(baseline,fault),['已恢复'])
  assert.deepEqual(check(incomplete,fault),['结果未明'])
  assert.deepEqual(check(fault,incomplete),['结果未明'])
})
test('feedback accepts only the fixed schema and separates real-task self reports',()=>{
  const form=feedbackRecord({task:'share',result:'blocked',use:'own-task',obstacle:'privacy',path:'PRIVATE'})
  assert.ok(!JSON.stringify(form).includes('PRIVATE'))
  for(const bad of [{path:'PRIVATE'},{build:'other'},{task:'__proto__'},{result:[]},{use:'private'}])
    assert.throws(()=>readFeedback({...form,...bad}))
  const summary=summarize([form,{...form,use:'demo',result:'done'}])
  assert.equal(summary['own-task'].tasks.share.blocked,1)
  assert.equal(summary.demo.result.done,1)
  const dir=mkdtempSync(join(tmpdir(),'loom-forms-'))
  const records=[JSON.stringify(form),'PRIVATE','x'.repeat(2200)]
  const paths=records.map((_,i)=>join(dir,i+'.json'))
  try{
    paths.forEach((p,i)=>writeFileSync(p,records[i]))
    const result=collect(dir)
    assert.equal(result.accepted,1)
    assert.equal(result.rejected,2)
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE|loom-forms/)
  }finally{
    paths.forEach(p=>unlinkSync(p));rmdirSync(dir)
  }
})
