import {reserveContext} from './context.js'
// All strings from traffic and project settings remain in local maps.
// Only integers, fixed labels and booleans reach the analysis result.
export function configure(config={}) {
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
export function align(rows,before,allowExpansion=false) {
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
