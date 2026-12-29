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
