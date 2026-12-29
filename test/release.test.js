import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,project,verify} from '../src/core.js'
import {demo} from '../src/demo.js'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

test('masked captures can be inspected alone but cannot be paired',()=>{
  const original=demo()
  const clean=project(analyze(original).rows)
  assert.equal(analyze(clean).rows.length,clean.log.entries.length)
  for(const pair of [[clean,original],[original,clean],[clean,clean]])
    assert.throws(()=>analyze(...pair),/原始 HAR/)
  for(const bad of [false,0,''])assert.throws(()=>analyze(original,bad))
})
test('verify retains older formats without trusting unknown versions or metadata',()=>{
  for(const extra of [true,false]){
    const clean=project(analyze(demo()).rows,extra)
    clean.log.creator.version='0.7.0'
    assert.equal(verify(clean),clean.log.entries.length)
    clean.log.creator.version='1.0.0'
    assert.throws(()=>verify(clean))
    clean.log.creator.version='0.8.0'
    clean.log.entries[0].privateField='unexpected'
    assert.throws(()=>verify(clean))
  }
})
test('gate fails closed on null baseline and duplicated config',()=>{
  const dir=mkdtempSync(join(tmpdir(),'traceloom-test-'))
  try{
    const bad=join(dir,'invalid.har')
    writeFileSync(bad,'null')
    for(const args of [[bad],['examples/baseline.har','--config','examples/project.json','--config','examples/project.json']]){
      const result=spawnSync(process.execPath,['src/cli.js','gate',...args,'examples/incident.har','--json'])
      assert.equal(result.status,2)
      assert.equal(result.stdout.length,0)
    }
  }finally{rmSync(dir,{recursive:true})}
})
