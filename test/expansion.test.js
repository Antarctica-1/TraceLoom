import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,project,markdown} from '../src/core.js'

function trace(labels){
  return {log:{entries:labels.map((s,i)=>({
    request:{url:'https://demo.invalid/check',method:'GET'},response:{status:200},time:i+5,
    startedDateTime:new Date(1700000000000+i).toISOString(),
    _traceloomOperation:s?'PRIVATE_'+s:'',
    _initiator:{url:'https://demo.invalid/a.js',stack:{callFrames:[
      {url:'https://demo.invalid/a.js',functionName:'PRIVATE_load'}
    ]}}
  }))}}
}
const pairs=(after,before,opts={allowExpansion:true})=>analyze(trace(after),trace(before),opts).rows.map(r=>r.reference?.index??null)
test('one observed addition and reordering, including a live review-only fallback',()=>{
  const after=['b','c','a'],before=['a','b']
  assert.deepEqual(pairs(after,before),[1,null,0])
  assert.deepEqual(pairs(after,before,{}),[null,null,null])
  const {rows}=analyze(trace(after),trace(before),{allowExpansion:true})
  assert.equal(rows[0].match,'增量推断')
  assert.doesNotMatch(JSON.stringify(project(rows))+markdown(rows)+JSON.stringify(rows),/PRIVATE_|demo\.invalid/)
})
test('replacement, disappearing evidence, two additions and replayed steps are not growth',()=>{
  for(const list of [['c','b'],['b','a',''],['d','a','c','b'],['a','b','b'],['a','a','c']])
    assert.ok(pairs(list,['a','b']).every(i=>i===null))
  assert.deepEqual(pairs(['c','a'],['a']),[null,null])
})
test('one repeated key cannot consume a unique pair, counts must be preserved',()=>{
  assert.deepEqual(pairs(['a','b','a','c'],['a','a','b']),[null,2,null,null])
  assert.deepEqual(pairs(['a','b','b','c'],['a','a','b']),[null,null,null,null])
})
test('never promote mutations or a group missing function evidence',()=>{
  for(const change of [e=>{e.request.method='POST'},e=>{delete e._initiator.stack}]){
    const a=trace(['b','a','c']),b=trace(['a','b'])
    for(const doc of [a,b])doc.log.entries.forEach(change)
    assert.ok(analyze(a,b,{allowExpansion:true}).rows.every(r=>!r.reference))
  }
})
test('strict mode rejects a hidden replacement even when all observed fields coincide',()=>{
  // Original b removed, another b created and c added: observationally identical.
  assert.deepEqual(pairs(['b','c','a'],['a','b'],{allowExpansion:false}),[null,null,null])
})
