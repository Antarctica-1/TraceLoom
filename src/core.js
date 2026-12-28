import {contextFor} from './context.js'
import {configure,align} from './adapters.js'
// Reconstruct a small data model. Never merge input objects into exports.
export const limit = 32 * 1024 * 1024
const verbs = ['GET','POST','PUT','PATCH','HEAD','DELETE','OPTIONS','OTHER']
const epoch = Date.UTC(2000,0,1)
const bucket = n => Math.round(n/10)*10
const day = 86400000
// TLS is a subset of connect in HAR. Do not double-count it.
const phases={blocked:'排队',dns:'DNS',connect:'连接',send:'发送',wait:'等待响应',receive:'接收'}
const bands=['0 B','<1 KiB','1–99 KiB','100 KiB–1 MiB','>1 MiB']
function band(n){
  if(!Number.isSafeInteger(n)||n<0)return null
  return bands[n===0?0:n<1024?1:n<102400?2:n<=1048576?3:4]
}
function resource(e,url){
  const type=String(e._resourceType??'').toLowerCase()
  const mime=String(e.response.content?.mimeType??'').toLowerCase()
  if(['xhr','fetch'].includes(type)||/json|graphql/.test(mime)||/\/graphql\/?$/i.test(url.pathname))return 'API'
  if(['script','stylesheet','image','font','media'].includes(type)||/^(image|font|video|audio)\/|javascript|text\/css/.test(mime)||/\.(css|m?js|woff2?|ttf|ico|png|svg|jpe?g|gif|webp|avif)$/i.test(url.pathname))return 'static'
  return /\/(api|v\d+)(\/|$)/i.test(url.pathname)?'API':'other'
}
function split(t) {
  return Object.keys(phases).map(k=>Number.isFinite(t?.[k])&&t[k]>=0&&t[k]<=day?bucket(t[k]):null)
}
function driver(row,ref) {
  let peak=0,label=''
  row.parts.forEach((value,i)=>{
    if(value===null||ref.parts[i]===null)return
    const delta=value-ref.parts[i]
    if(delta>peak){peak=delta;label=Object.values(phases)[i]}
  })
  return label?label+' +'+peak+' ms':''
}
function ensure(ok, reason='导出结构校验失败') {
  if (!ok) throw new Error(reason)
}
export function parse(text) {
  try { return JSON.parse(text.replace(/^\uFEFF/,'')) }
  catch { throw new Error('无法解析 JSON，请使用浏览器导出的 HAR 文件。') }
}
function scan(input,aliases,inspect) {
  const rows=input?.log?.entries
  ensure(Array.isArray(rows) && rows.length && rows.length<=20000,'需要包含 1 至 20000 条请求的 HAR。')
  const alias=(map,key,prefix)=>{
    if (!map.has(key)) map.set(key,prefix+String(map.size+1).padStart(3,'0'))
    return map.get(key)
  }
  const result=rows.map((e,i)=>{
    const req=e?.request, res=e?.response
    const bad='第 '+(i+1)+' 条请求格式不完整，请重新导出 HAR。'
    ensure(typeof req?.url==='string' && typeof req.method==='string' &&
      typeof e.startedDateTime==='string' && Number.isFinite(Date.parse(e.startedDateTime)) &&
      Number.isFinite(e.time) && e.time>=-1 && e.time<=day &&
      Number.isInteger(res?.status) && res.status>=0 && res.status<=599,bad)
    let url
    try { url=new URL(req.url) } catch { throw new Error(bad) }
    const {origin:service,signature,...features}=inspect(url,req,res)
    const origin=alias(aliases.origins,service,'S')
    const route=alias(aliases.routes,signature,'R')
    const method=verbs.includes(req.method)?req.method:'OTHER'
    const size=x=>Array.isArray(x)?x.length:0
    const removed=[size(req.headers)+size(res.headers),size(req.cookies)+size(res.cookies),
      Math.max(url.searchParams.size,size(req.queryString)),
      Number(req.postData!=null)+Number(res.content?.text!=null)]
    return {...features,resource:resource(e,url),sizeBand:band(res.content?.size),context:0,evidence:0,origin,route,method,status:res.status,start:Date.parse(e.startedDateTime),
      ms:bucket(Math.max(0,e.time)),removed,index:i,
      parts:split(input.log.creator?.name==='TraceLoom'?null:e.timings)}
  }).sort((a,b)=>a.start-b.start)
  const first=result[0].start
  for (const row of result) {
    row.start=bucket(row.start-first)
    ensure(row.start<=day,'单份日志跨度不能超过 24 小时。')
  }
  contextFor(result,rows,aliases.contexts)
  return result
}
export const failed=r=>r.business||r.status===0 || r.status>=400
export function confirmPair(row){
  ensure(row.candidate&&row.match==='待复核','没有可确认的候选。')
  const ref=row.candidate
  row.match='人工确认'
  row.labels=row.labels.filter(x=>x!=='待复核')
  row.candidate=null
  comparePair(row,ref)
}
function comparePair(row,ref) {
  row.reference={status:ref.status,ms:ref.ms,index:ref.index,business:ref.business}
  if(ref.status!==row.status) row.labels.push('状态变化')
  if(row.ms-ref.ms>=200 && row.ms>=ref.ms*1.5) {
    row.labels.push('变慢')
    row.driver=driver(row,ref)
  }
}
export function analyze(current,base=null,config={}) {
  const inspect=configure(config)
  const ids={origins:new Map(),routes:new Map(),contexts:new Map()}
  const rows=scan(current,ids,inspect), before=base?scan(base,ids,inspect):[]
  const {matches,missing}=align(rows,before,config.allowExpansion===true)
  const seen=new Map()
  const key=r=>r.method+' '+r.route
  for (const row of rows) {
    const k=key(row),n=seen.get(k)||0
    seen.set(k,n+1)
    const {ref,match}=matches.get(row)||{}
    row.match=match||'—'
    row.reference=null
    row.labels=[]
    if(failed(row)) row.labels.push('失败')
    if(row.business) row.labels.push('业务错误')
    if(match==='待复核') {
      row.labels.push('待复核')
      row.candidate=ref
    }else if(ref)comparePair(row,ref)
    if(base && !ref) row.labels.push('新增')
    if(n) row.labels.push('重复')
  }
  return {rows,missing,compared:!!base,groups:base?repeated(rows,before):[]}
}
function repeated(rows,before){
  const groups=new Map()
  for(const [list,side] of [[rows,'after'],[before,'before']])for(const r of list){
    if(r.unresolved)continue
    const key=[r.method,r.route,r.identity].join('/')
    if(!groups.has(key))groups.set(key,{method:r.method,route:r.route,before:[],after:[]})
    groups.get(key)[side].push(r)
  }
  const summarize=list=>{
    const times=list.map(r=>r.ms).sort((a,b)=>a-b)
    return {count:list.length,errors:list.filter(failed).length,p50:times[Math.ceil(times.length/2)-1]}
  }
  return [...groups.values()].filter(g=>g.before.length&&g.after.length&&
    Math.max(g.before.length,g.after.length)>1).map(g=>({
      method:g.method,route:g.route,before:summarize(g.before),after:summarize(g.after)
    }))
}
function entry(r,start,extra=false) {
  const out={
    startedDateTime:new Date(epoch+start).toISOString(),time:r.ms,
    request:{method:r.method,url:'https://'+r.origin.toLowerCase()+'.invalid/'+r.route,
      httpVersion:'HTTP/1.1',cookies:[],headers:[],queryString:[],headersSize:-1,bodySize:-1},
    response:{status:r.status,statusText:'',httpVersion:'HTTP/1.1',cookies:[],headers:[],
      content:{size:0,mimeType:'application/octet-stream'},redirectURL:'',headersSize:-1,bodySize:-1},
    cache:{},timings:{send:0,wait:r.ms,receive:0}
  }
  if(extra){
    // Independently rounded phases need not sum to the rounded total.
    out._traceLoom={phases:r.parts,size:r.sizeBand}
    if(r.parts.slice(3).every(x=>x!==null)&&r.parts.reduce((a,b)=>a+(b??0),0)===r.ms)
      out.timings=Object.fromEntries(Object.keys(phases).map((k,i)=>[k,r.parts[i]??-1]))
  }
  return out
}
const archive=entries=>({log:{version:'1.2',creator:{name:'TraceLoom',version:'0.7.0'},entries}})
export function project(rows,extra=false) {
  ensure(rows.length,'请至少选择一条请求。')
  const result=archive(rows.map(r=>entry(r,r.start-rows[0].start,extra)))
  verify(result)
  return result
}
// Validate every key and leaf, including extension fields, in any key order.
function exact(a,b) {
  if(a===b) return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)) return false
  return Object.keys(a).length===Object.keys(b).length &&
    Object.keys(b).every(k=>Object.hasOwn(a,k)&&exact(a[k],b[k]))
}
export function verify(doc) {
  const entries=doc?.log?.entries
  ensure(Array.isArray(entries)&&entries.length>0&&entries.length<=20000)
  const template=archive(entries)
  const version=doc.log.creator?.version
  ensure(typeof version==='string'&&/^0\.[2-7]\.(0|[1-9]\d{0,2})$/.test(version))
  template.log.creator.version=version
  ensure(exact(doc,template))
  let last=0
  for(const [i,e] of entries.entries()) {
    const match=typeof e?.request?.url==='string'&&/^https:\/\/s(\d{3,5})\.invalid\/(R\d{3,5})$/.exec(e.request.url)
    const method=e?.request?.method,status=e?.response?.status,ms=e?.time
    const start=Date.parse(e?.startedDateTime)-epoch
    ensure(match&&verbs.includes(method)&&Number.isInteger(status)&&status>=0&&status<=599)
    ensure(Number.isInteger(ms)&&ms>=0&&ms<=day&&ms%10===0&&start>=last&&start<=day&&start%10===0&&(i||start===0))
    const extra=Object.hasOwn(e,'_traceLoom')
    const {phases:parts,size:sizeBand}=e._traceLoom??{}
    if(extra)ensure(/^0\.[67]\./.test(version)&&Array.isArray(parts)&&parts.length===6&&
      parts.every(v=>v===null||Number.isInteger(v)&&v>=0&&v<=day&&v%10===0)&&(sizeBand===null||bands.includes(sizeBand)))
    ensure(exact(e,entry({method,status,ms,parts,sizeBand,origin:'S'+match[1],route:match[2]},start,extra)))
    last=start
  }
  return entries.length
}
export function stats(rows) {
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b)
  return {count:rows.length,errors:rows.filter(failed).length,
    slow:rows.filter(r=>r.labels.includes('变慢')).length,p95:times[Math.ceil(times.length*.95)-1]||0,
    removed:[0,1,2,3].map(i=>rows.reduce((n,r)=>n+r.removed[i],0))}
}
export function findings(rows,routeName=r=>r.origin+'/'+r.route) {
  const counts=new Map()
  const slow=new Map()
  for(const r of rows) {
    if(failed(r)){
      const k=r.method+' '+routeName(r)+' 返回 '+r.status+(r.business?'（业务错误）':'')
      counts.set(k,(counts.get(k)||0)+1)
    }
    if(r.labels.includes('变慢')){
      const key=r.method+' '+routeName(r)
      const prev=slow.get(key)
      if(!prev||r.ms-r.reference.ms>prev.ms-prev.reference.ms)slow.set(key,r)
    }
  }
  const notes=[...counts].sort((a,b)=>b[1]-a[1]).map(([key,n])=>key+' 共 '+n+' 次')
  for(const [key,r] of [...slow].sort((a,b)=>(b[1].ms-b[1].reference.ms)-(a[1].ms-a[1].reference.ms)))
    notes.push(key+' 耗时增加 '+(r.ms-r.reference.ms)+' ms'+(r.driver?'，可比分段中增幅最大的是'+r.driver:''))
  return notes.join('。')
}
export function markdown(rows,analysis=null,extra=false) {
  const s=stats(rows)
  ensure(rows.length,'没有选中请求')
  const full=analysis&&rows.length===analysis.rows.length&&rows.every((r,i)=>analysis.rows[i]===r)
  const context=[]
  if(full&&analysis.compared){
    context.push('## 重复请求组（基线 → 当前）')
    for(const g of analysis.groups){
      const {before:b,after:a}=g
      context.push('- '+g.method+' '+g.route+'　次数 '+b.count+' → '+a.count+'　失败 '+b.errors+' → '+a.errors+'　P50 '+b.p50+' → '+a.p50+' ms')
    }
    context.push('','## 仅在基线中出现的请求（'+analysis.missing.length+'）',
      ...analysis.missing.map(r=>'- '+r.method+' '+r.origin+'/'+r.route+' '+r.status+' '+r.ms+' ms'))
  }
  if(extra)context.push('','## 分段耗时 ms（排队 / DNS / 连接 / 发送 / 等待响应 / 接收）',
    ...rows.map((r,i)=>'- #'+(i+1)+' '+r.route+' '+r.parts.map(v=>v??'—').join(' / ')+' · '+(r.sizeBand??'—')))
  return ['# TraceLoom · 网络故障摘要','',
    s.count+' 条请求，失败 '+s.errors+' 条，变慢 '+s.slow+' 条，P95 耗时 '+s.p95+' ms。',
    findings(rows),'仅包含选中请求。时间按 10 ms 取整。重复请求不一定代表重试。','',
    '| 相对时间 ms | 服务 / 路由 | 方法 | 基线状态 → 当前 | 基线耗时 → 当前 ms | 发现 |',
    '|---:|---|---|---|---|---|',
    ...rows.map(r=>'| '+[r.start-rows[0].start,r.origin+' / '+r.route,r.method,
      (r.reference?.status??'—')+' → '+r.status,(r.reference?.ms??'—')+' → '+r.ms,(r.labels.join('、')||'—')+' '+(r.driver||'')+(r.labels.includes(r.match)?'':' '+r.match)].join(' | ')+' |'),
    '',...context,'','## 排查提示',
    '请按时间梳理故障，引用请求编号和耗时变化。区分证据和假设，不把重复请求直接判为重试。优先列出值得在本机验证的三个原因和验证步骤，不要求提供密钥或原始日志。'].join('\n')
}
