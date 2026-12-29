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
  appendDialogControl(ok)
  ok.onclick=()=>{
    const entries=rows.map((r,i)=>({evidence:evidenceId(i),route:r.origin+'/'+r.route,method:r.method,index:r.index+1,path:localPath(r)}))
    saveFile('DO-NOT-SHARE.local.json',JSON.stringify({warning:'DO NOT SHARE',entries},null,2))
    $('modal').close()
  }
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
// A queued close event can arrive after another dialog has opened.
function appendDialogControl(node){
  node.dataset.transient=''
  $('modal').append(node)
}
function clearDialogControls(){
  $('modal').querySelectorAll(':scope > [data-transient]').forEach(node=>node.remove())
}
function popup(title,body,download=false) {
  clearDialogControls()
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
      appendDialogControl(accept)
      accept.onclick=()=>{confirmPair(r);$('modal').close();refreshSummary();render()}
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
    appendDialogControl(b)
    b.onclick=()=>{
      $('modal').close()
      openFile(file,'current',i?first:second)
    }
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
  appendDialogControl(confirm)
  confirm.onclick=()=>{
    $('modal').close()
    version++
    install(base,raw,sample)
  }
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
  clearDialogControls()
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
