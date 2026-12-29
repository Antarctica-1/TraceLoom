import {readFileSync,statSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {readFeedback,surveyFields} from '../src/feedback.js'

// Count submitted forms, not people. No payloads or paths in the output.
export function summarize(records){
  const tally=field=>Object.fromEntries(surveyFields[field].map(k=>[k,0]))
  const segments=Object.fromEntries(surveyFields.use.map(use=>[use,{
    forms:0,result:tally('result'),obstacle:tally('obstacle'),
    tasks:Object.fromEntries(surveyFields.task.map(k=>[k,tally('result')]))
  }]))
  for(const item of records){
    const r=readFeedback(item),s=segments[r.use]
    s.forms++
    s.result[r.result]++
    s.obstacle[r.obstacle]++
    s.tasks[r.task][r.result]++
  }
  return segments
}
export function collect(dir){
  const records=[]
  let rejected=0
  for(const item of readdirSync(dir,{withFileTypes:true})){
    if(!item.isFile()||!item.name.endsWith('.json'))continue
    try{
      const path=join(dir,item.name)
      if(statSync(path).size>2048)throw Error()
      records.push(readFeedback(JSON.parse(readFileSync(path,'utf8'))))
    }catch{rejected++}
  }
  return {accepted:records.length,rejected,segments:summarize(records)}
}
