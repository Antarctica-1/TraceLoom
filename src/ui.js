const $=id=>document.getElementById(id)
let profile={}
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
  $('subject').textContent=title
  $('body').textContent=body
  $('save').hidden=!download
  $('modal').showModal()
}
function install(doc,baseline,isDemo,allow=false) {
  const next=analyze(doc,baseline,{...profile,allowExpansion:allow})
  expansion=allow
  raw=doc;base=baseline;state=next;sample=isDemo
  selected=new Set(state.rows)
  active=state.rows.find(failed)||state.rows[0]
  filter='全部';visible=100;$('search').value=''
  $('board').hidden=false;$('empty').hidden=true;$('alert').textContent=''
  $('source').textContent=(sample?'合成演示数据':'本地故障日志')+'　/　'+(base?'已对齐基线 '+base.log.entries.length+' 条':'未加载基线')+'　·　可拖入 HAR 替换'
  $('baseline').textContent=base?'移除基线':'添加基线'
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
  $('findings').textContent=findings(state.rows)
  const inferred=count(r=>r.match==='增量推断')
  const offered=count(r=>r.expansionCandidate&&r.candidate)
  $('strict').hidden=!base||(!expansion&&!offered)
  $('strict').textContent=(expansion?'恢复严格模式':'确认同组最多新增一次，自动配对 '+offered+' 条')+'（重置人工确认）'
  if(expansion)$('findings').textContent+='　增量推断 '+inferred+' 条。若同组新增多次或操作含义有变，请恢复严格模式。'
  $('stats').innerHTML=[['总请求',s.count,''],['失败请求',s.errors,'bad'],['较基线变慢',base?s.slow:'—','slow'],['P95 耗时',s.p95+' ms','']].map(([k,v,c])=>'<div class="'+c+'">'+k+'<strong>'+v+'</strong></div>').join('')
}
function matches() {
  const q=$('search').value.trim().toUpperCase()
  return state.rows.filter(r=>(filter==='全部'||r.labels.includes(filter)||filter===r.match)&&[r.origin,r.route,r.method,r.status].join(' ').includes(q))
}
function audit() {
  const s=stats(chosen())
  $('audit').innerHTML=line('已选请求',s.count+' / '+state.rows.length)+
    ['移除请求及响应头','移除 Cookie 项','移除查询参数','移除正文块'].map((k,i)=>line(k,s.removed[i])).join('')
  $('preview').disabled=$('download').disabled=!s.count
}
function detail() {
  const r=active
  if(!r){$('detail').textContent='没有符合条件的请求';return}
  const b=r.reference
  $('detail').innerHTML='<h2>'+r.method+' '+r.origin+' / '+r.route+'</h2>'+
    line('状态码',(b?b.status+' → ':'')+r.status)+line('耗时',(b?b.ms+' → ':'')+r.ms+' ms')+
    (r.evidence?line('可用线索',['步骤','来源','调用栈','父请求'].filter((_,i)=>r.evidence&(1<<i)).join(' · ')):'')+(b?line('基线 → 当前序号',(b.index+1)+' → '+(r.index+1)):'')+line('协议 / 匹配',r.protocol+' · '+r.match)+line('相对开始时间','+'+r.start+' ms')+'<p>'+(r.labels.join(' · ')||'未触发异常规则')+
    (r.driver?'<br>分段最大增幅　'+r.driver:'')+'</p><button id="local">仅本地查看原路径</button>'
  $('local').onclick=()=>{
    const u=new URL(raw.log.entries[r.index].request.url)
    popup('仅在本机查看','请勿将此窗口截图外发。查询参数和用户信息已省略。\n\n'+(u.origin==='null'?'非标准来源，已隐藏':u.origin+u.pathname))
  }
  if(r.candidate){
    const button=document.createElement('button')
    button.textContent='复核候选'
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
  $('filters').replaceChildren()
  for(const label of ['全部','失败','变慢','业务错误','待复核','状态变化','重复','新增',...(expansion?['增量推断']:[])]) {
    const b=document.createElement('button')
    b.textContent=label;b.className=filter===label?'on':''
    b.onclick=()=>{filter=label;visible=100;render()}
    $('filters').append(b)
  }
  const list=matches()
  if(!list.includes(active)) active=list[0]
  const end=state.rows.reduce((max,r)=>Math.max(max,r.start+r.ms),1)
  $('rows').replaceChildren()
  for(const r of list.slice(0,visible)) {
    const tr=document.createElement('tr')
    const slow=r.labels.includes('变慢')
    tr.className=(failed(r)?'error':slow?'late':'')+(r===active?' active':'')
    tr.innerHTML='<td><input type="checkbox" aria-label="选择第 '+(r.index+1)+' 条"></td><td><button>'+r.origin+' / '+r.route+'</button></td><td>'+r.method+'</td><td class="'+(failed(r)?'bad':'')+'">'+r.status+'</td><td><i></i></td><td class="'+(slow?'slow':'')+'">'+r.ms+' ms</td>'
    const bar=tr.querySelector('i')
    bar.style.marginLeft=Math.min(99,r.start/end*100)+'%'
    bar.style.width=Math.max(1,r.ms/end*100)+'%'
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
    const doc=parse(await file.text())
    if(id!==version)return
    if(type==='config'){
      if(!doc||Array.isArray(doc)||typeof doc!=='object'||!['paths','services','queryKeys'].some(k=>Object.hasOwn(doc,k)))throw Error('请选择 OpenAPI 或 TraceLoom 项目 JSON。')
      configure(doc)
      profile=doc
      $('config').textContent='移除项目配置'
      if(raw)install(raw,base,sample)
    }else if(type==='check')popup('验证通过',verify(doc)+' 条记录符合 TraceLoom 导出结构。仍需人工判断业务敏感性。')
    else if(type==='base')install(raw,doc,false)
    else install(doc,null,false)
  }catch(e){$('alert').textContent='操作失败，之前的数据保持不变。'+e.message}
}
$('file').onchange=e=>openFile(e.target.files[0],kind)
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();if(!$('modal').open)openFile(e.dataTransfer.files[0],'current')}
$('config').onclick=()=>{
  if(!Object.keys(profile).length)return pick('config')
  profile={};$('config').textContent='导入项目配置'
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
$('preview').onclick=()=>popup('脱敏摘要 · 导出预览',markdown(chosen()),true)
$('save').onclick=()=>saveFile('trace.md',$('body').textContent)
$('modal').onclose=()=>{$('body').textContent=''}
$('reset').onclick=()=>{
  expansion=false
  version++;profile={};$('config').textContent='导入项目配置';raw=base=state=active=selected=null
  $('board').hidden=true;$('empty').hidden=false;$('baseline').disabled=true
  $('source').textContent='等待导入';$('alert').textContent=''
  $('file').value='';$('search').value=''
  for(const id of ['stats','rows','detail','absent','audit','filters','more','findings','quality','groupCount','groupStats'])$(id).replaceChildren()
}
$('help').onclick=()=>popup('从录制到分享',[
  '1　打开浏览器开发者工具的 Network（网络），复现故障后导出 HAR。优先使用浏览器自带的脱敏导出。',
  '2　先导入故障日志，再添加正常基线。更换故障日志会重置基线和选择。优先匹配相同路径、分页和操作特征。可导入 OpenAPI JSON 或项目配置。标记待复核的配对需要人工检查。',
  '在乱序演示中，基线第 9 条对应当前第 6 条。点击记录查看线索类别。手动步骤请在每次操作前标记，两个录制流程要保持一致。',
  '3　红色表示状态 0 或 ≥400。橙色表示较基线增加至少 200 ms 且达到 1.5 倍。重复出现不代表一定重试。所有耗时取整到 10 ms。',
  '4　勾选需要分享的请求。筛选只改变视图。摘要包含选中请求的基线对比，HAR 仅含选中故障请求的合成记录。原始路径、头部和正文均不写入。',
  '5　发布前人工复核。结构验证不能证明匿名性。请勿上传原始文件。'
].join('\n\n'))
$('ctxDemo').onclick=()=>{version++;install(contextDemo(),contextDemo(true),true)}
$('growthDemo').onclick=()=>{version++;install(growthDemo(),growthDemo(true),true)}
$('demo').onclick=()=>{version++;install(demo(),demo(true),true)}
$('demo').click()
