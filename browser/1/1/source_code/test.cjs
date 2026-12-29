const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm')
const root='src/main/assets/reader/'
let check,options
const port={onMessage:{addListener:f=>options=f},onDisconnect:{addListener(){}}}
vm.runInNewContext(fs.readFileSync(root+'filter.js','utf8'),{URL,browser:{
 runtime:{connectNative:()=>port},webRequest:{onBeforeRequest:{addListener:f=>check=f}}
}})
let request={documentUrl:'https://test.example',url:'https://ads.doubleclick.net/img'}
assert(check(request).cancel)
options({enabled:true,exceptions:'test.example'})
assert(!check(request).cancel)
options({enabled:true,exceptions:'',hosts:'example.net'})
assert(check({...request,url:'https://a.example.net'}).cancel)
;(async()=>{
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
 try{
 const p=await b.newPage({viewport:{width:360,height:720}})
 await p.setContent('<article><p>első második</p><p>harmadik negyedik</p></article>')
 await p.evaluate(()=>{window.msg=[];window.browser={runtime:{connectNative:()=>({onMessage:{addListener:f=>window.send=f},onDisconnect:{addListener(){}},postMessage:m=>msg.push(m)})}}})
 await p.addScriptTag({path:root+'reader.js'})
 await p.evaluate(()=>{send({cmd:'start',speed:120,i:1});send({cmd:'stop'})})
 await p.waitForTimeout(600)
 assert.deepEqual(await p.evaluate(()=>msg.map(x=>x.word)),['második'])
 assert.equal(await p.evaluate(()=>CSS.highlights.get('b6590').size),1)
 await p.evaluate(()=>send({cmd:'start',speed:600,i:1}))
 await p.waitForFunction(()=>msg.some(m=>m.done))
 assert.deepEqual(await p.evaluate(()=>msg.slice(1,-1).map(x=>x.word)),['második','harmadik','negyedik'])
 await p.evaluate(()=>send({cmd:'mode'}))
 assert((await p.locator('section').textContent()).includes('negyedik'))
 await p.route('https://test.invalid/**',r=>r.fulfill({path:r.request().url().endsWith('json')?'../release.json':'../index.html'}))
 await p.goto('https://test.invalid/index.html')
 await p.waitForFunction(()=>document.querySelector('#hash').textContent.length===64)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert((await p.locator('#download').getAttribute('href')).endsWith('/browser.apk'))
 console.log('PASS filter, reader, resume, paragraphs, mobile page')
 }finally{await b.close()}
})()
