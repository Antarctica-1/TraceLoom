import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,project,markdown} from '../src/core.js'

const doc=(pairs,url='https://fixture.invalid/items?q=a')=>({log:{entries:pairs.map(([op,fn],i)=>({
  request:{method:'GET',url},response:{status:200},time:10,
  startedDateTime:new Date(1700000000000+i).toISOString(),
  _traceloomOperation:op,_initiator:{url:'https://secret.invalid/src.js',
    stack:fn?{callFrames:[{url:'https://secret.invalid/src.js',functionName:fn}]}:undefined}
}))}})
const a=['SECRET_A','first'],b=['SECRET_B','second'],missing=[b[0]]
function match(after,before,url){
  const {rows}=analyze(doc(after,url),doc(before,url))
  assert.doesNotMatch(JSON.stringify(project(rows))+markdown(rows)+JSON.stringify(rows),/SECRET|secret.invalid|src\.js/)
  return rows.map(r=>r.reference?.index??null)
}
test('partial stacks preserve a unique anchored operation in either direction',()=>{
  assert.deepEqual(match([missing,a],[a,b]),[1,0])
  assert.deepEqual(match([a,b],[missing,a]),[1,0])
})
test('mask collision is not evidence',()=>{
  assert.deepEqual(match([missing,b],[b,b]),[null,null])
})
test('other missing stack cannot hide a conflict',()=>{
  assert.deepEqual(match([missing,[a[0],'changed']],[a,b]),[1,null])
})
test('missing operation, unkeyed polling and inserted retry stay conservative',()=>{
  assert.deepEqual(match([[null],a],[a,b]),[null,null])
  assert.deepEqual(match([missing,a],[a,b],'https://fixture.invalid/ping'),[null,null])
  assert.deepEqual(match([missing,missing,a],[a,b]),[null,null,0])
})
