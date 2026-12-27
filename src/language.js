// Presentation only. Keep matching labels stable in the data model.
const phrases={
 '脱敏预览':'Mask for sharing',' 条请求，失败 ':' requests, failed ',' 条，变慢 ':' requests, slower ',' 条，P95 ':' requests, P95 ',' 条已完成的 HTTP 请求':' completed HTTP requests',' 条记录符合 TraceLoom 导出结构。仍需人工判断业务敏感性。':' entries conform to the export schema. Check for sensitive patterns before sharing.',
 '操作失败，之前的数据保持不变。':'Import failed. Previous data retained. ','无法解析 JSON，请使用浏览器导出的 HAR 文件。':'Invalid JSON. Use a HAR from your browser.','文件超过 32 MiB，请先缩短录制时间。':'File exceeds 32 MiB. Record a shorter session.','需要包含 1 至 20000 条请求的 HAR。':'Expected a HAR with 1–20,000 entries.','导出结构校验失败':'Export schema check failed','请选择 OpenAPI 或 TraceLoom 项目 JSON。':'Select OpenAPI or TraceLoom project JSON.','结构校验失败，已停止导出。':'Schema mismatch. Export stopped.',
 '没有异常请求':'No anomalies','未找到失败、状态变化或明显变慢的请求，已保留原选择。':'No failures, status changes or slowdowns. Selection unchanged.',
 '网络故障工作台':'Network inspector','本地离线':'Local only','使用说明':'Help','清空':'Clear',
 '导入故障 HAR':'Open HAR','添加基线':'Add baseline','移除基线':'Remove baseline','导入项目配置':'Project settings','移除项目配置':'Remove settings',
 '会话失效与重试':'Session retries','请求乱序':'Reordered calls','步骤增加':'Extra step','GraphQL 200 暗错':'GraphQL 200 error',
 '本机路径 · 切换脱敏预览':'Local paths · Mask for sharing','已脱敏 · 返回本机':'Masked · Show local paths','服务 / 路由':'Service / Route','本机路径':'Local path',
 '合成演示数据':'Sample data','本地故障日志':'Local log','已对齐基线':'Baseline','未加载基线':'No baseline','可拖入 HAR 替换':'Drop HAR to replace',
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
