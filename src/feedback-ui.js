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
