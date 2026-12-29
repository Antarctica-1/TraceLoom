// Feedback payloads contain only fixed choices. No access to the workbench state.
export const surveyFields={
  task:['compare','diagnose','review','share','record','automation'],
  result:['done','partial','blocked'],
  obstacle:['none','import','navigation','interpretation','pairing','speed','privacy','export','other'],
  use:['demo','own-task']
}
export function feedbackRecord(input){
  const record={schema:'traceloom-feedback/1',build:'0.8.0'}
  for(const [field,options] of Object.entries(surveyFields)){
    if(!options.includes(input?.[field]))throw Error('Invalid feedback choice')
    record[field]=input[field]
  }
  return record
}
export function readFeedback(input){
  const clean=feedbackRecord(input)
  if(!Object.keys(clean).every(k=>input[k]===clean[k])||Object.keys(input).length!==Object.keys(clean).length)
    throw Error('Unexpected feedback record')
  return clean
}
