import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,markdown,project,verify} from '../src/core.js'

// An oracle object is never serialized. Several independent calls share
// the same component and step. No HAR field contains the logical ID.
const calls=['catalog','basket','order']
const steps=['read','update','confirm']
function fixture(events){
  return {log:{entries:events.map(({source,step,drop},i)=>({
    startedDateTime:new Date(1720000000000+i*5).toISOString(),
    request:{url:'https://demo.invalid/state',method:'GET'},
    response:{status:i===2?503:200},time:10+i*11,
    _traceloomOperation:drop?undefined:'private_'+step,
    _initiator:{stack:{callFrames:[{
      url:'https://demo.invalid/'+source+'.js',functionName:'private_load'
    }]}}
  }))}}
}
function measure(before,after,allowExpansion){
  const {rows}=analyze(fixture(after),fixture(before),{allowExpansion})
  const out={correct:0,wrong:0,review:0,unpaired:0}
  const seen=new Set()
  for(const r of rows){
    if(!r.reference){
      out[r.candidate?'review':'unpaired']++
      continue
    }
    assert.ok(!seen.has(r.reference.index))
    seen.add(r.reference.index)
    out[before[r.reference.index].truth===after[r.index].truth?'correct':'wrong']++
  }
  assert.equal(verify(project(rows)),rows.length)
  assert.doesNotMatch(markdown(rows)+JSON.stringify(project(rows)),/demo\.invalid|private_|catalog|basket/)
  return out
}

test('reordered poll histories with retries, losses, incomplete metadata and replacements',()=>{
  let seed=61759
  const draw=n=>{seed=seed*48271%2147483647;return seed%n}
  const shuffle=list=>{
    const a=list.slice()
    for(let i=a.length-1;i>0;i--){
      const j=draw(i+1)
      ;[a[i],a[j]]=[a[j],a[i]]
    }
    return a
  }
  const aggregate={}
  for(let iteration=0;iteration<40;iteration++){
    const all=shuffle(calls.flatMap(source=>steps.map(step=>({source,step,truth:Symbol()}))))
    const old=all.slice(0,6)
    const retry={...old[0],truth:Symbol()}
    const changed={...old[1],source:'other'}
    const scenarios={
      growth:[...old,all[6]],
      loss:old.slice(1),
      replace:[...old.slice(1),all[6]],
      retry:[...old,retry],
      missing:[{...old[0],drop:true},...old.slice(1),all[6]],
      conflict:[old[0],changed,...old.slice(2),all[6]],
      batch:[...old.slice(1),all[6],all[7]],
      hidden:[...old.slice(1),retry,all[6]]
    }
    for(const [name,list] of Object.entries(scenarios)){
      const before=shuffle(old),after=shuffle(list)
      for(const enabled of [false,true]){
        const result=measure(before,after,enabled)
        const key=name+(enabled?' opt-in':' strict')
        const sums=aggregate[key]??={correct:0,wrong:0,review:0,unpaired:0}
        for(const prop of Object.keys(sums))sums[prop]+=result[prop]
        if(enabled&&name==='growth')assert.equal(result.correct,6)
        else if(enabled&&name==='replace')assert.equal(result.correct,5)
        else if(enabled&&name==='hidden'){
          // Same observations as growth. Report the limit explicitly.
          assert.ok(result.wrong<=1)
        }else assert.equal(result.correct+result.wrong,0,key)
      }
    }
  }
  for(const s of Object.values(aggregate)){
    const auto=s.correct+s.wrong
    s.precision=auto?(s.correct/auto).toFixed(4):'N/A'
  }
  console.table(aggregate)
})
