#!/usr/bin/env node
import { readFileSync,statSync,writeFileSync } from 'node:fs'
import { analyze,parse,project,verify,stats,markdown,limit,transitions } from './core.js'
function load(path) {
  const info=statSync(path)
  if(!info.isFile()||info.size>limit) throw new Error('仅支持 32 MiB 内的普通文件')
  return parse(readFileSync(path,'utf8'))
}
try {
  const args=process.argv.slice(2)
  const json=args.includes('--json')
  if(json)args.splice(args.indexOf('--json'),1)
  const ticket=args.includes('--ticket')
  if(ticket)args.splice(args.indexOf('--ticket'),1)
  const summary=args.includes('--summary')
  if(summary)args.splice(args.indexOf('--summary'),1)
  const budgets={errors:0,slow:0}
  let custom=false
  for(const [flag,key] of Object.entries({'--max-errors':'errors','--max-slow':'slow','--max-p95-ms':'p95','--max-missing':'missing'})){
    const index=args.indexOf(flag)
    if(index<0)continue
    const value=args[index+1]
    if(!/^\d{1,9}$/.test(value)||args[0]!=='gate')throw Error('Invalid gate budget: '+flag)
    budgets[key]=Number(value)
    custom=true
    args.splice(index,2)
  }
  if(args.some(x=>x.startsWith('--')&&!['--config','--help'].includes(x)))throw Error('Invalid CLI option')
  const i=args.indexOf('--config')
  let config={}
  if(i>=0){
    if(i!==args.lastIndexOf('--config')||!args[i+1]||args[i+1].startsWith('--'))throw Error('请指定配置文件')
    config=load(args[i+1])
    args.splice(i,2)
  }
  if(args.length===1&&args[0]==='--help'){
    console.log('traceloom report|gate baseline.har current.har [--config project.json] [--json | --summary | --ticket]\ngate budgets: --max-errors N --max-slow N --max-p95-ms N --max-missing N\ntraceloom report|gate current.har output.md [baseline.har]\ntraceloom clean current.har clean.har\ntraceloom verify clean.har')
    process.exit(0)
  }
  const stdout=['gate','report'].includes(args[0])&&args.length===3&&args.slice(1).every(p=>/\.har$/i.test(p))
  const [cmd,input,out,base,...more]=stdout?[args[0],args[2],'-',args[1]]:args
  if(ticket&&(cmd!=='report'||summary||json))throw Error('--ticket requires report without --json or --summary')
  if(summary&&(!stdout||json))throw Error('--summary requires two HARs and cannot use --json')
  if(json&&!stdout)throw Error('--json requires baseline.har current.har')
  if(budgets.missing!==undefined&&!base)throw Error('--max-missing requires a baseline')
  if(cmd==='verify' && input && !out) console.log('PASS',verify(load(input)))
  else if(['clean','report','gate'].includes(cmd)&&input&&out&&!more.length){
    const current=load(input),baseline=base?load(base):null
    if(base&&!baseline?.log)throw Error('Invalid baseline HAR')
    if(base&&[current,baseline].some(doc=>doc?.log?.creator?.name==='TraceLoom'))
      throw Error('Use original HAR files for comparison. Masked IDs are local to a single analysis.')
    const data=analyze(current,baseline,config)
    const s=stats(data.rows)
    const [regressed,persistent,recovered,unknown]=transitions.map(label=>data.rows.filter(r=>r.labels.includes(label)).length)
    const observed={errors:s.errors,slow:s.slow,p95:s.p95,missing:data.missing.length}
    const exceeded=cmd==='gate'?Object.keys(budgets).filter(k=>observed[k]>budgets[k]):[]
    if(json)console.log(JSON.stringify({schema:1,count:s.count,...observed,regressed,persistent,recovered,unknown,
      business:data.rows.filter(r=>r.business).length,review:data.rows.filter(r=>r.match==='待复核').length,
      ...(cmd==='gate'?{budgets,exceeded,passed:!exceeded.length}:{})}))
    else if(summary){
      const rows=Object.entries(observed).map(([k,v])=>{
        const max=cmd==='gate'?budgets[k]:undefined
        return '| '+k+' | '+v+' | '+(max??'—')+' | '+(exceeded.includes(k)?'FAIL':max===undefined?'—':'PASS')+' |'
      })
      console.log(['## TraceLoom · '+s.count+' requests',
        '', '| Metric | Observed | Limit | Result |','|---|---:|---:|---|',...rows,
        '', 'P95 in ms. HTTP and GraphQL errors count once per failed request.',
        '', 'Paired outcomes · new failures '+regressed+' · failed in both '+persistent+' · recovered '+recovered+' · unknown '+unknown,'',
        'Manual review: '+data.rows.filter(r=>r.match==='待复核').length,
        '', '### First issues (up to 20, masked)',
        ...data.rows.filter(r=>r.labels.includes('失败')||r.labels.includes('变慢')).slice(0,20)
          .map(r=>'- '+r.method+' '+r.origin+'/'+r.route+' · '+r.status+(r.business?' GraphQL error':'')+' · '+(r.reference?r.reference.ms+' → ':'')+r.ms+' ms')
      ].join('\n'))
    }else if(stdout)console.log(markdown(data.rows,data,false,ticket))
    else writeFileSync(out,cmd==='clean'?JSON.stringify(project(data.rows)):markdown(data.rows,data,false,ticket),{flag:'wx'})
    if(!stdout)console.log(JSON.stringify({...s,contextPairs:data.rows.filter(r=>r.match==='上下文一致').length,repeatedGroups:data.groups.length,missing:data.missing.length,review:data.rows.filter(r=>r.match==='待复核').length,
      inferred:data.rows.filter(r=>r.match==='路由推断').length,expansion:data.rows.filter(r=>r.match==='增量推断').length,business:data.rows.filter(r=>r.business).length}))
    if(exceeded.length){
      if(!json&&custom)console.error('Exceeded: '+exceeded.join(', '))
      process.exitCode=1
    }
  } else {
    console.error('node src/cli.js clean|report|gate current.har output [baseline.har] [--config project.json]\nnode src/cli.js verify clean.har')
    process.exitCode=2
  }
} catch(e) {
  console.error(e.code?'文件读写失败，检查路径及输出是否已存在。':e.message)
  process.exitCode=2
}
