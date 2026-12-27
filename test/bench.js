import {demo} from '../src/demo.js'
import {analyze,project,parse,verify} from '../src/core.js'
import {cpus} from 'node:os'
console.log(process.version,process.platform,cpus()[0].model)
for(const n of [1000,10000,20000]){
 const d=demo(),pool=d.log.entries
 d.log.entries=Array.from({length:n},(_,i)=>({...pool[i%pool.length],startedDateTime:new Date(1700000000000+i*20).toISOString()}))
 const raw=JSON.stringify(d)
 const times=[]
 for(let j=0;j<5;j++){
   const start=performance.now()
   const {rows}=analyze(parse(raw),parse(raw))
   const text=JSON.stringify(project(rows))
   if(verify(parse(text))!==n)throw Error('count')
   times.push(Math.round(performance.now()-start))
 }
 console.log(n,'entries/file',Buffer.byteLength(raw),'bytes/file',times,'median ms',times.sort((a,b)=>a-b)[2])
}
