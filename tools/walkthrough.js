import assert from 'node:assert/strict'
import {contextDemo} from '../src/demo.js'
import {analyze,project,verify,markdown} from '../src/core.js'
const current=contextDemo(),base=contextDemo(true)
const target=current.log.entries[5]._initiator
target.url=target.stack.callFrames[0].url
delete target.stack
const {rows}=analyze(current,base)
assert.equal(rows[5].reference?.index,8)
assert.equal(rows[6].reference?.status,200)
assert.equal(rows[6].status,503)
assert.ok(!rows[12].reference)
console.log('1. One caller stack is missing. Inspect request 6 and the extra retry.')
console.table(rows.filter(r=>[5,6,8,12].includes(r.index)).map(r=>({
 current:r.index+1,baseline:r.reference?r.reference.index+1:'—',
 status:r.status,deltaMs:r.reference?r.ms-r.reference.ms:'—',decision:r.match
})))
const clean=project(rows)
assert.equal(verify(clean),rows.length)
assert.doesNotMatch(JSON.stringify(clean)+markdown(rows),/private-demo|example\.invalid|checkout|loadProfile/)
console.log('2. Request 7 changed from 200 to 503. This alone does not establish causality.')
console.log('3. Checked the synthetic export and known test markers. Inspect real exports before sharing.')
