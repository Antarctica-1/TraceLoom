import {collect} from './feedback.js'
try{
  if(process.argv.length!==3)throw Error()
  const result=collect(process.argv[2])
  console.log(JSON.stringify(result,null,2))
  if(!result.accepted||result.rejected)process.exitCode=1
}catch{
  console.error('Provide a readable folder: node tools/feedback-summary.js <folder>')
  process.exitCode=2
}
