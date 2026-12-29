import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {demo} from './src/demo.js'
import {project,analyze,markdown} from './src/core.js'
const source=name=>read('src/'+name,'utf8').replaceAll('\r\n','\n')
const js=['context.js','adapters.js','core.js','demo.js','feedback.js','report-ui.js','ui.js','language.js','feedback-ui.js'].map(file=>source(file).replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n')
const html=source('index.html').replace('/*css*/',()=>source('style.css'))
write('TraceLoom.html',html.replace('/*js*/',()=>js))
write('extension/panel.html',html.replace('<!--recorder-->',source('recorder.html'))
 .replace("script-src 'unsafe-inline'","script-src 'self'").replace(/<script>[^]*?<\/script>/,'<script src="panel.js"></script>'))
write('extension/panel.js',"'use strict';\n"+js+"\n$('reset').click()\n"+source('capture.js'))
for(const base of [true,false]) write('examples/'+(base?'baseline':'incident')+'.har',JSON.stringify(demo(base),null,2))
const result=analyze(demo(),demo(true))
write('examples/clean.har',JSON.stringify(project(result.rows)))
write('examples/diagnosis.md',markdown(result.rows,result))
write('examples/ticket.md',markdown(result.rows,result,false,true))
