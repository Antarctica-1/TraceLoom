import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,confirmPair,markdown,stats,project,failed} from '../src/core.js'
function log(list){
 return {log:{entries:list.map((path,i)=>({startedDateTime:new Date(1700000000000+i*100).toISOString(),time:100,
   request:{method:'GET',url:'https://example.invalid'+path},response:{status:200}}))}}
}
test('reserve exact matches before matching new items',()=>{
 const {rows,missing}=analyze(log(['/u/5','/u/2']),log(['/u/2','/u/3']))
 assert.equal(rows[1].reference.index,0)
 assert.equal(rows[0].reference,null)
 assert.equal(missing[0].index,1)
})
test('same route, different query ordering',()=>{
 const {rows}=analyze(log(['/a?page=2','/a?page=1']),log(['/a?page=1','/a?page=2']))
 assert.deepEqual(rows.map(r=>r.reference.index),[1,0])
})
test('ambiguous candidates cannot cause slow alerts until confirmed',()=>{
 const doc=log(['/a','/a'])
 doc.log.entries[0].time=950
 const {rows}=analyze(doc,log(['/a','/a']))
 assert.equal(stats(rows).slow,0)
 assert.doesNotMatch(markdown(rows),/100 → 950/)
 confirmPair(rows[0])
 assert.equal(stats(rows).slow,1)
 assert.match(markdown(rows),/人工确认/)
 assert.throws(()=>confirmPair(rows[0]))
})
test('GraphQL error with encoded body and operation aliases',()=>{
 const doc=log(['/graphql?operationName=SensitiveOp'])
 doc.log.entries[0].response.content={encoding:'base64',text:btoa('{"errors":[{"message":"Marker"}]}')}
 const {rows}=analyze(doc)
 assert.ok(rows[0].business&&failed(rows[0]))
 assert.doesNotMatch(JSON.stringify(project(rows))+markdown(rows),/SensitiveOp|Marker/)
})
test('GraphQL missing response is unknown',()=>{
 const {rows}=analyze(log(['/graphql']))
 assert.equal(rows[0].known,false)
 assert.equal(rows[0].business,false)
})
test('names and variables distinguish operations',()=>{
 function graph(ids){
   const doc=log(ids.map(()=>'/graphql'))
   ids.forEach((id,i)=>doc.log.entries[i].request.postData={text:JSON.stringify({operationName:'Item',variables:{id}})})
   return doc
 }
 const {rows}=analyze(graph([1,2]),graph([2,1]))
 assert.deepEqual(rows.map(r=>r.reference.index),[1,0])
})
test('OpenAPI template hints are explicitly identified',()=>{
 const {rows}=analyze(log(['/user/new2','/user/new1']),log(['/user/old1','/user/old2']),{paths:{'/user/{slug}':{}}})
 assert.deepEqual(rows.map(r=>r.reference.index),[1,0])
 assert.ok(rows.every(r=>r.match==='路由推断'))
})
test('invalid service aliases rejected',()=>{
 assert.throws(()=>analyze(log(['/a']),null,{services:[['https://site.invalid/path']]}))
 assert.throws(()=>analyze(log(['/a']),null,{services:[['https://a.invalid','https://a.invalid']]}))
})
test('explicit cross-host comparison only',()=>{
 const a=log(['/a']),b=log(['/a'])
 b.log.entries[0].request.url='https://other.invalid/a'
 assert.equal(analyze(a,b).rows[0].reference,null)
 const {rows}=analyze(a,b,{services:[['https://example.invalid','https://other.invalid']]})
 assert.equal(rows[0].reference.index,0)
})
