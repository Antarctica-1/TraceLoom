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
  const [cmd,input,out,base,...more]=args
  if(cmd==='verify' && input && !out) console.log('PASS',verify(load(input)))
  else if(['clean','report','gate'].includes(cmd)&&input&&out&&!more.length){
    const data=analyze(load(input),base?load(base):null,config)
    const s=stats(data.rows)
    writeFileSync(out,cmd==='clean'?JSON.stringify(project(data.rows)):markdown(data.rows,data),{flag:'wx'})
    console.log(JSON.stringify({...s,contextPairs:data.rows.filter(r=>r.match==='上下文一致').length,repeatedGroups:data.groups.length,missing:data.missing.length,review:data.rows.filter(r=>r.match==='待复核').length,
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
