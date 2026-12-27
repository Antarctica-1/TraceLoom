import {writeFileSync} from 'node:fs'
import * as old from './baseline.js'
import * as current from '../src/core.js'
import assert from 'node:assert/strict'
// Fixed-seed paired experiments. Ground truth IDs never enter the input records.
const seed=20261227
let rand=seed
function shuffle(values){
  const a=[...values]
  for(let i=a.length-1;i>0;i--){
    rand=(Math.imul(1664525,rand)+1013904223)>>>0
    const j=rand%(i+1)
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
const scenarios=['ordered','rest-id','pagination','graphql','alias-host','openapi','insert-delete','unobservable']
const size=12,repeats=40
const host='https://private-marker.invalid',second='https://second.invalid'
const config={services:[[host,second]],paths:{'/user/{slug}':{}}}
function make(kind,ids,after){
  return {log:{entries:ids.map((id,i)=>{
    const gql=kind==='graphql'
    const url=(kind==='alias-host'&&after?second:host)+({
      pagination:'/feed?page='+id,graphql:'/graphql',unobservable:'/same',
      openapi:'/user/'+(after?'new':'old')+id
    }[kind]||'/items/'+id)
    const body=gql?{operationName:'PrivateMarker',variables:{id}}:undefined
    return {startedDateTime:new Date(1760000000000+i*100).toISOString(),
      time:after&&id%4===0?600:100,
      request:{method:gql?'POST':'GET',url,headers:[{name:'X-Test',value:'PrivateMarker'}],
        postData:gql?{text:JSON.stringify(body)}:undefined},
      response:{status:after&&id%5===0&&!gql?503:200,content:{text:JSON.stringify(
        after&&id%5===0&&gql?{errors:[{message:'PrivateMarker'}]}:{data:'PrivateMarker'})}}}
  })}}
}
const results=[]
for(const scenario of scenarios){
 const cases=[]
 for(let n=0;n<repeats;n++){
   const ids=Array.from({length:size},(_,i)=>i+1)
   const after=scenario==='ordered'?ids:shuffle(scenario==='insert-delete'?[...ids.slice(1),13]:ids)
   cases.push({ids,after,base:make(scenario,ids,false),doc:make(scenario,after,true)})
 }
 for(const [name,api] of [['v0.2',old],['v0.5',current]]){
   let pairs=0,correct=0,possible=0,weak=0,leaks=0,tp=0,fp=0,fn=0
   for(const {base,doc,ids,after} of cases){
     const {rows}=api.analyze(doc,base,config)
     const original=api.analyze(base).rows
     const seen=new Map()
     for(const r of rows){
       const id=after[r.index],exists=ids.includes(id)
       if(exists)possible++
       if(r.match==='待复核'||r.match==='路由推断')weak++
       const candidate=r.reference||r.candidate
       if(candidate){
         pairs++
         // v0.2 exposes no source index. Reconstruct its ordered group cursor.
         let index=candidate.index
         if(name==='v0.2'){
           const n=seen.get(r.route)||0
           index=original.filter(x=>x.route===r.route)[n]?.index
           seen.set(r.route,n+1)
         }
         if(ids[index]===id)correct++
       }
       const truth=id%5===0
       if(api.failed(r)){if(truth)tp++;else fp++}else if(truth)fn++
     }
     const output=api.project(rows)
     assert.equal(api.verify(output),size)
     for(const content of [JSON.stringify(output),api.markdown(rows)])
       if(/private-?marker|second\.invalid/i.test(content))leaks++
   }
   results.push({scenario,name,pairs,correct,possible,weak,leaks,tp,fp,fn})
 }
}
const sum=(rows,key)=>rows.reduce((v,r)=>v+r[key],0)
const aggregates=['v0.2','v0.5'].map(name=>{
 const rows=results.filter(r=>r.name===name)
 const n=k=>sum(rows,k)
 return {name,correct:n('correct'),pairs:n('pairs'),possible:n('possible'),precision:n('correct')/n('pairs'),
   recall:n('correct')/n('possible'),review:n('weak'),failureTP:n('tp'),failureFP:n('fp'),failureFN:n('fn'),
   markerFiles:n('leaks'),exportFiles:scenarios.length*repeats*2}
})
const report={seed,size,repeats,scenarios,aggregates,results}
console.table(aggregates)
writeFileSync('eval/results.json',JSON.stringify(report,null,2))
const pct=n=>(100*n).toFixed(1)+'%'
writeFileSync('eval/results.md',['# 受控候选配对评测','',
  '固定种子 '+seed+'，每类 '+repeats+' 对，每份 '+size+' 条。含不可区分的负对照。','',
  '| 场景 | 版本 | 正确 / 已配对 | 应配对 | 精确率 | 召回率 | 推断或待复核 | 漏检故障 | 残留标记文件 |',
  '|---|---|---|---|---|---|---|---|---|',
  ...results.map(r=>'| '+[r.scenario,r.name,r.correct+' / '+r.pairs,r.possible,r.pairs?pct(r.correct/r.pairs):'—',pct(r.correct/r.possible),r.weak,r.fn,r.leaks].join(' | ')+' |'),
  ...aggregates.map(r=>'| 合计 | '+[r.name,r.correct+' / '+r.pairs,r.possible,pct(r.precision),pct(r.recall),r.review,r.failureFN,r.markerFiles].join(' | ')+' |'),
  '','精确率分母为给出的配对数，召回率分母为实际有对应项的数量。推断和待复核均计入候选结果。待复核候选在应用中默认不生成基线差异。旧版没有风险提示。测试覆盖指定假设，无生产总体代表性。'].join('\n'))
const best=aggregates[1]
assert.equal(best.markerFiles+best.failureFP+best.failureFN,0)
assert.ok(best.recall>0.80&&best.precision>0.80)
assert.ok(best.recall>aggregates[0].recall)
