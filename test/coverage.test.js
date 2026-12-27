import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,markdown,project} from '../src/core.js'
function log(list){
  return {log:{entries:list.map((value,i)=>({
    request:typeof value==='string'?{method:'GET',url:'https://demo.invalid/'+value}:
      {method:'POST',url:'https://demo.invalid/submit',postData:value},
    startedDateTime:new Date(1720000000000+100*i).toISOString(),time:50+i*10,response:{status:200}
  }))}}
}
const pair=(a,b)=>analyze(log(a),log(b)).rows.map(r=>r.reference?.index)
const json=value=>({mimeType:'application/json',text:JSON.stringify(value)})
test('use unseen query fields without relying on key order',()=>{
 assert.deepEqual(pair(['?tag=b&x=1','?tag=a&x=1'],['?x=1&tag=a','?x=1&tag=b']),[1,0])
})
test('repeated keys keep order and changed values cannot match on sole route',()=>{
 assert.deepEqual(pair(['?tag=a&tag=b'],['?tag=b&tag=a']),[undefined])
 assert.deepEqual(pair(['item/1'],['item/2']),[undefined])
})
test('canonical JSON maps preserve array ordering and element types',()=>{
 const a=json({x:{k:1,v:2},arr:[1,2]}),b=json({arr:[1,2],x:{v:2,k:1}})
 assert.deepEqual(pair([a],[b]),[0])
 assert.deepEqual(pair([json([1,2])],[json([2,1])]),[undefined])
 assert.deepEqual(pair([json([1])],[json(['1'])]),[undefined])
})
test('malformed or imprecise JSON is never a trustworthy key',()=>{
 for(const text of ['{','{"id":9007199254740997}']){
   const body={mimeType:'application/json',text}
   assert.deepEqual(pair([body],[body]),[undefined])
 }
})
test('form comparison and absence of markers in exports',()=>{
 const f=text=>({mimeType:'application/x-www-form-urlencoded',text})
 const {rows}=analyze(log([f('key=secretXYZ&b=1')]),log([f('b=1&key=secretXYZ')]))
 assert.equal(rows[0].reference.index,0)
 assert.doesNotMatch(markdown(rows)+JSON.stringify(project(rows)),/secretXYZ/)
})
test('polling gets group metrics without pseudo-pairing',()=>{
 const {groups,rows}=analyze(log(['ping','ping','ping']),log(['ping','ping']))
 assert.equal(groups.length,1)
 assert.equal(groups[0].after.p50,60)
 assert.equal(groups[0].before.count,2)
 assert.ok(rows.every(r=>!r.reference))
})
test('volatile tokens cannot disambiguate identical requests',()=>{
 assert.deepEqual(pair(['?token=a','?token=b'],['?token=a','?token=b']),[undefined,undefined])
})
test('explicit project query keys override defaults',()=>{
 const doc=log(['?tag=1','?tag=2'])
 assert.ok(analyze(doc,doc,{queryKeys:['page']}).rows.every(r=>!r.reference))
})
