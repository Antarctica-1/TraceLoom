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
export function contextFor(rows,entries,lookup){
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
export function reserveContext(a,b,bind,allowExpansion=false){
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
