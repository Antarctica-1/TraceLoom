import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,project,markdown} from '../src/core.js'
function doc(list){
  return {log:{entries:list.map((fields,i)=>({
    startedDateTime:new Date(1700000000000+100*i).toISOString(),time:120,
    request:{method:'GET',url:'https://fixture.invalid/poll?page=1'},response:{status:200},...fields
  }))}}
}
const source=name=>({_initiator:{url:'https://fixture.invalid/'+name+'.js?key=SECRET'}})
const action=_traceloomOperation=>({_traceloomOperation})
const stack=fn=>({_initiator:{stack:{callFrames:[{url:'https://fixture.invalid/io.js',functionName:'fetchAll'}],
 parent:{callFrames:[{url:'https://fixture.invalid/app.js',functionName:fn}]}}}})
const idx=(a,b)=>analyze(doc(a),doc(b)).rows.map(r=>r.reference?.index)
for(const [name,f] of [['source',source],['async stack',stack],['operation',action]]){
 test('reordered twins resolved by '+name,()=>{
   const a=f('SECRET_A'),b=f('SECRET_B')
   const {rows}=analyze(doc([a,b]),doc([b,a]))
   assert.deepEqual(rows.map(r=>r.reference.index),[1,0])
   assert.doesNotMatch(JSON.stringify(rows)+JSON.stringify(project(rows))+markdown(rows),/SECRET|fixture.invalid|fetchAll/)
 })
}
test('recording-local parent IDs cannot match across captures',()=>{
 function graph(ids,order){
   return doc([...ids.map((id,i)=>({_requestId:id,request:{method:'GET',url:'https://demo.invalid/task?job='+i}})),
    ...order.map(i=>({_initiator:{requestId:ids[i]}}))])
 }
 const {rows}=analyze(graph(['a','b'],[0,1]),graph(['b','a'],[1,0]))
 assert.deepEqual(rows.slice(2).map(r=>r.reference.index),[3,2])
})
test('identical stack siblings stay unresolved',()=>{
 const s=stack('same')
 assert.deepEqual(idx([s,s],[s,s]),[undefined,undefined])
})
test('missing evidence does not create a unique match by elimination',()=>{
 assert.deepEqual(idx([source('a'),{}],[source('b'),source('a')]),[undefined,undefined])
})
test('conflicting operation and stack signals force review',()=>{
 const x={...action('first'),...stack('a')},y={...action('second'),...stack('b')}
 assert.deepEqual(idx([x,y],[{...x,...stack('b')},{...y,...stack('a')}]),[undefined,undefined])
})
test('extra repeated operation never consumes a later unique pair',()=>{
 const a=action('a'),b=action('b')
 assert.deepEqual(idx([a,a,b],[b,a]),[undefined,undefined,0])
})
test('context cannot override mismatching request identity',()=>{
 const a=action('first')
 assert.deepEqual(idx([a],[{...a,request:{method:'GET',url:'https://fixture.invalid/poll?item=3'}}]),[undefined])
})

test('unkeyed replacement polls remain review-only even with distinct callers',()=>{
 const a=stack('one'),b=stack('two')
 const before=doc([a,b]),after=doc([b,a])
 for(const d of [before,after])for(const e of d.log.entries)e.request.url='https://fixture.invalid/poll'
 const {rows}=analyze(after,before)
 assert.deepEqual(rows.map(r=>r.reference),[null,null])
 assert.deepEqual(rows.map(r=>r.candidate.index),[1,0])
})
