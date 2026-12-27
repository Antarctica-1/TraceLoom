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
