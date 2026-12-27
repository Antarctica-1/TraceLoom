// Mixed scenario fixed before measurement. No use of network timing or outcome as a pairing key.
import {analyze} from '../src/core.js'
import {writeFileSync} from 'node:fs'
import {analyze as previous} from './v03/core.js'
import {analyze as v04} from './v04/core.js'
function run(analyze,mode='none',seed=99173,rng=81073){
const draw=n=>{rng=rng*48271%2147483647;return rng%n}
let indistinguishable=0
function random(n){seed=seed*16807%2147483647;return seed%n}
const totals={automatic:0,automaticCorrect:0,cases:120,eligible:0,unmatched:0,classes:{},correct:0,pairs:0}
for(let round=0;round<totals.cases;round++){
 const records=Array.from({length:10+random(41)},(_,id)=>({id,type:random(5),page:random(7)}))
 const keep=records.filter(()=>random(10)>0)
 totals.eligible+=keep.length
 const changed=keep.concat([{id:100,type:0},{id:101,type:3}])
 for(let i=changed.length-1;i;i--){
   const j=random(i+1)
   ;[changed[i],changed[j]]=[changed[j],changed[i]]
 }
 // Independent draw, no truth index encoded in any observable value.
 const context=new Map()
 for(const record of new Set([...records,...changed])){
   const source=['catalog','basket','search'][draw(3)]
   const caller=['refresh','resume','filter','append'][draw(4)]
   const action=['browse','edit','confirm'][draw(3)]
   const init={url:'https://static.invalid/'+source+'.js'}
   if(mode!=='source')init.stack={callFrames:[{url:init.url,functionName:caller}]}
   const step=(mode==='combined'||mode==='sparse')?action:undefined
   context.set(record,mode==='none'?{}:{_initiator:init,_traceloomOperation:step})
 }
 function doc(list,env){
   return {log:{entries:list.map(({id,type,page},i)=>({
     ...(mode==='sparse'&&draw(5)===0?{}:context.get(list[i])),
     time:10+random(500),startedDateTime:new Date(1750000000000+10*i).toISOString(),
     request:{method:'GET',url:'https://'+env+'.invalid'+['/users/'+id,'/list?page='+page,
       '/notes/'+env+'-'+id,'/ping','/items?filter='+id][type]},
     response:{status:200}
   }))}}
 }
 const fingerprint=r=>r.type===3?'ping':r.type===1?'page'+r.page:'other'+r.id
 for(const r of keep){
   if(records.filter(x=>fingerprint(x)===fingerprint(r)).length>1||
     changed.filter(x=>fingerprint(x)===fingerprint(r)).length>1)indistinguishable++
 }
 const {rows}=analyze(doc(changed,'beta'),doc(records,'alpha'),{
   services:[['https://alpha.invalid','https://beta.invalid']],paths:{'/notes/{slug}':{}}
 })
 for(const row of rows){
   if(row.reference){
     totals.automatic++
     if(records[row.reference.index].id===changed[row.index].id)totals.automaticCorrect++
   }
   const candidate=row.reference||row.candidate
   if(!candidate){totals.unmatched++;continue}
   const group=totals.classes[row.match]??={pairs:0,correct:0}
   group.pairs++;totals.pairs++
   if(records[candidate.index].id===changed[row.index].id){group.correct++;totals.correct++}
 }
}
totals.automaticPrecision=totals.automaticCorrect/totals.automatic
totals.automaticRecall=totals.automaticCorrect/totals.eligible
totals.withoutContextCollisions=indistinguishable
return totals
}
const baseline=run(previous),current=run(analyze)
console.log({baseline,current})
if(current.automaticPrecision<baseline.automaticPrecision||current.automaticRecall<.65)throw Error('Mixed regression')
writeFileSync('eval/mixed-result.json',JSON.stringify({baseline,current},null,2))
const ablation={}
for(const mode of ['none','source','stack','combined','sparse']){
 const score=engine=>{
   const r=run(engine,mode)
   return {eligible:r.eligible,automatic:r.automatic,correct:r.automaticCorrect,precision:r.automaticPrecision,recall:r.automaticRecall}
 }
 const old=score(v04),now=score((a,b,c)=>analyze(a,b,{...c,allowExpansion:false}))
 if(old.eligible!==3050||now.eligible!==3050||now.precision<old.precision||now.recall<old.recall)throw Error(mode+' regression')
 ablation[mode]={v04:old,v05:now}
}
if(ablation.combined.v05.automatic<=ablation.combined.v04.automatic)throw Error('context not effective')
console.table(Object.entries(ablation).map(([mode,r])=>({mode,...r.v05})))
writeFileSync('eval/context-result.json',JSON.stringify(ablation,null,2))
const runs=[]
for(const [seed,rng] of [[99173,81073],[37,113],[211,407],[1234,5678],[8888,3333],[7867,2053]]){
 const sample=engine=>{
   const r=run(engine,'combined',seed,rng)
   return {eligible:r.eligible,correct:r.automaticCorrect,wrong:r.automatic-r.automaticCorrect}
 }
 const strict=sample((a,b,c)=>analyze(a,b,{...c,allowExpansion:false}))
 const current=sample((a,b,c)=>analyze(a,b,{...c,allowExpansion:true}))
 runs.push({seed,rng,strict:strict.correct,...current})
 if(current.wrong||current.correct<strict.correct)throw Error(JSON.stringify(runs.at(-1)))
}
console.table(runs)
if(runs[0].strict!==2420||runs[0].correct<=2420)throw Error('Missing gain')
writeFileSync('eval/expansion.json',JSON.stringify(runs,null,2))
