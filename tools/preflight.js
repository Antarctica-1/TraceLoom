import {readFileSync as read,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const json=file=>JSON.parse(read(file,'utf8'))
import {analyze,project,verify} from '../src/core.js'
import {feedbackRecord} from '../src/feedback.js'
const {version}=json('package.json')
assert.match(version,/^\d+\.\d+\.\d+$/)
for(const file of ['TraceLoom.html','extension/panel.html']){
 const page=read(file,'utf8')
 assert.ok(page.includes('<title>TraceLoom '+version+' ·')&&page.includes('<small>'+version+'</small>'),file)
 for(const directive of ["default-src 'none'","connect-src 'none'","form-action 'none'","base-uri 'none'"])
   assert.ok(page.split('</title>')[0].includes(directive),directive)
}
assert.ok(read('CHANGELOG.md','utf8').includes('## '+version+'\n'))
assert.equal(feedbackRecord({task:'share',result:'done',obstacle:'none',use:'demo'}).build,version)
const example=json('examples/clean.har')
assert.equal(example.log.creator.version,version)
const {rows}=analyze(json('examples/incident.har'))
assert.equal(verify(example),rows.length)
for(const extra of [false,true]){
 const doc=project(rows,extra)
 assert.equal(doc.log.creator.version,version)
 assert.equal(verify(doc),rows.length)
}
const manifest=json('extension/manifest.json')
assert.equal(manifest.version,json('package.json').version)
assert.equal(manifest.manifest_version,3)
assert.equal(manifest.permissions,undefined)
assert.equal(manifest.host_permissions,undefined)
assert.match(manifest.content_security_policy.extension_pages,/connect-src 'none'/)
const allowed=[manifest.devtools_page,manifest.action.default_popup,'manifest.json','panel.html','panel.js','register.js',...Object.values(manifest.icons)]
assert.deepEqual(readdirSync('extension').sort(),allowed.sort())
function png(path,w,h){
 const bytes=read(path)
 assert.equal(bytes.toString('ascii',1,4),'PNG')
 assert.equal(bytes.readUInt32BE(16),w)
 assert.equal(bytes.readUInt32BE(20),h)
}
for(const [size,file] of Object.entries(manifest.icons))png('extension/'+file,+size,+size)
for(const file of ['01-panel','02-failures','03-preview','04-context'])png('store/'+file+'.png',1280,800)
png('store/logo300.png',300,300)
png('store/promo440.png',440,280)
png('store/promo1400.png',1400,560)
for(const file of ['README.md','LICENSE','CHANGELOG.md','PRIVACY.md','SECURITY.md','store/listing.md'])assert.ok(read(file).length>100)
console.log('PASS version, manifest, extension inventory, image dimensions and documentation')
