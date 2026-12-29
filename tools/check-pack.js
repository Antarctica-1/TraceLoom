import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const dir=mkdtempSync(join(tmpdir(),'traceloom-pack-'))
try{
  const manifest=JSON.parse(readFileSync('package.json','utf8'))
  const win=process.platform==='win32'
  const [pkg]=JSON.parse(execFileSync(win?'cmd.exe':'npm',win?
    ['/d','/c','npm.cmd pack --json --ignore-scripts']:['pack','--json','--ignore-scripts'],{
    env:{...process.env,npm_config_pack_destination:dir},encoding:'utf8'
  }))
  assert.equal(pkg.version,manifest.version)
  assert.deepEqual(pkg.files.map(f=>f.path).sort(),[
    'LICENSE','README.md','README.zh-CN.md','package.json','src/adapters.js','src/cli.js','src/context.js','src/core.js'
  ])
  execFileSync('tar',['-xf',join(dir,pkg.filename),'-C',dir])
  const run=(...args)=>execFileSync(process.execPath,['package/src/cli.js',...args],{cwd:dir,encoding:'utf8'})
  const files=['baseline','incident'].map(name=>resolve('examples',name+'.har'))
  const result=JSON.parse(run('gate',...files,'--json','--max-errors','4','--max-slow','3','--max-p95-ms','1120','--max-missing','0'))
  assert.equal(result.passed,true)
  assert.equal(result.count,13)
  const text=run('report',...files,'--ticket')
  assert.match(text,/503/)
  assert.doesNotMatch(text,/private-demo|example\.invalid|orders/)
  run('clean',files[1],'masked.har')
  assert.match(run('verify','masked.har'),/PASS 13/)
  console.log('PASS unpacked CLI inventory, gate, ticket, clean and verify')
}finally{rmSync(dir,{recursive:true,force:true})}
