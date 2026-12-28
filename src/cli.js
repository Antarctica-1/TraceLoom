#!/usr/bin/env node
import { readFileSync,statSync,writeFileSync } from 'node:fs'
import { analyze,parse,project,verify,stats,markdown,limit } from './core.js'
function load(path) {
  const info=statSync(path)
  if(!info.isFile()||info.size>limit) throw new Error('仅支持 32 MiB 内的普通文件')
  return parse(readFileSync(path,'utf8'))
}
try {
  const args=process.argv.slice(2)
  const i=args.indexOf('--config')
  let config={}
  if(i>=0){
    if(!args[i+1])throw Error('请指定配置文件')
    config=load(args[i+1])
    args.splice(i,2)
  }
  if(args.length===1&&args[0]==='--help'){
    console.log('traceloom report|gate baseline.har current.har [--config project.json]\ntraceloom report|gate current.har output.md [baseline.har]\ntraceloom clean current.har clean.har\ntraceloom verify clean.har')
    process.exit(0)
  }
  const stdout=['gate','report'].includes(args[0])&&args.length===3&&args.slice(1).every(p=>/\.har$/i.test(p))
  const [cmd,input,out,base,...more]=stdout?[args[0],args[2],'-',args[1]]:args
  if(cmd==='verify' && input && !out) console.log('PASS',verify(load(input)))
  else if(['clean','report','gate'].includes(cmd)&&input&&out&&!more.length){
    const current=load(input),baseline=base?load(base):null
    if(stdout&&[current,baseline].some(doc=>doc?.log?.creator?.name==='TraceLoom'))
      throw Error('Use original HAR files for comparison. Masked IDs are local to a single analysis.')
    const data=analyze(current,baseline,config)
    const s=stats(data.rows)
    if(stdout)console.log(markdown(data.rows,data))
    else writeFileSync(out,cmd==='clean'?JSON.stringify(project(data.rows)):markdown(data.rows,data),{flag:'wx'})
    if(!stdout)console.log(JSON.stringify({...s,contextPairs:data.rows.filter(r=>r.match==='上下文一致').length,repeatedGroups:data.groups.length,missing:data.missing.length,review:data.rows.filter(r=>r.match==='待复核').length,
      inferred:data.rows.filter(r=>r.match==='路由推断').length,expansion:data.rows.filter(r=>r.match==='增量推断').length,business:data.rows.filter(r=>r.business).length}))
    if(cmd==='gate' && (s.errors||s.slow)) process.exitCode=1
  } else {
    console.error('node src/cli.js clean|report|gate current.har output [baseline.har] [--config project.json]\nnode src/cli.js verify clean.har')
    process.exitCode=2
  }
} catch(e) {
  console.error(e.code?'文件读写失败，检查路径及输出是否已存在。':e.message)
  process.exitCode=2
}
