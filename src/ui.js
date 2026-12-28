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
    const entries=rows.map(r=>({route:r.origin+'/'+r.route,method:r.method,index:r.index+1,path:localPath(r)}))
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
    const range=document.createRange()
    range.selectNodeContents($('body'))
    const selection=getSelection()
    selection.removeAllRanges();selection.addRange(range)
    $('copy').textContent='已选中，请按 Ctrl+C'
  }
}
let expansion=false
$('strict').onclick=()=>{
  const keep=new Set([...selected].map(r=>r.index))
  install(raw,base,sample,!expansion)
  selected=new Set(state.rows.filter(r=>keep.has(r.index)))
  render()
}
let raw,base,state,selected,active,filter,visible,kind,sample,version=0
const chosen=()=>state.rows.filter(r=>selected.has(r))
const signal=r=>failed(r)||r.labels.includes('变慢')||r.labels.includes('状态变化')
const line=(key,value)=>'<div class="line"><span>'+key+'</span><b>'+value+'</b></div>'
function popup(title,body,download=false) {
  $('body').toggleAttribute('data-local',title==='仅在本机查看'||title.includes('候选配对'))
  $('subject').textContent=title
  $('body').textContent=body
  $('copy').hidden=$('save').hidden=!download
  $('copy').textContent='复制 AI 摘要'
  $('modal').showModal()
}
function install(doc,baseline,isDemo,allow=false) {
  $('loading').textContent=''
  const next=analyze(doc,baseline,{...profile,allowExpansion:allow})
  expansion=allow
  if(raw!==doc)$('extra').checked=false
  raw=doc;base=baseline;state=next;sample=isDemo
  selected=new Set(state.rows)
  active=state.rows.find(failed)||state.rows[0]
  $('mask').disabled=false;$('resource').value='';sortKey='';direction=0;viewMode()
  filter='全部';visible=100;$('search').value=''
  $('board').hidden=false;$('empty').hidden=true;$('alert').textContent=''
  $('source').textContent=(sample?'合成演示数据':'本地故障日志')+'　/　'+(base?'已对齐基线 '+base.log.entries.length+' 条':'未加载基线')+'　·　可拖入 HAR 替换'
  caption('baseline',base?'移除基线':'添加基线')
  $('baseline').disabled=false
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
  $('findings').textContent=findings(state.rows,masked?undefined:r=>{
    const url=new URL(raw.log.entries[r.index].request.url)
    return localPath(r)==='—'?r.origin+'/'+r.route:url.host+url.pathname
  })
  $('guide').textContent=!base?'添加正常日志后可比较状态和耗时。':!state.rows.some(r=>r.evidence)?
    '没有操作或来源线索。可在扩展中录制两次，按相同顺序标记步骤，或用 Playwright 标记操作。':
    '已读取上下文。遇到待复核的请求，请核对两次操作后再确认。'
  const inferred=count(r=>r.match==='增量推断')
  const offered=count(r=>r.expansionCandidate&&r.candidate)
  $('strict').hidden=!base||(!expansion&&!offered)
  $('strict').textContent=(expansion?'撤销额外配对':'仅当原操作不变且最多新增一次时，额外配对 '+offered+' 条')+'（重置人工确认）'
  if(expansion)$('findings').textContent+='　增量推断 '+inferred+' 条。若同组新增多次或操作含义有变，请恢复严格模式。'
  $('stats').innerHTML=[['总请求',s.count,''],['失败请求',s.errors,'bad'],['较基线变慢',base?s.slow:'—','slow'],['P95 耗时',s.p95+' ms','']].map(([k,v,c])=>'<div class="'+c+'">'+k+'<strong>'+v+'</strong></div>').join('')
}
function matches() {
  const q=$('search').value.trim().toUpperCase()
  const mode=$('resource').value
  const rows=state.rows.filter(r=>(!mode||(mode==='API'?r.resource==='API':r.resource!=='static'))&&
    (filter==='全部'||r.labels.includes(filter)||filter===r.match)&&
    (!q||[r.origin,r.route,r.method,r.status].join(' ').includes(q)||!masked&&localPath(r).toUpperCase().includes(q)))
  if(direction)rows.sort((a,b)=>{
    if(sortKey!=='delta')return direction*(a[sortKey]-b[sortKey])
    if(!a.reference||!b.reference)return Number(!!b.reference)-Number(!!a.reference)
    return direction*((a.ms-a.reference.ms)-(b.ms-b.reference.ms))
  })
  return rows
}
function audit() {
  const s=stats(chosen())
  $('audit').innerHTML=line('已选请求',s.count+' / '+state.rows.length)+
    ['移除请求及响应头','移除 Cookie 项','移除查询参数','移除正文块'].map((k,i)=>line(k,s.removed[i])).join('')
  $('map').disabled=$('preview').disabled=$('download').disabled=!s.count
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
  $('filters').replaceChildren()
  for(const label of ['全部','失败','变慢','业务错误','待复核','状态变化','重复','新增',...(expansion?['增量推断']:[])]) {
    const b=document.createElement('button')
    b.textContent=label;b.className=filter===label?'on':''
    b.setAttribute('aria-pressed',String(filter===label))
    b.onclick=()=>{filter=label;visible=100;render()}
    $('filters').append(b)
  }
  const list=matches()
  if(!list.includes(active)) active=list[0]
  const end=state.rows.reduce((max,r)=>Math.max(max,r.start+Math.max(r.ms,r.reference?.ms??0)),1)
  $('scale').replaceChildren(...Array.from({length:5},(_,i)=>{
    const t=document.createElement('span')
    t.textContent=end>=1000?+(end*i/4000).toFixed(2)+' s':Math.round(end*i/4)+' ms'
    return t
  }))
  $('rows').replaceChildren()
  for(const r of list.slice(0,visible)) {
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
    box.onchange=()=>{if(box.checked) selected.add(r);else selected.delete(r);audit()}
    tr.onclick=e=>{
      if(e.target===box)return
      active=r
      $('rows').querySelector('.active')?.classList.remove('active')
      tr.classList.add('active');detail()
    }
    $('rows').append(tr)
  }
  $('more').textContent='匹配 '+list.length+' 条　·　筛选不影响导出范围　'
  if(list.length>visible) {
    const b=document.createElement('button');b.textContent='再显示 100 条'
    b.onclick=()=>{visible+=100;render()};$('more').append(b)
  }
  detail();audit()
}
function pick(type){kind=type;$('file').value='';$('file').click()}
async function openFile(file,type) {
  if(!file)return
  const id=++version
  try {
    ensure(file.size<=limit,'文件超过 32 MiB，请先缩短录制时间。')
    const large=file.size>=1024*1024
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
    await progress('正在分析请求…','Analyzing requests…')
    if(id!==version)return
    if(type==='config'){
      if(!doc||Array.isArray(doc)||typeof doc!=='object'||!['paths','services','queryKeys'].some(k=>Object.hasOwn(doc,k)))throw Error('请选择 OpenAPI 或 TraceLoom 项目 JSON。')
      configure(doc)
      profile=doc
      caption('config','移除项目配置')
      if(raw)install(raw,base,sample)
    }else if(type==='check')popup('验证通过',verify(doc)+' 条记录符合 TraceLoom 导出结构。仍需人工判断业务敏感性。')
    else if(type==='base')install(raw,doc,false)
    else install(doc,null,false)
  }catch(e){if(id===version)$('alert').textContent='操作失败，之前的数据保持不变。'+e.message}
  finally{if(id===version)$('loading').textContent=''}
}
$('file').onchange=e=>openFile(e.target.files[0],kind)
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();if(!$('modal').open)openFile(e.dataTransfer.files[0],'current')}
$('config').onclick=()=>{
  if(!Object.keys(profile).length)return pick('config')
  profile={};caption('config','导入项目配置')
  if(raw)install(raw,base,sample)
}
$('current').onclick=()=>pick('current')
$('baseline').onclick=()=>{if(base){version++;install(raw,null,sample)}else pick('base')}
$('check').onclick=()=>pick('check')
$('search').oninput=()=>{visible=100;render()}
$('select').onclick=()=>{for(const r of matches())selected.add(r);render()}
$('exclude').onclick=()=>{for(const r of matches())selected.delete(r);render()}
$('focus').onclick=()=>{
  const set=new Set(state.rows.filter((r,i,a)=>signal(r)||(i&&signal(a[i-1]))||(a[i+1]&&signal(a[i+1]))))
  if(!set.size)return popup('没有异常请求','未找到失败、状态变化或明显变慢的请求，已保留原选择。')
  selected=set;render()
}
function saveFile(name,text) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'application/octet-stream'}))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
$('download').onclick=()=>{
  try{saveFile('trace.clean.har',JSON.stringify(project(chosen()),null,2))}
  catch{$('alert').textContent='结构校验失败，已停止导出。'}
}
$('preview').onclick=()=>popup('脱敏摘要 · 导出预览',markdown(chosen(),state,$('extra').checked),true)
function checkedBrief(){
  const expected=markdown(chosen(),state,$('extra').checked)
  const text=en?english(expected):expected
  if(text===$('body').textContent)return text
  $('modal').close()
  $('alert').textContent=en?'Selection changed. Reopen the brief.':'选择已更改，请重新预览。'
}
$('save').onclick=()=>{
  const text=checkedBrief()
  if(text)saveFile('trace.md',text)
}
$('modal').onclose=()=>{$('body').textContent=''}
$('reset').onclick=()=>{
  $('loading').textContent='';$('mask').disabled=true;$('guide').textContent='';$('extra').checked=false
  expansion=false
  version++;profile={};caption('config','导入项目配置');raw=base=state=active=selected=null
  $('ordinal').textContent='';$('scale').replaceChildren()
  $('board').hidden=true;$('empty').hidden=false;$('baseline').disabled=true
  $('source').textContent='等待导入';$('alert').textContent=''
  $('file').value='';$('search').value='';$('routeTitle').textContent='—';$('mask').textContent='脱敏预览'
  for(const id of ['stats','rows','detail','absent','audit','filters','more','findings','quality','groupCount','groupStats'])$(id).replaceChildren()
}
$('help').onclick=()=>popup('从录制到分享',en?'Open a HAR, then add a healthy baseline. Search by path or ID. Local paths may contain private data. Use Mask for sharing before taking screenshots.\n\nUse matching step markers for both recordings. Compare ambiguous pairs in local view. A slower call takes at least 1.5× as long and adds at least 200 ms.\n\nFilters do not change selection. Review the AI brief before copying. Full selection includes missing calls and group statistics. Never share your private path map or original HAR. Structural verification cannot prove anonymity.':[
  '1　打开浏览器开发者工具的 Network（网络），复现故障后导出 HAR。优先使用浏览器自带的脱敏导出。',
  '2　先导入故障日志，再添加正常基线。更换故障日志会重置基线和选择。优先匹配相同路径、分页和操作特征。可导入 OpenAPI JSON 或项目配置。标记待复核的配对需要人工检查。',
  '在请求乱序演示中，基线第 9 条对应当前第 6 条。点击记录查看线索类别。手动步骤请在每次操作前标记，两个录制流程要保持一致。',
  '3　红色表示状态 0 或 ≥400。橙色表示较基线增加至少 200 ms 且达到 1.5 倍。重复出现不代表一定重试。所有耗时取整到 10 ms。',
  '4　勾选需要分享的请求。筛选只改变视图。摘要包含选中请求的基线对比，HAR 仅含选中故障请求的合成记录。原始路径、头部和正文均不写入。',
  '5　本机模式会显示真实路径，截图前切换脱敏预览。只在全选时附缺失请求与分组统计。对照表禁止分享。发布前人工复核。结构验证不能证明匿名性。请勿上传原始文件。'
].join('\n\n'))
$('ctxDemo').onclick=()=>{version++;install(contextDemo(),contextDemo(true),true)}
$('growthDemo').onclick=()=>{version++;install(growthDemo(),growthDemo(true),true)}
$('demo').onclick=()=>{version++;install(demo(),demo(true),true)}
$('gqlDemo').onclick=()=>{version++;install(gqlDemo(),gqlDemo(true),true)}
$('demo').click()
