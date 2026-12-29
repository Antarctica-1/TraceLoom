'use strict';
// Evidence is interned in one analysis only. No raw path, stack, operation
// label or request ID leaves this module in the analyzed rows.
function bounded(value,max=512) {
  return typeof value==='string' && value.length>0 && value.length<=max ? value : ''
}
function sourcePath(value) {
  const url=bounded(value,4096)
  if(!url)return ''
  try{
    const parsed=new URL(url)
    return ['http:','https:'].includes(parsed.protocol)?parsed.origin+parsed.pathname:''
  }catch{return ''}
}
// Temporary evidence never becomes an enumerable part of a row.
const parts=new WeakMap()
function contextFor(rows,entries,lookup){
  if(!entries.some(e=>e._initiator||e._traceloomOperation))return
  const byId=new Map(),counts=new Map()
  const parentKey=r=>[r.method,r.route,r.identity].join('/')
  for(const r of rows){
    const k=parentKey(r)
    counts.set(k,(counts.get(k)||0)+1)
    const id=bounded(entries[r.index]._requestId)
    if(id)byId.set(id,byId.has(id)?null:r)
  }
  const intern=key=>{
    if(!lookup.has(key))lookup.set(key,lookup.size+1)
    return lookup.get(key)
  }
  for(const r of rows){
    const entry=entries[r.index],init=entry._initiator
    const operation=bounded(entry._traceloomOperation,64).trim()
    const frames=[]
    let cursor=init?.stack
    for(let depth=0;cursor&&depth<3&&frames.length<8;depth++,cursor=cursor.parent){
      if(!Array.isArray(cursor.callFrames))break
      for(const frame of cursor.callFrames.slice(0,8-frames.length)){
        const path=sourcePath(frame?.url),name=bounded(frame?.functionName,160)
        if(path&&name)frames.push([depth,path,name])
      }
    }
    const source=sourcePath(init?.url)||sourcePath(init?.stack?.callFrames?.[0]?.url)
    const parent=byId.get(bounded(init?.requestId))
    // Never compare recording-specific CDP IDs between two captures.
    const edge=parent&&parent!==r&&!parent.unresolved&&counts.get(parentKey(parent))===1&&parent.start<=r.start?
      [parent.method,parent.route,parent.identity]:null
    const fields=[operation,source,frames.length?frames:null,edge]
    r.evidence=fields.reduce((n,v,i)=>v?n|(1<<i):n,0)
    r.context=r.evidence?intern(JSON.stringify(fields)):0
    if(r.context)parts.set(r,fields.map(v=>v?intern('field:'+JSON.stringify(v)):0))
  }
}

// A projection is safe only when every sibling has the common fields.
// Missing observations never count as a distinguishing value.
function reserveContext(a,b,bind,allowExpansion=false){
  if(!a.some(r=>r.context)||!b.some(r=>r.context))return
  const buckets=new Map()
  for(const [list,side] of [[a,'a'],[b,'b']])for(const r of list){
    if(!buckets.has(r.identity))buckets.set(r.identity,{a:[],b:[]})
    buckets.get(r.identity)[side].push(r)
  }
  for(const group of buckets.values()){
    const left=group.a,right=group.b
    if(!left.length||!right.length||Math.max(left.length,right.length)<2)continue
    const both=left.concat(right)
    const mask=both.reduce((m,r)=>m&r.evidence,15)
    if(!mask||both.some(r=>r.unresolved))continue
    const partial=both.some(r=>r.evidence!==mask)
    // Require a parent or operation + source for degraded captures.
    if(partial&&!(mask&8)&&(mask&3)!==3)continue
    function signature(r){
      if(!partial)return r.context
      return parts.get(r).map((v,i)=>mask&(1<<i)?v:0).join(':')
    }
    // A dropped and a newly created generic poll can share one call site.
    // Preserve the candidate for review without asserting an automatic match.
    const reliable=(mask&8)||left.every(r=>r.anchored)&&right.every(r=>r.anchored)
    const unique=list=>{
      const map=new Map()
      for(const r of list){
        const key=signature(r)
        map.set(key,map.has(key)?null:r)
      }
      return map
    }
    const prior=unique(right),current=unique(left)
    // With an explicit one-addition bound, a single novel signature
    // consumes that entire budget. Deletions may still have occurred.
    const eligible=!reliable&&!partial&&mask===7&&
      left[0].method==='GET'&&prior.size>=2&&singleAddition(left,right)
    for(const [key,r] of current){
      const ref=prior.get(key)
      if(!r||!ref)continue
      if(partial&&parts.get(r).some((v,i)=>{
        const other=parts.get(ref)[i]
        return v&&other&&v!==other
      }))continue
      if(eligible)r.expansionCandidate=true
      bind(r,ref,reliable?'上下文一致':allowExpansion&&eligible?'增量推断':'待复核')
    }
  }
}

function singleAddition(after,before){
  const counts=new Map()
  for(const r of before)counts.set(r.context,(counts.get(r.context)||0)+1)
  let novel=0
  const retained=new Set()
  for(const r of after){
    if(!counts.has(r.context)){
      if(++novel>1)return false
      continue
    }
    const remaining=counts.get(r.context)
    if(!remaining)return false
    counts.set(r.context,remaining-1)
    retained.add(r.context)
  }
  return novel===1&&retained.size>=2
}


// All strings from traffic and project settings remain in local maps.
// Only integers, fixed labels and booleans reach the analysis result.
function configure(config={}) {
  const {services=[],queryKeys=null,paths={}}=config
  let field='services (≤100 groups)'
  const check=ok=>{if(!ok)throw Error('项目配置无效 / Invalid configuration: '+field)}
  check(Array.isArray(services)&&services.length<=100)
  field='queryKeys (≤32 strings, ≤80 characters each)'
  check(queryKeys===null||Array.isArray(queryKeys)&&queryKeys.length<=32&&queryKeys.every(x=>typeof x==='string'&&x.length<=80))
  field='paths (≤3000 paths)'
  check(paths&&typeof paths==='object'&&!Array.isArray(paths)&&Object.keys(paths).length<=3000)
  const origins=new Map(),tree=new Map(),identities=new Map(),hints=new Map()
  services.forEach((group,i)=>{
    field='services['+i+'] (1–32 origins)'
    check(Array.isArray(group)&&group.length&&group.length<=32)
    for(const [j,value] of group.entries()){
      field='services['+i+']['+j+'] (unique HTTP origin, no trailing slash)'
      check(typeof value==='string'&&/^https?:\/\//.test(value)&&URL.canParse(value))
      const u=new URL(value)
      check(!origins.has(u.origin)&&u.origin===value)
      origins.set(u.origin,'@'+i)
    }
  })
  const servers=config.servers??[{url:config.basePath??'/'}]
  field='servers (≤64 URLs)'
  check(Array.isArray(servers)&&servers.length<=64)
  const prefixes=(servers.length?servers:[{url:'/'}]).map((server,i)=>{
    field=config.servers?'servers['+i+'].url':'basePath'
    check(typeof server?.url==='string'&&server.url.length<=2048)
    const path=server.url.replace(/\{([^{}]+)\}/g,(_,key)=>{
      const value=server.variables?.[key]?.default
      check(typeof value==='string'&&value.length<=256)
      return value
    })
    check(!/[?#{}\\]/.test(path)&&(/^https?:\/\//i.test(path)||/^\/(?!\/)/.test(path))&&URL.canParse(path,'https://local.invalid'))
    const u=new URL(path,'https://local.invalid')
    check(!u.username&&!u.password)
    return {host:path.startsWith('/')?null:u.origin,prefix:u.pathname.replace(/\/$/,'')}
  }).sort((a,b)=>b.prefix.length-a.prefix.length)
  for(const [i,pattern] of Object.keys(paths).entries()){
    field='paths #'+(i+1)+' (start with /, ≤1024 characters)'
    check(pattern.startsWith('/')&&pattern.length<=1024)
    let node=tree
    for(const seg of pattern.split('/').slice(1)){
      const key=/^\{[^{}]+\}$/.test(seg)?null:seg
      if(!node.has(key))node.set(key,new Map())
      node=node.get(key)
    }
    node.pattern=pattern
  }
  function lookup(path) {
    let node=tree
    for(const seg of path.split('/').slice(1)){
      node=node.get(seg)??node.get(null)
      if(!node)return null
    }
    return node.pattern
  }
  function inspect(url,req,res) {
    const origin=origins.get(url.origin)??(url.origin==='null'?url.protocol:url.origin)
    let spec=null
    if(tree.size)for(const {host,prefix} of prefixes){
      if(host&&host!==url.origin)continue
      if(url.pathname!==prefix&&!url.pathname.startsWith(prefix+'/'))continue
      const hit=lookup(url.pathname.slice(prefix.length)||'/')
      if(hit){spec=prefix+hit;break}
    }
    const path=spec??url.pathname.split('/').map(s=>/^(?:\d+|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(s)?':id':s).join('/')
    let op='',params=null,business=false,known=false
    const json=text=>{
      if(typeof text==='string'&&text.length<=1048576)try{return JSON.parse(text)}catch{}
      return null
    }
    const gql=req.method!=='OPTIONS'&&/\/graphql\/?$/i.test(url.pathname)
    const payload=gql?json(req.postData?.text):null
    if(gql) {
      const name=payload?.operationName??url.searchParams.get('operationName')
      const query=payload?.query??url.searchParams.get('query')
      op=typeof name==='string'?name:typeof query==='string'?(/^\s*(?:query|mutation|subscription)\s+(\w+)/.exec(query)?.[1]||query):''
      params=payload?.variables??url.searchParams.get('variables')
      const content=res.content
      let text=content?.text
      if(content?.encoding==='base64'&&typeof text==='string'&&text.length<1400000){
        try{text=atob(text)}catch{text=null}
      }
      const reply=json(text)
      const valid=x=>!!x&&typeof x==='object'&&('data' in x||Array.isArray(x.errors))
      const hasErrors=x=>Array.isArray(x?.errors)&&x.errors.length>0
      if(Array.isArray(reply)||Array.isArray(payload)){
        // A batch is one HTTP exchange. Never infer operation-level pairs.
        known=Array.isArray(reply)&&reply.length>0&&reply.every(valid)&&
          (!payload||(Array.isArray(payload)&&payload.length===reply.length))
        business=Array.isArray(reply)?reply.some(hasErrors):hasErrors(reply)
        op=''
      }else{
        known=valid(reply)
        business=hasErrors(reply)
      }
    }
    // Use a bounded canonical representation only in this analysis. Preserve
    // array order, repeated query keys, and types. Never export raw features.
    function canonical(value,depth=0) {
      if(depth>32)throw Error()
      if(Array.isArray(value))return value.map(v=>canonical(v,depth+1))
      if(value&&typeof value==='object')return Object.fromEntries(
        Object.keys(value).sort().map(k=>[k,canonical(value[k],depth+1)]))
      if(typeof value==='number'&&(!Number.isFinite(value)||(Number.isInteger(value)&&!Number.isSafeInteger(value))))throw Error()
      return value
    }
    let material='',extra='',invalid=false,anchored=false
    try{
      const query=new URLSearchParams()
      for(const [k,v] of url.searchParams){
        if(queryKeys!==null&&!queryKeys.includes(k))continue
        if(queryKeys===null&&/^(?:_|cachebust|timestamp|utm_.+|access_token|token|nonce|signature)$/i.test(k))continue
        if(gql&&k==='variables')continue
        query.append(k,v)
      }
      query.sort()
      let body=null
      if(gql){
        if(!payload&&req.postData?.text)invalid=true
        if(!payload&&typeof params==='string')params=JSON.parse(params)
        body=canonical(params)
      }else if(req.postData){
        const {text,mimeType=''}=req.postData
        if(typeof text!=='string'||text.length>1048576)invalid=true
        else if(/json/i.test(mimeType)||/^\s*[\[{]/.test(text))body=canonical(JSON.parse(text))
        else if(/^application\/x-www-form-urlencoded/i.test(mimeType)){
          const form=new URLSearchParams(text);form.sort();body=form.toString()
        }else body=text
      }
      anchored=query.size>0||!!op||body!==null||path!==url.pathname
      extra=JSON.stringify([query.toString(),body])
      material=JSON.stringify([url.pathname,extra])
    }catch{invalid=true}
    if(!identities.has(material))identities.set(material,identities.size)
    // For templated paths only, a shared numeric suffix can distinguish
    // environment-specific slugs. This is a hint, never an exact identifier.
    const segments=spec?.split('/')
    const numbers=spec&&url.pathname.split('/').flatMap((s,i)=>{
      if(!segments[i]?.startsWith('{'))return []
      const match=/[0-9]+$/.exec(s)
      return match?[match[0]]:[]
    })
    const hint=numbers?.length?JSON.stringify([numbers,extra]):null
    if(hint&&!hints.has(hint))hints.set(hint,hints.size)
    return {origin,anchored,signature:JSON.stringify([origin,path,op]),identity:identities.get(material),hint:hints.get(hint),
      protocol:gql?'GraphQL':spec?'OpenAPI':'HTTP',business,known,unresolved:invalid||(gql&&!op)}
  }
  return inspect
}

// Reserve exact candidates first. A new request must not steal a later exact match.
function align(rows,before,allowExpansion=false) {
  const groups=new Map(),used=new Set(),matches=new Map()
  for(const [data,side] of [[before,'b'],[rows,'a']])for(const r of data){
    const k=r.method+' '+r.route
    if(!groups.has(k))groups.set(k,{a:[],b:[]})
    groups.get(k)[side].push(r)
  }
  for(const {a,b} of groups.values()){
    const queues=new Map(),counts=new Map()
    for(const r of b){
      if(!queues.has(r.identity))queues.set(r.identity,{rows:[],index:0})
      queues.get(r.identity).rows.push(r)
    }
    for(const r of a)counts.set(r.identity,1+(counts.get(r.identity)||0))
    function bind(r,ref,match){
      // Only reserveContext may reconcile records of different completeness.
      const conflict=match!=='上下文一致'&&r.context&&ref.context&&r.context!==ref.context
      matches.set(r,{ref,match:r.unresolved||ref.unresolved||conflict?'待复核':match})
      used.add(ref)
    }
    reserveContext(a,b,bind,allowExpansion)
    for(const r of a){
      if(matches.has(r))continue
      const q=queues.get(r.identity)
      while(q&&q.index<q.rows.length&&used.has(q.rows[q.index]))q.index++
      if(q&&q.index<q.rows.length)bind(r,q.rows[q.index++],q.rows.length===1&&counts.get(r.identity)===1?'特征一致':'待复核')
    }
    const exact=a.some(r=>matches.has(r))
    const unique=list=>{
      const map=new Map()
      for(const r of list)if(r.hint!==undefined)map.set(r.hint,map.has(r.hint)?null:r)
      return map
    }
    const hints=unique(b)
    for(const [id,r] of unique(a)){
      const ref=hints.get(id)
      if(r&&ref&&!matches.has(r)&&!used.has(ref))bind(r,ref,'路由推断')
    }
    if(exact)continue
    const rest=a.filter(r=>!matches.has(r)),remaining=b.filter(r=>!used.has(r))
    for(let i=0;i<Math.min(rest.length,remaining.length);i++)
      bind(rest[i],remaining[i],'待复核')
  }
  return {matches,missing:before.filter(r=>!used.has(r))}
}



// Reconstruct a small data model. Never merge input objects into exports.
const limit = 32 * 1024 * 1024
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
  if(type==='eventsource'||mime.startsWith('text/event-stream'))return 'SSE'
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
function parse(text) {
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
  // Bounded to one capture. Cache only URL-derived data, never a response or body.
  const cache=new Map()
  const result=rows.map((e,i)=>{
    const req=e?.request, res=e?.response
    const bad='第 '+(i+1)+' 条请求格式不完整，请重新导出 HAR。'
    const start=typeof e?.startedDateTime==='string'?Date.parse(e.startedDateTime):NaN
    ensure(typeof req?.url==='string' && typeof req.method==='string' &&
      Number.isFinite(start) &&
      Number.isFinite(e.time) && e.time>=-1 && e.time<=day &&
      Number.isInteger(res?.status) && res.status>=0 && res.status<=599,bad)
    const reusable=req.method!=='OPTIONS'&&!req.postData&&req.url.length<=2048
    let data=reusable&&cache.get(req.url)
    if(!data){
      let url
      try { url=new URL(req.url) } catch { throw new Error(bad) }
      const {origin:service,signature,...features}=inspect(url,req,res)
      const origin=alias(aliases.origins,service,'S')
      const route=alias(aliases.routes,signature,'R')
      data={features,origin,route,pathname:url.pathname,params:url.searchParams.size}
      if(reusable&&features.protocol!=='GraphQL'&&cache.size<1024)cache.set(req.url,data)
    }
    const {features,origin,route}=data
    const method=verbs.includes(req.method)?req.method:'OTHER'
    const size=x=>Array.isArray(x)?x.length:0
    const removed=[size(req.headers)+size(res.headers),size(req.cookies)+size(res.cookies),
      Math.max(data.params,size(req.queryString)),
      Number(req.postData!=null)+Number(res.content?.text!=null)]
    return {...features,resource:resource(e,data),sizeBand:band(res.content?.size),context:0,evidence:0,origin,route,method,status:res.status,start,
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
const failed=r=>r.business||r.status===0 || r.status>=400
const transitions=['转为失败','持续失败','已恢复','结果未明']
function confirmPair(row){
  ensure(row.candidate&&row.match==='待复核','没有可确认的候选。')
  const ref=row.candidate
  row.match='人工确认'
  row.labels=row.labels.filter(x=>x!=='待复核')
  row.candidate=null
  comparePair(row,ref)
}
function comparePair(row,ref) {
  row.reference={status:ref.status,ms:ref.ms,index:ref.index,business:ref.business}
  // Only compare observed outcomes. An unreadable GraphQL body is not evidence of success.
  const unknown=r=>r.protocol==='GraphQL'&&!r.known&&!failed(r)
  if(unknown(row)||unknown(ref)){
    row.labels.push('结果未明')
  }else if(failed(row)){
    row.labels.push(failed(ref)?'持续失败':'转为失败')
  }else if(failed(ref))row.labels.push('已恢复')
  if(ref.status!==row.status) row.labels.push('状态变化')
  if(row.ms-ref.ms>=200 && row.ms>=ref.ms*1.5) {
    row.labels.push('变慢')
    row.driver=driver(row,ref)
  }
}
function analyze(current,base=null,config={}) {
  if(base!==null)ensure(![current,base].some(doc=>doc?.log?.creator?.name==='TraceLoom'),
    '对比需要两份原始 HAR。脱敏编号仅在单次分析中有效。')
  const inspect=configure(config)
  const ids={origins:new Map(),routes:new Map(),contexts:new Map()}
  const rows=scan(current,ids,inspect), before=base!==null?scan(base,ids,inspect):[]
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
const archive=entries=>({log:{version:'1.2',creator:{name:'TraceLoom',version:'0.8.0'},entries}})
function project(rows,extra=false) {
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
function verify(doc) {
  const entries=doc?.log?.entries
  ensure(Array.isArray(entries)&&entries.length>0&&entries.length<=20000)
  const template=archive(entries)
  const version=doc.log.creator?.version
  ensure(typeof version==='string'&&/^0\.[2-8]\.(0|[1-9]\d{0,2})$/.test(version))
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
    if(extra)ensure(/^0\.[678]\./.test(version)&&Array.isArray(parts)&&parts.length===6&&
      parts.every(v=>v===null||Number.isInteger(v)&&v>=0&&v<=day&&v%10===0)&&(sizeBand===null||bands.includes(sizeBand)))
    ensure(exact(e,entry({method,status,ms,parts,sizeBand,origin:'S'+match[1],route:match[2]},start,extra)))
    last=start
  }
  return entries.length
}
function stats(rows) {
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b)
  return {count:rows.length,errors:rows.filter(failed).length,
    slow:rows.filter(r=>r.labels.includes('变慢')).length,p95:times[Math.ceil(times.length*.95)-1]||0,
    removed:[0,1,2,3].map(i=>rows.reduce((n,r)=>n+r.removed[i],0))}
}
function findings(rows,routeName=r=>r.origin+'/'+r.route) {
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
// Evidence numbers follow the export order. Never expose source offsets in a shared subset.
const evidenceId=i=>'E'+String(i+1).padStart(3,'0')
function highlights(rows,extra){
  const groups=new Map()
  rows.forEach((r,i)=>{
    const kind=r.labels.includes('转为失败')?'转为失败':failed(r)?'失败':
      r.labels.includes('变慢')?'变慢':r.labels.includes('状态变化')?'状态变化':
      r.labels.includes('已恢复')?'已恢复':r.labels.includes('结果未明')?'结果未明':
      r.candidate?'待复核':''
    if(!kind)return
    const key=[kind,r.method,r.origin,r.route,r.status,!!r.business].join('/')
    const delta=r.reference?r.ms-r.reference.ms:0
    const g=groups.get(key)
    if(!g)groups.set(key,{r,i,kind,delta,n:1})
    else{
      g.n++
      if(delta>g.delta){g.r=r;g.i=i;g.delta=delta}
    }
  })
  const order=['转为失败','失败','变慢','状态变化','已恢复','结果未明','待复核']
  const top=[...groups.values()].sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||b.n-a.n||b.delta-a.delta||a.i-b.i)
  const lines=top.slice(0,5).map(({r,i,kind,n,delta})=>{
    const b=r.reference
    const timing=(b?b.ms+' → ':'')+r.ms+' ms'+(delta>0?' (+'+delta+' ms)':'')
    return '- **'+evidenceId(i)+'** · '+kind+' · '+r.method+' '+r.origin+'/'+r.route+
      ' · '+(b?b.status+' → ':'')+r.status+(r.business?' (GraphQL)':'')+' · '+timing+
      (extra&&r.driver?' · '+r.driver:'')+(n>1?' · ×'+n:'')+
      (r.match==='—'?'':' · '+r.match)
  })
  if(!lines.length)lines.push('- 未发现明确异常，仍需核对采集范围。')
  if(top.length>5)lines.push('- 其余异常组 '+(top.length-5))
  return lines
}
function markdown(rows,analysis=null,extra=false,ticket=false) {
  const s=stats(rows)
  ensure(rows.length,'没有选中请求')
  const full=analysis&&rows.length===analysis.rows.length&&rows.every((r,i)=>analysis.rows[i]===r)
  const context=[]
  if(rows.some(r=>r.reference)){
    context.push('## 配对结果变化',transitions.map(label=>label+' '+rows.filter(r=>r.labels.includes(label)).length).join(' · '))
  }
  const title=ticket?'团队排障工单':'网络故障摘要'
  const lead=['# TraceLoom · '+title,'',
    s.count+' 条请求，失败 '+s.errors+' 条，变慢 '+s.slow+' 条，P95 耗时 '+s.p95+' ms。',
    '','## 优先核查','',...highlights(rows,extra),'',
    '仅包含选中请求。时间按 10 ms 取整。重复请求不一定代表重试。',
    '证据编号仅适用于本次选择。','']
  if(!analysis?.compared&&!rows.some(r=>r.reference))lead.push('未加载基线，无法判定回归。','')
  if(rows.some(r=>r.candidate))lead.push('待复核 '+rows.filter(r=>r.candidate).length+' · 请先核实配对。','')
  if(ticket&&full&&analysis.compared&&analysis.missing.length)
    lead.push('仅在基线中出现的请求（'+analysis.missing.length+'）','')
  if(ticket)return [...lead,...context,'','## 交接清单','',
    '- [ ] 确认复现步骤和影响范围',
    '- [ ] 按证据编号核查服务日志',
    '- [ ] 复测并记录修复前后变化','',
    '请单独补充负责人和复测结果，勿粘贴原始日志。'].join('\n')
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
    ...rows.map((r,i)=>'- '+evidenceId(i)+' '+r.route+' '+r.parts.map(v=>v??'—').join(' / ')+' · '+(r.sizeBand??'—')))
  return [...lead,'## 请求明细','',
    '| ID | 相对时间 ms | 服务 / 路由 | 方法 | 基线状态 → 当前 | 基线耗时 → 当前 ms | 发现 |',
    '|---|---:|---|---|---|---|---|',
    ...rows.map((r,i)=>'| '+[evidenceId(i),r.start-rows[0].start,r.origin+' / '+r.route,r.method,
      (r.reference?.status??'—')+' → '+r.status,(r.reference?.ms??'—')+' → '+r.ms,(r.labels.join('、')||'—')+' '+(r.driver||'')+(r.labels.includes(r.match)?'':' '+r.match)].join(' | ')+' |'),
    '',...context,'','## 排查提示',
    '请按时间梳理故障，引用请求编号和耗时变化。区分证据和假设，不把重复请求直接判为重试。优先列出值得在本机验证的三个原因和验证步骤，不要求提供密钥或原始日志。'].join('\n')
}

function demo(base=false) {
  const sequence=[
    ['app','/',200,110],['app','/main.js',200,170],['cdn','/style.css',200,80],
    ['api','/v2/session',200,90],['api','/v2/profile/17',200,base?120:740],
    ['api','/v2/orders',base?200:401,base?180:360],['api','/v2/refresh',base?200:503,base?90:1120],
    ['cdn','/icon.png',200,60],['api','/v2/orders',base?200:401,240],
    ['api','/v2/cart',200,130],['api','/v2/summary',200,base?160:620],
    ['app','/settings',200,100]]
  if(!base) sequence.push(['api','/v2/orders',401,280])
  return {log:{version:'1.2',creator:{name:'Synthetic',version:'1'},entries:sequence.map(([site,path,status,time],i)=>({
    startedDateTime:new Date(Date.UTC(2026,4,1)+[0,120,130,260,380,410,790,880,1950,2010,2130,2220,2800][i]).toISOString(),time,
    timings:{send:0,wait:time-20,receive:20},
    request:{method:path.endsWith('refresh')?'POST':'GET',url:'https://'+site+'.example.invalid'+path+'?account=private-demo',
      headers:[{name:'X-Demo',value:'private-demo'}],cookies:[{name:'sid',value:'private-demo'}],queryString:[]},
    response:{status,headers:[],content:{text:'{"user":"private-demo"}'}},_internal:'private-demo'
  }))}}
}

function growthDemo(base=false){
  const steps=base?['catalog','cart','review']:['cart','delivery','review','catalog']
  return {log:{entries:steps.map((step,i)=>({
    startedDateTime:new Date(1760000000000+i*500).toISOString(),
    request:{method:'GET',url:'https://fixture.invalid/state'},
    response:{status:!base&&step==='cart'?503:200},time:!base&&step==='cart'?950:100,
    _traceloomOperation:step,
    _initiator:{stack:{callFrames:[{url:'https://fixture.invalid/app.js',functionName:'loadState'}]}}
  }))}}
}

function contextDemo(base=false){
  const log=demo(base).log
  const rows=log.entries
  const prefix=base?'normal':'current'
  rows[3]._requestId=prefix+'-session'
  rows[4]._requestId=prefix+'-profile'
  for(const [i,side] of [[5,base?0:1],[8,base?1:0]]){
    const url='https://app.example.invalid/'+(side?'profile':'session')+'.js'
    rows[i]._initiator={requestId:prefix+(side?'-profile':'-session'),type:'script',
      stack:{callFrames:[{url,functionName:side?'loadProfile':'loadSession'}]}}
    rows[i]._traceloomOperation='checkout'
  }
  if(!base){
    rows[12]._initiator={requestId:prefix+'-session',type:'script',
      stack:{callFrames:[{url:'https://app.example.invalid/retry.js',functionName:'retry'}]}}
    rows[12]._traceloomOperation='retry'
  }
  return {log}
}

function gqlDemo(base=false){
  const doc=demo(true)
  const e=doc.log.entries[5]
  e.request.url='https://api.example.invalid/graphql'
  e.request.method='POST'
  e.request.postData={mimeType:'application/json',text:JSON.stringify({operationName:'Orders',query:'query Orders { orders { id } }'})}
  e.response.content={mimeType:'application/json',text:JSON.stringify(base?{data:{orders:[]}}:{errors:[{message:'Synthetic timeout'}]})}
  if(!base)doc.log.entries.pop()
  return doc
}

// Feedback payloads contain only fixed choices. No access to the workbench state.
const surveyFields={
  task:['compare','diagnose','review','share','record','automation'],
  result:['done','partial','blocked'],
  obstacle:['none','import','navigation','interpretation','pairing','speed','privacy','export','other'],
  use:['demo','own-task']
}
function feedbackRecord(input){
  const record={schema:'traceloom-feedback/1',build:'0.8.0'}
  for(const [field,options] of Object.entries(surveyFields)){
    if(!options.includes(input?.[field]))throw Error('Invalid feedback choice')
    record[field]=input[field]
  }
  return record
}
function readFeedback(input){
  const clean=feedbackRecord(input)
  if(!Object.keys(clean).every(k=>input[k]===clean[k])||Object.keys(input).length!==Object.keys(clean).length)
    throw Error('Unexpected feedback record')
  return clean
}

// Render only the small, fixed Markdown subset produced by TraceLoom.
// Never interpret HTML, links or user-supplied Markdown.
function renderReport(text){
  const root=$('reader')
  root.replaceChildren()
  const add=(tag,parent,value)=>{
    const el=document.createElement(tag)
    if(value!==undefined)el.textContent=value
    parent.append(el)
    return el
  }
  let table=null,count=0
  for(const line of text.split('\n')){
    if(!line||line.startsWith('# '))continue
    if(++count>90){
      add('p',root,'阅读视图仅显示前 90 行。切换 Markdown 查看全部内容。').className='cut'
      break
    }
    if(line.startsWith('|')){
      if(line.startsWith('|---'))continue
      const cell=table?'td':'th'
      if(!table)table=add('table',add('div',root))
      const tr=add('tr',table)
      for(const v of line.slice(1,-1).split('|'))add(cell,tr,v.trim())
      continue
    }
    table=null
    if(line.startsWith('## ')){add('h4',root,line.slice(3));continue}
    const match=/^- \*\*(E\d+)\*\* · (.+)$/.exec(line)
    if(match){
      const p=add('p',root)
      p.className='evidence'
      const locate=add('button',p,match[1])
      locate.title=en?'Locate this request':'定位这条请求'
      locate.onclick=()=>{
        if(!checkedBrief())return
        const target=chosen()[Number(match[1].slice(1))-1]
        $('modal').close()
        jump('#'+(target.index+1),target)
      }
      add('span',p,match[2])
    }else add('p',root,line.replace(/^- \[ \] /,'☐ ').replace(/^- /,'• '))
  }
}
function startTour(){
  const target=state.rows.find(r=>r.status===503&&r.reference?.status===200)
  if(!target)return
  const steps=[
    ['用合成日志找出本次才出现的故障。','1 / 3　定位 503'],
    ['等待响应增加了 1030 ms。下一步将只选这条请求并隐藏路径。','2 / 3　只选并脱敏'],
    ['核对工单中的状态和耗时。预览不会发送数据。','3 / 3　预览工单']
  ]
  let step=0
  function paint(){
    $('tourNote').textContent=steps[step][0]
    $('tourAction').textContent=steps[step][1]
  }
  $('tour').hidden=false
  paint()
  $('tourClose').onclick=()=>{$('tour').hidden=true}
  $('tourAction').onclick=()=>{
    if(!sample||!state.rows.includes(target))return
    if(step===2){
      if(!masked||selected.size!==1||!selected.has(target)){step=1;paint();return}
      $('tour').hidden=true
      openBrief(true)
      return
    }
    if(step===1){
      changeSelection(new Set([target]))
      if(!masked)$('mask').click()
    }
    jump('#'+(target.index+1),target)
    step++
    paint()
    $('tourAction').focus()
  }
}

const $=id=>document.getElementById(id)
for(const [id,path] of Object.entries({
  current:'M2 8V4h7l2 3h10v3M2 10h21l-3 10H3z',
  baseline:'M3 5h14v5H3zM7 14h14v5H7z',
  config:'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  reset:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  download:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2.2M12 17v1'
})){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const p=document.createElementNS(svg.namespaceURI,'path')
  p.setAttribute('d',path)
  svg.append(p)
  $(id).prepend(svg)
}
function caption(id,text){$(id).lastChild.textContent=text}
let profile={}
let masked=false,sortKey='',direction=0
const localPaths=new WeakMap()
const routePeers=new WeakMap()
const searchable=new WeakMap(),localSearch=new WeakMap()
function containsText(row,q){
  if(/^@[A-Z]+ S\d+\/R\d+$/.test(q))return q==='@'+row.method+' '+row.origin+'/'+row.route
  if(/^[1-5]XX$/.test(q))return Math.floor(row.status/100)===Number(q[0])
  if(/^#\d+$/.test(q))return q==='#'+(row.index+1)
  if(!searchable.has(row))searchable.set(row,[row.origin,row.route,row.origin+'/'+row.route,row.method,row.status,row.protocol].join(' ').toUpperCase())
  if(searchable.get(row).includes(q))return true
  if(masked)return false
  if(!localSearch.has(row))localSearch.set(row,localPath(row).toUpperCase())
  return localSearch.get(row).includes(q)
}
function localPath(row){
  if(!localPaths.has(row)){
    const u=new URL(raw.log.entries[row.index].request.url)
    localPaths.set(row,['http:','https:'].includes(u.protocol)?u.origin+u.pathname:'—')
  }
  return localPaths.get(row)
}
function viewMode(){
  $('mask').setAttribute('aria-pressed',String(masked))
  $('mask').textContent=masked?'已脱敏 · 返回本机':'本机路径 · 切换脱敏预览'
  $('routeTitle').textContent=masked?'服务 / 路由':'本机路径'
  $('map').hidden=masked
  $('search').value=''
  const hint=masked?'搜索编号、状态或方法':'搜索路径、编号或状态'
  $('search').placeholder=document.documentElement.lang==='en'?english(hint):hint
  visible=100
}
$('mask').onclick=()=>{masked=!masked;viewMode();refreshSummary();render()}
$('resource').onchange=()=>{visible=100;render()}
for(const b of document.querySelectorAll('[data-sort]'))b.onclick=()=>{
  direction=b.dataset.sort!==sortKey?-1:direction===-1?1:direction===1?0:-1
  sortKey=b.dataset.sort
  visible=100;render()
}
$('map').onclick=()=>{
  const rows=chosen()
  popup('DO NOT SHARE · 仅限本机','对照表含主机和路径，路径可能包含账号或密钥。禁止发送给 AI 或他人。')
  const ok=document.createElement('button')
  ok.textContent='确认保存私密对照表'
  $('modal').append(ok)
  ok.onclick=()=>{
    const entries=rows.map((r,i)=>({evidence:evidenceId(i),route:r.origin+'/'+r.route,method:r.method,index:r.index+1,path:localPath(r)}))
    saveFile('DO-NOT-SHARE.local.json',JSON.stringify({warning:'DO NOT SHARE',entries},null,2))
    $('modal').close()
  }
  $('modal').addEventListener('close',()=>ok.remove(),{once:true})
}
$('copy').onclick=async()=>{
  const body=checkedBrief()
  if(!body)return
  try{await navigator.clipboard.writeText(body);$('copy').textContent='已复制'}
  catch{
    reportMode(false)
    const range=document.createRange()
    range.selectNodeContents($('body'))
    const selection=getSelection()
    selection.removeAllRanges();selection.addRange(range)
    $('copy').textContent='已选中，请按 Ctrl+C'
  }
}
let expansion=false,previousSelection=null,filtered=[]
$('strict').onclick=()=>{
  install(raw,base,sample,!expansion)
}
let raw,base,state,selected,active,filter,visible,kind,sample,version=0
const chosen=()=>state.rows.filter(r=>selected.has(r))
const signal=r=>failed(r)||r.labels.includes('变慢')||r.labels.includes('状态变化')
const line=(key,value)=>'<div class="line"><span>'+key+'</span><b>'+value+'</b></div>'
function popup(title,body,download=false) {
  $('modal').classList.toggle('report',download)
  $('body').hidden=false
  $('reader').hidden=$('reportTools').hidden=true
  $('body').toggleAttribute('data-local',title==='仅在本机查看'||title.includes('候选配对'))
  $('subject').textContent=title
  $('body').textContent=body
  $('copy').hidden=$('save').hidden=!download
  $('copy').textContent='复制 AI 摘要'
  $('modal').showModal()
}
function install(doc,baseline,isDemo,allow=false,nextProfile=profile) {
  $('loading').textContent=''
  const next=analyze(doc,baseline,{...nextProfile,allowExpansion:allow})
  profile=nextProfile
  $('tour').hidden=true
  $('tourAction').onclick=null
  expansion=allow
  if(raw!==doc)$('extra').checked=false
  if(raw===doc&&selected){
    const keep=new Set([...selected].map(r=>r.index))
    selected=new Set(next.rows.filter(r=>keep.has(r.index)))
  }else selected=new Set(next.rows)
  raw=doc;base=baseline;state=next;sample=isDemo
  previousSelection=null
  const siblings=new Map()
  for(const row of state.rows){
    const key=row.method+' '+row.origin+'/'+row.route
    if(!siblings.has(key))siblings.set(key,[])
    siblings.get(key).push(row)
  }
  for(const peers of siblings.values())peers.forEach((r,i)=>routePeers.set(r,{peers,i}))
  active=state.rows.find(r=>r.labels.includes('转为失败'))||state.rows.find(failed)||state.rows[0]
  $('mask').disabled=false;$('resource').value='';sortKey='';direction=0;viewMode()
  filter='全部';visible=100;$('search').value=''
  $('board').hidden=false;$('empty').hidden=true;$('alert').textContent=''
  $('source').textContent=(sample?'合成演示数据':'本地故障日志')+'　/　'+(base?'已对齐基线 '+base.log.entries.length+' 条':'未加载基线')+'　·　可拖入一份或两份 HAR'
  caption('baseline',base?'移除基线':'添加基线')
  $('baseline').disabled=false
  $('swap').hidden=!base
  refreshSummary()
  $('repeat').hidden=!state.groups.length
  $('groupCount').textContent='重复请求组（'+state.groups.length+'） · 对比次数、失败数和中位耗时'
  $('groupStats').textContent=state.groups.map(({method,route,before:b,after:a},i)=>
    '#'+(i+1)+'  '+method+' '+route+'　次数 '+b.count+' → '+a.count+
    '　失败 '+b.errors+' → '+a.errors+'　P50 '+b.p50+' → '+a.p50+' ms').join('\n')
  $('missing').textContent=base?'仅在基线中出现的请求（'+state.missing.length+'）':'添加正常日志作为基线'
  $('absent').textContent=state.missing.map(r=>[r.origin,r.route,r.method,r.status,r.ms+' ms'].join('   ')).join('\n')||'暂无记录'
  render()
}
function refreshSummary(){
  const s=stats(state.rows)
  const count=fn=>state.rows.filter(fn).length
  const gql=count(r=>r.protocol==='GraphQL')
  $('quality').textContent=[
    base?'已配对 '+count(r=>r.reference)+' / '+s.count+'　上下文一致 '+count(r=>r.match==='上下文一致')+'　待复核 '+count(r=>r.match==='待复核')+'　路由推断 '+count(r=>r.match==='路由推断'):'',
    gql?'GraphQL 可判读正文 '+count(r=>r.known)+' / '+gql+'　业务错误 '+count(r=>r.business):'',
    Object.keys(profile).length?'配置已启用 · OpenAPI 命中 '+count(r=>r.protocol==='OpenAPI'):''
  ].filter(Boolean).join('　｜　')
  issueLinks()
  $('guide').textContent=!base?'添加正常日志后可比较状态和耗时。':!state.rows.some(r=>r.evidence)?
    '没有操作或来源线索。可在扩展中录制两次，按相同顺序标记步骤，或用 Playwright 标记操作。':
    '已读取上下文。遇到待复核的请求，请核对两次操作后再确认。'
  const inferred=count(r=>r.match==='增量推断')
  const offered=count(r=>r.expansionCandidate&&r.candidate)
  $('strict').hidden=!base||(!expansion&&!offered)
  $('strict').textContent=(expansion?'撤销额外配对':'仅当原操作不变且最多新增一次时，额外配对 '+offered+' 条')+'（重置人工确认）'
  if(expansion)$('findings').append('　增量推断 '+inferred+' 条。若同组新增多次或操作含义有变，请恢复严格模式。')
  $('stats').innerHTML=[['总请求',s.count,''],['失败请求',s.errors,'bad'],['较基线变慢',base?s.slow:'—','slow'],['P95 耗时',s.p95+' ms','']].map(([k,v,c])=>'<div class="'+c+'">'+k+'<strong>'+v+'</strong></div>').join('')
}
// Jump to the actual record, even when it is outside the first page.
function jump(query,r,index=0){
  $('resource').value='';filter='全部';visible=100*(1+Math.floor(index/100))
  direction=0;sortKey=''
  $('search').value=query;active=r;render()
  $('rows').querySelector('.active button')?.focus({preventScroll:true})
  document.querySelector('.detail').scrollIntoView({block:'nearest'})
}
function issueLinks(){
  const groups=new Map()
  for(const r of state.rows){
    const error=failed(r),delta=r.reference?r.ms-r.reference.ms:0
    if(!error&&!r.labels.includes('变慢'))continue
    const route=masked||localPath(r)==='—'?r.origin+'/'+r.route:localPath(r).replace(/^https?:\/\//,'')
    const key=JSON.stringify([r.method,route,error?r.status:null,!!r.business])
    const g=groups.get(key)
    if(!g)groups.set(key,{route,error,r,delta,n:1})
    else{
      g.n++
      const onset=Number(r.labels.includes('转为失败'))-Number(g.r.labels.includes('转为失败'))
      if(onset>0||(!onset&&delta>g.delta)){g.delta=delta;g.r=r}
    }
  }
  const items=[...groups.values()].sort((a,b)=>Number(b.r.labels.includes('转为失败'))-Number(a.r.labels.includes('转为失败'))||Number(b.error)-Number(a.error)||
    (a.error?b.n-a.n:0)||b.delta-a.delta)
  const panel=$('findings')
  panel.replaceChildren()
  let shown=0
  function more(){
    for(const {r,n,route,error,delta} of items.slice(shown,shown?shown+20:3)){
      const b=document.createElement('button')
      const path=document.createElement('span')
      if(!masked)path.dataset.local='true'
      path.textContent=r.method+' '+route
      path.title=path.textContent
      const flag=document.createElement('strong')
      flag.className=error?'bad':'slow'
      flag.textContent=error?(r.business?'GraphQL ': '')+r.status+' × '+n+(r.labels.includes('变慢')?' +'+delta+' ms':''):'+'+delta+' ms'
      b.append(flag,path)
      b.onclick=()=>jump('#'+(r.index+1),r)
      panel.append(b)
      shown++
    }
    if(shown<items.length){
      const next=document.createElement('button')
      next.textContent='更多异常 +'+(items.length-shown)
      next.onclick=()=>{next.remove();more()}
      panel.append(next)
    }
  }
  more()
}
function matches() {
  const q=$('search').value.trim().toUpperCase()
  const mode=$('resource').value
  const rows=state.rows.filter(r=>(!mode||(mode==='hide'?r.resource!=='static':
    mode==='GraphQL'?r.protocol==='GraphQL':mode==='OPTIONS'?r.method==='OPTIONS':r.resource===mode))&&
    (!q||containsText(r,q)))
  if(direction)rows.sort((a,b)=>{
    if(sortKey!=='delta')return direction*(a[sortKey]-b[sortKey])
    if(!a.reference||!b.reference)return Number(!!b.reference)-Number(!!a.reference)
    return direction*((a.ms-a.reference.ms)-(b.ms-b.reference.ms))
  })
  return rows
}
function changeSelection(next){
  if(next.size===selected.size&&[...next].every(r=>selected.has(r)))return
  previousSelection=selected
  selected=next
  syncChecks()
}
function syncChecks(){
  $('rows').querySelectorAll('input').forEach((box,i)=>box.checked=selected.has(filtered[visible-100+i]))
  audit()
}
function audit() {
  const inside=filtered.reduce((n,r)=>n+Number(selected.has(r)),0)
  const outside=selected.size-inside
  $('allFiltered').disabled=$('only').disabled=!filtered.length
  $('allFiltered').checked=inside>0&&inside===filtered.length
  $('allFiltered').indeterminate=inside>0&&inside<filtered.length
  $('exclude').disabled=!inside
  $('select').disabled=inside===filtered.length
  $('undo').disabled=!previousSelection
  $('scope').textContent='匹配 '+filtered.length+' · 已选请求 '+selected.size
  $('outside').hidden=!outside
  $('outside').textContent=outside?'导出还包含筛选外的请求 '+outside:''
  const s={count:selected.size,removed:[0,0,0,0]}
  for(const r of selected)r.removed.forEach((v,i)=>s.removed[i]+=v)
  $('audit').innerHTML=line('已选请求',s.count+' / '+state.rows.length)+
    ['移除请求及响应头','移除 Cookie 项','移除查询参数','移除正文块'].map((k,i)=>line(k,s.removed[i])).join('')
  $('ticket').disabled=$('map').disabled=$('preview').disabled=$('download').disabled=!s.count
}
function phaseDetail(r){
  const before=split(r.reference&&base.log.creator?.name!=='TraceLoom'
    ?base.log.entries[r.reference.index].timings:null)
  const names=Object.values(phases)
  const peak=Math.max(1,...r.parts,...before)
  if(!r.parts.some(x=>x!==null)&&!before.some(x=>x!==null))return
  const panel=document.createElement('div')
  panel.className='timing'
  const cell=(text,cls='')=>{
    const span=document.createElement('span')
    span.textContent=text;span.className=cls;panel.append(span)
    return span
  }
  for(const heading of ['分段耗时','ms','基线','当前','变化'])cell(heading,'dim')
  r.parts.forEach((now,i)=>{
    const was=before[i]
    if(now===null&&was===null)return
    const delta=now===null||was===null?null:now-was
    cell(names[i])
    const track=cell('','pairBars')
    for(const v of [was,now]){
      const bar=document.createElement('i')
      bar.style.width=(v||0)/peak*100+'%'
      track.append(bar)
    }
    cell(was??'—');cell(now??'—')
    cell(delta===null?'—':(delta>0?'+':'')+delta,delta>0?'slow':delta<0?'faster':'')
  })
  $('detail').querySelector('p:not([data-local])').before(panel)
}
function detail() {
  const r=active
  $('ordinal').textContent=r?'#'+(r.index+1):''
  if(!r){$('detail').textContent='没有符合条件的请求';return}
  const b=r.reference
  $('detail').innerHTML='<h2>'+r.method+' '+r.origin+' / '+r.route+'</h2>'+
    line('状态码',(b?b.status+' → ':'')+r.status)+line('耗时',(b?b.ms+' → ':'')+r.ms+' ms')+
    (r.evidence?line('可用线索',['步骤','来源','调用栈','父请求'].filter((_,i)=>r.evidence&(1<<i)).join(' · ')):'')+(b?line('基线 → 当前序号',(b.index+1)+' → '+(r.index+1)):'')+line('协议 / 匹配',r.protocol+' · '+r.match)+line('相对开始时间','+'+r.start+' ms')+'<p>'+(r.labels.join(' · ')||'未触发异常规则')+
    (r.driver?'<br>分段最大增幅　'+r.driver:'')+'</p><button id="local">仅本地查看原路径</button>'
  if(!masked){
    const label=document.createElement('p')
    label.dataset.local='true'
    label.textContent=localPath(r)
    $('detail').querySelector('h2').after(label)
  }
  phaseDetail(r)
  const {peers,i}=routePeers.get(r)
  if(peers.length>1){
    const nav=document.createElement('div')
    nav.className='peers'
    const group=document.createElement('button')
    group.textContent='同路由 '+(i+1)+' / '+peers.length
    group.onclick=()=>jump('@'+r.method+' '+r.origin+'/'+r.route,r,i)
    nav.append(group)
    for(const [title,next] of [['上一条',peers[i-1]],['下一条',peers[i+1]]]){
      const b=document.createElement('button')
      b.textContent=title
      b.disabled=!next
      if(next)b.onclick=()=>jump('#'+(next.index+1),next)
      nav.append(b)
    }
    $('detail').append(nav)
  }
  const hint=r.method==='OPTIONS'&&failed(r)?'检查预检响应允许的来源、方法和请求头。仅凭 OPTIONS 无法确认跨域故障。':
    r.business?'检查 GraphQL 返回的错误项，HTTP 成功仍可能有业务错误。':
    r.status===0?'未收到有效状态码。检查取消、断网和浏览器控制台。':
    r.status===401?'检查登录是否过期，以及刷新请求是否成功。':
    r.status===403?'核对当前账号权限和服务端访问策略。':
    r.status===404?'检查部署路径、接口版本和资源是否存在。':
    r.status===429?'检查请求频率和服务端建议的重试间隔。':
    r.status===504?'核对网关超时设置及上游服务在同一时段的响应耗时。':
    r.status>=500?'对照服务端日志，检查同一时段的上游依赖。':
    r.protocol==='GraphQL'&&!r.known?'未读取到可判读的 GraphQL 正文，无法判断业务是否成功。':
    r.labels.includes('变慢')?'先对比各阶段耗时，再复测以排除偶发波动。':''
  if(hint){
    const note=document.createElement('p')
    note.className='hint';note.textContent=hint
    $('local').before(note)
  }
  $('local').hidden=masked
  $('local').onclick=()=>{
    const u=new URL(raw.log.entries[r.index].request.url)
    popup('仅在本机查看','请勿将此窗口截图外发。查询参数和用户信息已省略。\n\n'+(u.origin==='null'?'非标准来源，已隐藏':u.origin+u.pathname))
  }
  if(r.candidate&&!masked){
    const button=document.createElement('button')
    button.textContent='核对两次请求'
    button.style.marginLeft='5px'
    $('detail').append(button)
    button.onclick=()=>{
      const context=(doc,item)=>{
        const entry=doc.log.entries[item.index]
        const url=new URL(entry.request.url)
        return ['记录序号 '+(item.index+1),entry.startedDateTime,url.origin==='null'?'隐藏来源':url.origin+url.pathname,
          item.method+'　'+item.status+'　'+item.ms+' ms'].join('\n')
      }
      popup('候选配对 · 仅本机可见','同组存在歧义。请结合操作顺序核实，无法确认时直接关闭。\n\n基线\n'+context(base,r.candidate)+'\n\n当前\n'+context(raw,r))
      const accept=document.createElement('button')
      accept.className='primary'
      accept.textContent='确认属于同一次操作'
      $('modal').append(accept)
      accept.onclick=()=>{confirmPair(r);$('modal').close();refreshSummary();render()}
      $('modal').addEventListener('close',()=>accept.remove(),{once:true})
    }
  }
}
function render() {
  for(const b of document.querySelectorAll('[data-sort]'))
    b.parentElement.setAttribute('aria-sort',b.dataset.sort!==sortKey||!direction?'none':direction<0?'descending':'ascending')
  const subset=matches()
  const counts=new Map([['全部',subset.length]])
  for(const r of subset){
    for(const k of r.labels)counts.set(k,(counts.get(k)||0)+1)
    if(!r.labels.includes(r.match))counts.set(r.match,(counts.get(r.match)||0)+1)
  }
  const accepts=(r,label)=>label==='全部'||r.labels.includes(label)||label===r.match
  $('outcomes').hidden=!base
  $('outcomes').replaceChildren()
  if(base){
    const title=document.createElement('span')
    title.textContent='配对结果变化'
    $('outcomes').append(title)
    for(const label of transitions){
      const b=document.createElement('button')
      b.textContent=label+' '+(counts.get(label)||0)
      b.disabled=!counts.has(label)&&filter!==label
      b.setAttribute('aria-pressed',String(filter===label))
      b.onclick=()=>{filter=filter===label?'全部':label;visible=100;render()}
      $('outcomes').append(b)
    }
  }
  $('filters').replaceChildren()
  for(const label of ['全部','失败','变慢','业务错误','待复核','状态变化','重复','新增',...(expansion?['增量推断']:[])]) {
    const b=document.createElement('button')
    b.textContent=label+' '+(counts.get(label)||0);b.className=filter===label?'on':''
    b.setAttribute('aria-pressed',String(filter===label))
    b.onclick=()=>{filter=label;visible=100;render();$('filters').querySelector('.on').focus({preventScroll:true})}
    $('filters').append(b)
  }
  const list=filtered=subset.filter(r=>accepts(r,filter))
  $('noResults').hidden=!!list.length
  $('clearFilters').hidden=filter==='全部'&&!$('resource').value&&!$('search').value
  visible=Math.min(visible,Math.max(1,Math.ceil(list.length/100))*100)
  const pageRows=list.slice(visible-100,visible)
  document.querySelector('.scroll').scrollTop=0
  if(!pageRows.includes(active))active=pageRows[0]
  const end=state.rows.reduce((max,r)=>Math.max(max,r.start+Math.max(r.ms,r.reference?.ms??0)),1)
  $('scale').replaceChildren(...Array.from({length:5},(_,i)=>{
    const t=document.createElement('span')
    t.textContent=end>=1000?+(end*i/4000).toFixed(2)+' s':Math.round(end*i/4)+' ms'
    return t
  }))
  $('rows').replaceChildren()
  for(const r of pageRows) {
    const tr=document.createElement('tr')
    const slow=r.labels.includes('变慢')
    tr.className=(failed(r)?'error':slow?'late':'')+(r===active?' active':'')
    const delta=r.reference?r.ms-r.reference.ms:null
    const diff=delta===null?'—':(delta>0?'+':'')+delta+' ms'
    tr.innerHTML='<td><input type="checkbox" aria-label="选择第 '+(r.index+1)+' 条"></td><td><button>'+r.origin+' / '+r.route+'</button></td><td>'+r.method+'</td><td class="'+(failed(r)?'bad':'')+'">'+r.status+'</td><td><i></i></td><td class="'+(slow?'slow':'')+'">'+diff+'</td><td class="'+(slow?'slow':'')+'">'+r.ms+' ms</td>'
    if(!masked){
      const button=tr.querySelector('button')
      button.dataset.local='true'
      const u=new URL(raw.log.entries[r.index].request.url)
      button.textContent=localPath(r)==='—'?'—':u.pathname
      button.title=localPath(r)
    }
    const bar=tr.querySelector('i')
    // Anchor both durations at the current request start, not the baseline timestamp.
    const track=bar.parentElement
    track.title='当前开始 +'+r.start+' ms，耗时 '+r.ms+' ms'+(r.reference?'，基线耗时 '+r.reference.ms+' ms（起点对齐）':'')
    if(r.reference){
      const ref=document.createElement('em')
      ref.style.width=r.reference.ms/end*100+'%'
      track.prepend(ref)
    }
    track.style.setProperty('--offset',r.start/end*100+'%')
    bar.style.width=r.ms/end*100+'%'
    const box=tr.querySelector('input')
    box.checked=selected.has(r)
    box.onchange=()=>{
      const next=new Set(selected)
      if(box.checked)next.add(r);else next.delete(r)
      changeSelection(next)
    }
    tr.onclick=e=>{
      if(e.target===box)return
      active=r
      $('rows').querySelector('.active')?.classList.remove('active')
      tr.classList.add('active');detail()
    }
    $('rows').append(tr)
  }
  $('more').textContent=''
  if(list.length>100){
    const pages=Math.ceil(list.length/100)
    const go=(label,page)=>{
      const b=document.createElement('button')
      b.textContent=label;b.disabled=page<1||page>pages||page===visible/100
      b.onclick=()=>{visible=page*100;render();$('rows').querySelector('button')?.focus()}
      $('more').append(b)
    }
    go('首页',1);go('上一页',visible/100-1)
    $('more').append(' '+(visible-99)+'–'+Math.min(visible,list.length)+' / '+list.length+' ')
    go('下一页',visible/100+1);go('末页',pages)
  }
  detail();audit()
}
function pick(type){kind=type;$('file').value='';$('file').click()}
async function openFile(file,type,second=null) {
  if(!file)return
  const id=++version
  try {
    ensure(file.size<=limit&&(!second||second.size<=limit),'文件超过 32 MiB，请先缩短录制时间。')
    const large=file.size+(second?.size||0)>=1024*1024
    const progress=async (zh,englishText)=>{
      if(!large||id!==version)return
      $('loading').textContent=en?englishText:zh
      await new Promise(resolve=>setTimeout(resolve,30))
    }
    await progress('正在读取文件…','Reading file…')
    const input=await file.text()
    if(id!==version)return
    await progress('正在解析 JSON…','Parsing JSON…')
    if(id!==version)return
    const doc=parse(input)
    const normal=second?parse(await second.text()):null
    if(id!==version)return
    if(second||type==='base')ensure((second?normal:doc)?.log,'请选择有效的基线 HAR。')
    await progress('正在分析请求…','Analyzing requests…')
    if(id!==version)return
    if(type==='config'){
      if(!doc||Array.isArray(doc)||typeof doc!=='object'||!['paths','services','queryKeys'].some(k=>Object.hasOwn(doc,k)))throw Error('请选择 OpenAPI 或 TraceLoom 项目 JSON。')
      configure(doc)
      if(raw)install(raw,base,sample,false,doc)
      else profile=doc
      caption('config','移除项目配置')
    }else if(type==='check')popup('验证通过',verify(doc)+' 条记录符合 TraceLoom 导出结构。仍需人工判断业务敏感性。')
    else if(type==='base'){
      ensure(!sample,'请先导入自己的故障日志，再添加基线。')
      install(raw,doc,false)
    }
    else install(doc,normal,false)
  }catch(e){if(id===version)$('alert').textContent='操作失败，之前的数据保持不变。'+e.message}
  finally{if(id===version)$('loading').textContent=''}
}
$('file').onchange=e=>openFile(e.target.files[0],kind)
document.ondragover=e=>e.preventDefault()
function chooseRoles(first,second){
  // No raw filenames in masked view, screenshots or reports.
  popup('指定故障日志','两份文件中哪份是故障日志？另一份将用作正常基线。')
  for(const [i,file] of [first,second].entries()){
    const b=document.createElement('button')
    b.className='roleChoice'
    b.textContent='#'+(i+1)+' · '+file.size+' B'
    if(!masked){
      const name=document.createElement('bdi')
      name.dataset.local='true';name.textContent=file.name
      b.append('  ',name)
    }
    $('modal').append(b)
    b.onclick=()=>{
      $('modal').close()
      openFile(file,'current',i?first:second)
    }
    $('modal').addEventListener('close',()=>b.remove(),{once:true})
  }
}
document.ondrop=e=>{
  e.preventDefault()
  if($('modal').open)return
  const files=e.dataTransfer.files
  if(files.length===2){version++;$('loading').textContent='';chooseRoles(...files)}
  else if(files.length>2)$('alert').textContent='请一次拖入一份或两份 HAR。'
  else openFile(files[0],'current')
}
$('swap').onclick=()=>{
  version++;$('loading').textContent=''
  popup('互换基线与故障','互换后将重新分析，重置筛选、选择和人工确认。')
  const confirm=document.createElement('button')
  confirm.className='primary';confirm.textContent='确认互换'
  $('modal').append(confirm)
  confirm.onclick=()=>{
    $('modal').close()
    version++
    install(base,raw,sample)
  }
  $('modal').addEventListener('close',()=>confirm.remove(),{once:true})
}
$('config').onclick=()=>{
  if(!Object.keys(profile).length)return pick('config')
  profile={};caption('config','导入项目配置')
  if(raw)install(raw,base,sample)
}
$('current').onclick=()=>pick('current')
$('baseline').onclick=()=>{if(base){version++;install(raw,null,sample)}else pick('base')}
$('check').onclick=()=>pick('check')
$('rows').onkeydown=e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  const tr=e.target.closest('tr')
  if(!tr)return
  e.preventDefault()
  const next=e.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling
  if(!next)return
  const target=next.querySelector('button')
  target.focus({preventScroll:true});target.click()
  target.scrollIntoView({block:'nearest',inline:'nearest'})
}
document.addEventListener('keydown',event=>{
  if(!state||$('modal').open||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return
  if(event.key==='Escape'&&event.target===$('search')){
    event.preventDefault()
    $('clearFilters').click()
    return
  }
  if(event.key==='/'&&!event.target.closest('input,select,textarea,[contenteditable]')){
    event.preventDefault()
    $('search').focus();$('search').select()
  }
})
$('search').oninput=()=>{visible=100;render()}
$('clearFilters').onclick=()=>{
  filter='全部';$('resource').value='';$('search').value='';visible=100;render()
}
$('only').onclick=()=>changeSelection(new Set(filtered))
$('select').onclick=()=>changeSelection(new Set([...selected,...filtered]))
$('exclude').onclick=()=>{
  const next=new Set(selected)
  for(const r of filtered)next.delete(r)
  changeSelection(next)
}
$('allFiltered').onchange=()=>$($('allFiltered').checked?'select':'exclude').click()
$('undo').onclick=()=>{selected=previousSelection;previousSelection=null;syncChecks()}
$('focus').onclick=()=>{
  const set=new Set(state.rows.filter((r,i,a)=>signal(r)||(i&&signal(a[i-1]))||(a[i+1]&&signal(a[i+1]))))
  if(!set.size)return popup('没有异常请求','未找到失败、状态变化或明显变慢的请求，已保留原选择。')
  changeSelection(set)
}
function saveFile(name,text) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
$('download').onclick=()=>{
  try{saveFile('trace.clean.har',JSON.stringify(project(chosen(),$('extra').checked),null,2))}
  catch{$('alert').textContent='结构校验失败，已停止导出。'}
}
let ticketMode=false
function briefText(){
  const expected=markdown(chosen(),state,$('extra').checked,ticketMode)
  return en?english(expected):expected
}
function reportMode(read){
  $('reader').hidden=!read
  $('body').hidden=read
  $('readView').setAttribute('aria-pressed',String(read))
  $('rawView').setAttribute('aria-pressed',String(!read))
}
$('readView').onclick=()=>reportMode(true)
$('rawView').onclick=()=>reportMode(false)
function openBrief(ticket){
  ticketMode=ticket
  const text=briefText()
  popup(ticket?'团队排障工单':'脱敏摘要 · 导出预览',text,true)
  $('copy').textContent=ticket?'复制工单':'复制 AI 摘要'
  $('reportTools').hidden=false
  $('reportScope').textContent='已选请求 '+selected.size+' / '+state.rows.length
  renderReport(text)
  reportMode(true)
  $('body').scrollTop=$('reader').scrollTop=0
}
$('ticket').onclick=()=>openBrief(true)
$('preview').onclick=()=>openBrief(false)
function checkedBrief(){
  const text=briefText()
  if(text===$('body').textContent)return text
  $('modal').close()
  $('alert').textContent=en?'Selection changed. Reopen the brief.':'选择已更改，请重新预览。'
}
$('save').onclick=()=>{
  const text=checkedBrief()
  if(text)saveFile(ticketMode?'trace-ticket.md':'trace.md',text)
}
$('modal').onclose=()=>{
  if($('modal').open)return
  $('reader').replaceChildren()
  $('reportScope').textContent=''
  $('body').textContent='';$('body').removeAttribute('data-local')}
$('reset').onclick=()=>{
  $('loading').textContent='';$('mask').disabled=true;$('guide').textContent='';$('extra').checked=false
  $('tour').hidden=true
  $('tourAction').onclick=null
  expansion=false;previousSelection=null;filtered=[]
  $('swap').hidden=true;$('allFiltered').checked=$('allFiltered').indeterminate=false
  version++;profile={};caption('config','导入项目配置');raw=base=state=active=selected=null
  $('ordinal').textContent='';$('scale').replaceChildren()
  $('board').hidden=true;$('empty').hidden=false;$('baseline').disabled=true
  caption('baseline','添加基线')
  $('source').textContent='等待导入';$('alert').textContent=''
  $('file').value='';$('search').value='';$('routeTitle').textContent='—';$('mask').textContent='脱敏预览'
  for(const id of ['stats','rows','detail','absent','audit','filters','outcomes','more','findings','quality','scope','outside','groupCount','groupStats'])$(id).replaceChildren()
}
$('help').onclick=()=>popup('从录制到分享',en?'Drop two HARs and choose the incident, or open one and add a baseline. Use ↑ and ↓ on a row. Press / to search (5xx, #7) and Esc in search to reset filters. Same route groups by method and route, not by retry. Search by path or ID. Local paths may contain private data. Use Mask for sharing before taking screenshots.\n\nUse matching step markers for both recordings. Compare ambiguous pairs in local view. A slower call takes at least 1.5× as long and adds at least 200 ms.\n\nFilters do not change selection. Use Only filtered to export just the matches. Review the AI brief before copying. Full selection includes missing calls and group statistics. Never share your private path map or original HAR. Structural verification cannot prove anonymity.':[
  '1　打开浏览器开发者工具的 Network（网络），复现故障后导出 HAR。优先使用浏览器自带的脱敏导出。',
  '2　拖入两份 HAR 后指定故障日志，或先导入故障日志，再添加正常基线。聚焦路径后按 ↑ ↓ 浏览。按 / 搜索（如 5xx、#7），在搜索框按 Esc 清除筛选。同路由按方法和路由分组，不能证明是重试。更换故障日志会重置基线和选择。优先匹配相同路径、分页和操作特征。可导入 OpenAPI JSON 或项目配置。标记待复核的配对需要人工检查。',
  '在请求乱序演示中，基线第 9 条对应当前第 6 条。点击记录查看线索类别。手动步骤请在每次操作前标记，两个录制流程要保持一致。',
  '3　红色表示状态 0 或 ≥400。橙色表示较基线增加至少 200 ms 且达到 1.5 倍。重复出现不代表一定重试。所有耗时取整到 10 ms。',
  '4　勾选需要分享的请求。筛选只改变视图。点击「只选筛选结果」可限定导出范围。摘要包含选中请求的基线对比，HAR 仅含选中故障请求的合成记录。原始路径、头部和正文均不写入。',
  '5　本机模式会显示真实路径，截图前切换脱敏预览。只在全选时附缺失请求与分组统计。对照表禁止分享。发布前人工复核。结构验证不能证明匿名性。请勿上传原始文件。'
].join('\n\n'))
$('ctxDemo').onclick=()=>{version++;install(contextDemo(),contextDemo(true),true)}
$('growthDemo').onclick=()=>{version++;install(growthDemo(),growthDemo(true),true)}
$('demo').onclick=()=>{version++;install(demo(),demo(true),true);startTour()}
$('gqlDemo').onclick=()=>{version++;install(gqlDemo(),gqlDemo(true),true)}
$('demo').click()

// Presentation only. Keep matching labels stable in the data model.
const phrases={
 '团队工单':'Team ticket','团队排障工单':'Incident ticket','复制工单':'Copy ticket','阅读视图':'Read','优先核查':'Check first','请求明细':'Request details',
 '阅读视图仅显示前 90 行。切换 Markdown 查看全部内容。':'Preview limited to 90 lines. Open Markdown for the full report.',
 '未发现明确异常，仍需核对采集范围。':'No clear issue found. Check capture coverage.',
 '其余异常组':'Other issue groups','证据编号仅适用于本次选择。':'Evidence IDs apply only to this selection.',
 '未加载基线，无法判定回归。':'No baseline. Regressions cannot be assessed.',
 '请先核实配对。':'Verify the pairs first.','交接清单':'Handoff checklist',
 '确认复现步骤和影响范围':'Confirm reproduction steps and impact',
 '按证据编号核查服务日志':'Check service logs against evidence IDs',
 '复测并记录修复前后变化':'Retest and record the before and after results',
 '请单独补充负责人和复测结果，勿粘贴原始日志。':'Add an owner and retest results separately. Never paste raw logs.',
 '首次体验':'Quick tour','收起':'Dismiss','用合成日志找出本次才出现的故障。':'Find a new failure in a sample capture.',
 '定位 503':'Find 503','只选并脱敏':'Select and mask','预览工单':'Preview ticket',
 '等待响应增加了 1030 ms。下一步将只选这条请求并隐藏路径。':'Wait increased by 1030 ms. Next, select only this request and hide paths.',
 '核对工单中的状态和耗时。预览不会发送数据。':'Check status and duration in the ticket. Preview sends nothing.',
 '反馈':'Feedback','配对结果变化':'Paired outcomes','转为失败':'New failures','已恢复':'Recovered','持续失败':'Failed in both','结果未明':'Unknown','同路由':'Same route','上一条':'Previous call','下一条':'Next call',
 '检查预检响应允许的来源、方法和请求头。仅凭 OPTIONS 无法确认跨域故障。':'Check allowed origins, methods and headers. OPTIONS alone does not prove a CORS failure.',
 '检查部署路径、接口版本和资源是否存在。':'Check the deployed path, API version and resource.',
 '核对网关超时设置及上游服务在同一时段的响应耗时。':'Compare the gateway timeout with upstream response times.',
 '未读取到可判读的 GraphQL 正文，无法判断业务是否成功。':'No readable GraphQL reply. Application success is unknown.',
 '首页':'First','上一页':'Previous','下一页':'Next','末页':'Last',
 '互换基线与故障':'Swap logs','确认互换':'Swap and reset','互换后将重新分析，重置筛选、选择和人工确认。':'Reanalyze with the roles reversed. Filters, selections and manual confirmations will reset.',
 '指定故障日志':'Choose the incident','两份文件中哪份是故障日志？另一份将用作正常基线。':'Choose the incident file. The other file will be the healthy baseline.',
 '对比需要两份原始 HAR。脱敏编号仅在单次分析中有效。':'Use two original HAR files. Masked IDs apply to one analysis only.',
 '请先导入自己的故障日志，再添加基线。':'Open your own incident capture before adding a baseline.',
 '请一次拖入一份或两份 HAR。':'Drop one or two HAR files at a time.','请选择有效的基线 HAR。':'Choose a valid baseline HAR.',
 '变化':'Change','清除筛选':'Clear filters','只选筛选结果':'Only filtered','加选':'Include','排除':'Exclude','撤销选择':'Undo selection','导出还包含筛选外的请求 ':'Also selected outside filters: ',
 '检查 GraphQL 返回的错误项，HTTP 成功仍可能有业务错误。':'Check the GraphQL errors array even when HTTP succeeded.',
 '未收到有效状态码。检查取消、断网和浏览器控制台。':'No HTTP status. Check for cancellation, connectivity or console errors.',
 '检查登录是否过期，以及刷新请求是否成功。':'Check session expiry and whether the refresh request succeeded.',
 '核对当前账号权限和服务端访问策略。':'Check account permissions and server access policies.',
 '检查请求频率和服务端建议的重试间隔。':'Check the request rate and server retry interval.',
 '对照服务端日志，检查同一时段的上游依赖。':'Check server logs and upstream services at the same time.',
 '先对比各阶段耗时，再复测以排除偶发波动。':'Compare phases and repeat the test to rule out transient delays.',

 '脱敏预览':'Mask for sharing',' 条请求，失败 ':' requests, failed ',' 条，变慢 ':' requests, slower ',' 条，P95 ':' requests, P95 ',' 条已完成的 HTTP 请求':' completed HTTP requests',' 条记录符合 TraceLoom 导出结构。仍需人工判断业务敏感性。':' entries conform to the export schema. Check for sensitive patterns before sharing.',
 '操作失败，之前的数据保持不变。':'Import failed. Previous data retained. ','无法解析 JSON，请使用浏览器导出的 HAR 文件。':'Invalid JSON. Use a HAR from your browser.','文件超过 32 MiB，请先缩短录制时间。':'File exceeds 32 MiB. Record a shorter session.','需要包含 1 至 20000 条请求的 HAR。':'Expected a HAR with 1–20,000 entries.','导出结构校验失败':'Export schema check failed','请选择 OpenAPI 或 TraceLoom 项目 JSON。':'Select OpenAPI or TraceLoom project JSON.','结构校验失败，已停止导出。':'Schema mismatch. Export stopped.',
 '没有异常请求':'No anomalies','未找到失败、状态变化或明显变慢的请求，已保留原选择。':'No failures, status changes or slowdowns. Selection unchanged.',
 '网络故障工作台':'Network inspector','本地离线':'Local only','使用说明':'Help','清空':'Clear',
 '导入故障 HAR':'Open HAR','添加基线':'Add baseline','移除基线':'Remove baseline','导入项目配置':'Project settings','移除项目配置':'Remove settings',
 '会话失效与重试':'Session retries','请求乱序':'Reordered calls','步骤增加':'Extra step','GraphQL 200 暗错':'GraphQL 200 error',
 '本机路径 · 切换脱敏预览':'Local paths · Mask for sharing','已脱敏 · 返回本机':'Masked · Show local paths','服务 / 路由':'Service / Route','本机路径':'Local path',
 '合成演示数据':'Sample data','本地故障日志':'Local log','已对齐基线':'Baseline','未加载基线':'No baseline','可拖入一份或两份 HAR':'Drop one or two HARs','更多异常':'More issues',
 '总请求':'Requests','失败请求':'Failed','较基线变慢':'Slower','耗时变化':'Delta','耗时增加':'slower by','耗时':'Time','返回':'returned',
 '，可比分段中增幅最大的是':', largest increase in ','等待响应':'Wait','接收':'Receive','发送':'Send','排队':'Queue','连接':'Connect',
 '重复请求组':'Repeated calls','对比次数、失败数和中位耗时':'Counts, errors and median time','次数':'Count','仅在基线中出现的请求':'Baseline only',
 '添加正常日志作为基线':'Add a healthy log as baseline','暂无记录':'No entries','全部':'All','失败':'Failed','变慢':'Slower','业务错误':'App errors','待复核':'Review','状态变化':'Changed','重复':'Repeated','新增':'New','增量推断':'Extra matches',
 '所有资源':'All types','隐藏静态资源':'Hide static','基线时长':'Baseline','当前':'Current','全选筛选结果':'Select filtered','排除筛选结果':'Exclude filtered','只选异常及相邻请求':'Issues + neighbors',
 '选择第 ':'Select #','选':'Use','方法':'Method','状态码':'Status','状态':'Status','请求详情':'Request details','协议 / 匹配':'Protocol / match','相对开始时间':'Start offset','可用线索':'Evidence','步骤':'Step','来源':'Source','调用栈':'Stack','父请求':'Parent','基线 → 当前序号':'Baseline → current #',
 '未触发异常规则':'No issue detected','分段最大增幅':'Largest increase','仅本地查看原路径':'View path','核对两次请求':'Review pair','确认属于同一次操作':'Confirm same action',
 '分享前检查':'Before sharing','已选请求':'Selected','移除请求及响应头':'Headers removed','移除 Cookie 项':'Cookies removed','移除查询参数':'Query fields removed','移除正文块':'Bodies removed',
 '分享文件不含原始路径、头部和正文。时序与行为仍可能识别业务。':'Shared files omit paths, headers and bodies. Timing and behavior can still identify a service.',
 '附分段耗时和响应大小档位':'Include phases and size bands','预览 AI 摘要':'AI brief','导出脱敏 HAR':'Export masked HAR','保存本机路径对照表 · 勿分享':'Save private path map · Do not share',
 '已配对':'Paired','上下文一致':'Context match','路由推断':'Route hint','特征一致':'Exact features','人工确认':'Confirmed','匹配':'Matches','筛选不影响导出范围':'Filters do not change export selection',
 '没有操作或来源线索。可在扩展中录制两次，按相同顺序标记步骤，或用 Playwright 标记操作。':'No context found. Mark steps in the same order in both recordings using the extension or Playwright.',
 '已读取上下文。遇到待复核的请求，请核对两次操作后再确认。':'Context found. Review ambiguous pairs before confirming.',
 '添加正常日志后可比较状态和耗时。':'Add a healthy log to compare status and timing.',
 '数据仅在当前页面处理':'Processed on this page only','验证已导出的 HAR':'Verify exported HAR','关闭':'Close','下载 Markdown':'Save Markdown','复制 AI 摘要':'Copy AI brief','已复制':'Copied','已选中，请按 Ctrl+C':'Press Ctrl+C to copy',
 '脱敏摘要 · 导出预览':'Masked report preview','网络故障摘要':'Network incident report','仅包含选中请求。时间按 10 ms 取整。重复请求不一定代表重试。':'Selected requests only. Times rounded to 10 ms. Repeated requests are not necessarily retries.',
 '排查提示':'Investigation prompt','请按时间梳理故障，引用请求编号和耗时变化。区分证据和假设，不把重复请求直接判为重试。优先列出值得在本机验证的三个原因和验证步骤，不要求提供密钥或原始日志。':'Reconstruct the incident using route IDs and timing differences. Separate evidence from hypotheses. Repetition alone is not proof of retries. Suggest three likely causes and local checks. Do not request secrets or raw logs.',
 '相对时间':'Offset','基线':'Baseline','发现':'Findings','分段耗时':'Phases','请求':'requests','（':' (','）':')','，':', ','。':'. ',' 共 ':' × ',' 次':'',' 条':'',
 '撤销额外配对':'Undo extra pairs','仅当原操作不变且最多新增一次时，额外配对 ':'Only if old calls are unchanged and at most one was added, pair ','重置人工确认':'resets manual pairs','若同组新增多次或操作含义有变，请恢复严格模式。':'Undo if actions changed or multiple calls were added.',
 '没有符合条件的请求':'No matching requests','再显示 100 条':'Show 100 more','等待导入':'Ready','将故障 HAR 拖入此处，或点击上方导入。单份最大 32 MiB。':'Drop a HAR here or use Open HAR. 32 MiB maximum.',
 '配置已启用 · OpenAPI 命中':'Settings active · OpenAPI matches','可判读正文':'readable bodies','验证通过':'Verified','条记录符合 TraceLoom 导出结构。仍需人工判断业务敏感性。':'entries follow the export schema. Check for sensitive patterns before sharing.',
 '仅限本机':'Private','确认保存私密对照表':'Save private map','对照表含主机和路径，路径可能包含账号或密钥。禁止发送给 AI 或他人。':'Host and path may contain identifiers or secrets. Never share this file with anyone or an AI.',
 '仅在本机查看':'Private view','请勿将此窗口截图外发。查询参数和用户信息已省略。':'Do not share this view. Query and user info omitted.',
 '候选配对 · 仅本机可见':'Private pair review','同组存在歧义。请结合操作顺序核实，无法确认时直接关闭。':'Check the sequence of actions. Close if uncertain.','记录序号':'Record #',
 'DevTools 采集':'DevTools capture','正常基线':'Healthy baseline','故障日志':'Incident','开始录制':'Start recording','标记第 1 步':'Mark step 1','读取 Network 快照':'Network snapshot','取消并丢弃暂存':'Discard recording','等待手动录制':'Ready to record',
 '在两次录制中按相同顺序标记每步，再操作网页。仅本地处理地址、请求正文与可用的发起信息。快照包含网络面板已有记录。采集不读取响应正文，GraphQL 业务错误请导入含正文的 HAR。录制基线独立于下方文件。':'Mark steps before each action in both runs. URLs, request bodies and initiators stay local. Snapshots include earlier traffic. Use HAR with response bodies for GraphQL errors. Recording baselines are separate.',
 '标记下一步':'Next step','结束并导入':'Stop and import','录制中':'Recording','已完成的 HTTP 请求':'completed HTTP requests','已暂存基线':'Baseline saved','请录制故障':'Record incident next','已导入':'Imported','已应用录制基线':'baseline applied','未使用基线':'no baseline','已清空录制与基线':'Recording cleared',
 '搜索路径、编号或状态':'Path, ID or status','搜索编号、状态或方法':'ID, status or method','从录制到分享':'Capture and share'
}
const phrasePattern=new RegExp(Object.keys(phrases).sort((a,b)=>b.length-a.length).join('|'),'g')
const english=text=>text.replace(phrasePattern,key=>phrases[key])
let en=new URLSearchParams(location.search).get('lang')!=='zh'
const originals=new WeakMap()
function translate(node){
  if(node.nodeType!==3||!node.parentElement||node.parentElement.closest('script,style,[data-local],#lang'))return
  const old=originals.get(node)
  const source=old&&node.data===old.output?old.source:node.data
  if(!/[\u4e00-\u9fff]/.test(source))return
  const output=en?english(source):source
  originals.set(node,{source,output})
  if(output!==node.data)node.data=output
}
function localize(root){
  if(root.nodeType===3)return translate(root)
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  while(walker.nextNode())translate(walker.currentNode)
}
function language(){
  document.documentElement.lang=en?'en':'zh-CN'
  $('allFiltered').setAttribute('aria-label',en?'Select all filtered rows':'全选筛选结果')
  $('lang').textContent=en?'中文':'English'
  localize(document.documentElement)
  const hint=masked?'搜索编号、状态或方法':'搜索路径、编号或状态'
  $('search').placeholder=en?english(hint):hint
}
$('lang').onclick=()=>{en=!en;language()}
language()
new MutationObserver(records=>{
  for(const record of records){
    if(record.type==='characterData')translate(record.target)
    else for(const node of record.addedNodes)localize(node)
  }
}).observe(document.body,{childList:true,subtree:true,characterData:true})

$('feedback').onclick=()=>{
  const t=(zh,englishText)=>en?englishText:zh
  const labels={
    task:t(['你想完成什么？','对比日志','定位故障','核查配对','脱敏分享','录制请求','自动化检查'],
           ['Your task','Compare logs','Diagnose','Review pairs','Share safely','Record','Automation']),
    result:t(['结果如何？','完成','部分完成','未完成'],['Outcome','Completed','Partly completed','Blocked']),
    obstacle:t(['最大困难','没有困难','导入','查找操作','理解结果','请求配对','速度','隐私顾虑','导出','其他'],
               ['Main obstacle','None','Import','Navigation','Understanding results','Pairing','Speed','Privacy','Export','Other']),
    use:t(['这次使用了什么？','演示数据','自己的任务'],['What did you try?','Demo','My own task'])
  }
  const form=document.createElement('div')
  form.id='survey'
  form.dataset.local='true'
  const fields={}
  for(const [key,values] of Object.entries(surveyFields)){
    const label=document.createElement('label')
    label.textContent=labels[key][0]
    const select=fields[key]=document.createElement('select')
    select.name=key
    select.add(new Option(t('请选择','Choose…'),''))
    values.forEach((v,i)=>select.add(new Option(labels[key][i+1],v)))
    label.append(select)
    form.append(label)
  }
  const preview=document.createElement('pre')
  const download=document.createElement('button')
  download.id='feedbackSave';download.className='primary'
  download.textContent=t('保存反馈 JSON','Save feedback JSON')
  const copy=document.createElement('button')
  copy.textContent=t('复制反馈','Copy feedback')
  const link=document.createElement('a')
  link.href='https://github.com/Antarctica-1/TraceLoom/issues/new?template=trial.md'
  link.target='_blank';link.rel='noopener noreferrer'
  link.textContent=t('前往 GitHub 手动提交（公开）↗','Open GitHub to submit manually (public) ↗')
  const payload=()=>JSON.stringify(feedbackRecord(Object.fromEntries(
    Object.entries(fields).map(([k,v])=>[k,v.value]))),null,2)
  function update(){
    copy.disabled=download.disabled=Object.values(fields).some(f=>!f.value)
    copy.textContent=t('复制反馈','Copy feedback')
    preview.textContent=copy.disabled?t('选完四项后可预览全部内容。','Choose all four options to preview the entire record.'):payload()
  }
  form.onchange=update
  download.onclick=()=>saveFile('traceloom-feedback.json',payload())
  copy.onclick=async()=>{
    const text=payload()
    try{
      await navigator.clipboard.writeText(text)
      if(text===preview.textContent)copy.textContent=t('已复制','Copied')
    }catch{
      const range=document.createRange()
      range.selectNodeContents(preview);getSelection().removeAllRanges();getSelection().addRange(range)
      copy.textContent=t('请按 Ctrl+C','Press Ctrl+C')
    }
  }
  form.append(preview,download,copy,link)
  update()
  popup(t('试用反馈','Feedback'),t('仅记录下方选项和版本，不附加日志。保存或复制后可自行分享。公开提交会显示 GitHub 账号，请勿附上真实数据。','Only your choices and build are included. Nothing is sent automatically. Public issues show your GitHub account. Never attach real traffic.'))
  $('modal').append(form)
  $('modal').addEventListener('close',()=>form.remove(),{once:true})
  fields.task.focus()
}

$('reset').click()
// Only installed in the DevTools panel. No host grants, storage or content scripts.
function setupRecorder(network) {
  let pending=null,entries=null,bytes=0
  let markers=[]
  $('step').onclick=()=>{
    if(!entries||markers.length>=100)return
    markers.push(Date.now())
    $('step').textContent='当前 '+markers.length+' · 标记下一步'
    if(markers.length===100)$('step').disabled=true
  }
  const encoder=new TextEncoder()
  const note=text=>{$('recordInfo').textContent=text}
  function stop(){
    network.onRequestFinished.removeListener(receive)
    entries=null
    markers=[]
    $('step').disabled=true
    $('step').textContent='标记第 1 步'
    $('rec').textContent='开始录制'
    for(const id of ['role','snapshot','current','baseline','demo','ctxDemo','growthDemo','gqlDemo','config'])$(id).disabled=false
    $('baseline').disabled=!raw
  }
  function abort(){stop();note('记录已取消，本次未导入。')}
  function unpack(e){
    const req=e.request,res=e.response
    const url=new URL(req.url)
    if(!['https:','http:'].includes(url.protocol))return
    const names=xs=>Array.isArray(xs)?xs.map(()=>({})):[]
    // Do not request response bodies or copy header values from DevTools.
    const marker=markers.findLastIndex(t=>t<=Date.parse(e.startedDateTime))
    const row={_resourceType:e._resourceType,_requestId:e._requestId,_initiator:e._initiator,
      _traceloomOperation:marker<0?undefined:String(marker+1),startedDateTime:e.startedDateTime,time:e.time,timings:e.timings,
      request:{url:req.url,method:req.method,headers:names(req.headers),cookies:names(req.cookies),
        postData:req.postData?{mimeType:req.postData.mimeType,text:req.postData.text}:undefined},
      response:{content:{mimeType:res.content?.mimeType,size:res.content?.size},status:res.status,headers:names(res.headers),cookies:names(res.cookies)}}
    bytes+=encoder.encode(JSON.stringify(row)).length+1
    if(bytes>limit||entries.length>=20000)throw Error()
    entries.push(row)
  }
  function receive(e) {
    if(!entries)return
    try{unpack(e);note('录制中 · '+entries.length+' 条已完成的 HTTP 请求')}
    catch{abort();note('超过容量或记录格式异常，本次录制已取消。')}
  }
  function commit(){
    if(!entries)return
    const doc={log:{entries}}
    stop()
    if(!doc.log.entries.length)return note('未捕获 HTTP 请求，请重新操作后再试。')
    try{
      if($('role').value==='base'){
        analyze(doc,null,profile)
        pending=doc
        $('role').value='current'
        note('已暂存基线 '+doc.log.entries.length+' 条。请录制故障。')
      }else{
        install(doc,pending,false)
        note('已导入 '+doc.log.entries.length+' 条'+(pending?'，已应用录制基线':'，未使用基线'))
      }
    }catch{note('记录不完整，请等待网络请求结束后重试。')}
  }
  function start(){
    entries=[];bytes=32
    for(const id of ['role','snapshot','current','baseline','demo','ctxDemo','growthDemo','gqlDemo','config'])$(id).disabled=true
    $('rec').textContent='结束并导入'
    note('录制中 · 0 条')
  }
  $('rec').onclick=()=>{
    if(entries)return commit()
    start()
    $('step').disabled=false
    network.onRequestFinished.addListener(receive)
  }
  $('snapshot').onclick=()=>{
    start()
    $('rec').disabled=true
    const active=entries
    network.getHAR(log=>{
      $('rec').disabled=false
      if(active!==entries)return
      try{for(const row of log.entries)unpack(row);commit()}
      catch{abort();note('快照不可用或超过限制。')}
    })
  }
  $('reset').addEventListener('click',()=>{
    pending=null;abort();$('rec').disabled=false;$('role').value='base';note('已清空录制与基线')
  })
  $('discard').onclick=()=>{pending=null;abort();$('rec').disabled=false;note('暂存基线和未完成录制已清除，已导入数据不变。')}
  window.addEventListener('pagehide',stop)
}
setupRecorder(chrome.devtools.network)
