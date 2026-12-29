const assert=require('node:assert/strict')
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const {chromium,firefox}=require('playwright')
const root='src/main/assets/reader/'
const examples=[
 ['zh-Hans','我们喜欢学习中文。今天的天气很好！'],
 ['ja','日本語の文章を読みます。東京大学に行きました。'],
 ['th','ประเทศไทยมีภาษาไทยที่สวยงาม'],
 ['lo','ສະບາຍດີຂ້ອຍເປັນຄົນລາວ'],
 ['km','ប្រទេសកម្ពុជាមានភាសាខ្មែរ'],
 ['hu','Árvíztűrő tükörfúrógép, 42!'],
 ['ar','مرحبًا بالعالم!']
]
const sample='<article>'+examples.map(([lang,s])=>'<p lang="'+lang+'">'+s+'</p>').join('')+
 '<p lang="en">👋 inter<b>nation</b>al readers!</p><p lang="bad lang">ภาษาไทยไม่มีเว้นวรรค</p><p>Das ist eine längere deutsche Beschreibung für die automatische Erkennung der Sprache.</p></article>'
async function check(browser,html,mode,legacy,limit=250){
 const page=await browser.newPage({viewport:{width:360,height:720}})
 await page.route('**/*',r=>r.abort())
 await page.setContent(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''),{waitUntil:'domcontentloaded'})
 await page.evaluate(legacy=>{
  window.events=[];window.languages=[];window.requests=[];window.delays=[]
  window.browser={runtime:{connectNative:()=>({
   onMessage:{addListener:f=>window.send=f},onDisconnect:{addListener(){}},
   postMessage:m=>{
    if(m.segments)return requests.push(m)
    if(m.word)events.push([m.i,m.word,[...CSS.highlights.get('b6590')][0].toString()])
   }
  })}}
  const Native=Intl.Segmenter
  Intl.Segmenter=legacy?undefined:class extends Native{
   constructor(tag,opts){super(tag,opts);languages.push([tag,opts.granularity])}
  }
 },legacy)
 for(const file of ['detect.js','reader.js'])await page.addScriptTag({path:root+file})
 await page.evaluate(mode=>{
  if(mode)send({cmd:'mode'})
  window.original=document.body.innerHTML
  window.setTimeout=(fn,ms)=>{window.step=fn;delays.push(ms);return 1}
  window.clearTimeout=()=>window.step=null
  send({cmd:'start',speed:240,i:0})
 },mode)
 async function drain(){
  for(;;){
   const request=await page.evaluate(()=>requests.shift())
   if(!request)break
   const input=request.segments.map(([tag,s])=>tag+'\t'+Buffer.from(s).toString('base64')+'\n').join('')
   const ranges=execFileSync(process.env.ICU_PROBE,[],{input,encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s))
   await page.evaluate(m=>send(m),{request:request.request,ranges})
  }
 }
 await drain()
 const result=await page.evaluate(limit=>{
  window.scrollBy=()=>{throw Error('unexpected scroll')}
  while(window.step&&events.length<limit){const fn=step;step=null;fn()}
  send({cmd:'stop'})
  return {events,delays,languages,unchanged:original===document.body.innerHTML,
   last:[...CSS.highlights.get('b6590')][0].toString()}
 },limit)
 assert(result.unchanged)
 assert(result.events.length>5)
 assert.equal(result.last,result.events.at(-1)[2])
 assert.equal(result.events.length,result.delays.length)
 assert(result.delays.every(ms=>ms===250))
 result.events.forEach(([i,w,highlight],k)=>{assert.equal(i,k);assert.equal(w,highlight.slice(0,200))})
 const words=result.events.map(e=>e[1])
 if(html===sample){
  assert(words.includes('international'))
  for(const [lang,s] of examples.slice(0,3)){
   const pieces=words.filter(w=>s.includes(w))
   assert(pieces.length>1&&pieces.some(w=>w.length>1)&&!pieces.includes(s))
   if(!legacy)assert(result.languages.some(([tag,unit])=>tag===lang&&unit==='word'))
  }
  assert(!words.includes('👋'))
  if(!legacy)assert(result.languages.some(([tag])=>['deu','de'].includes(tag)))
  await page.evaluate(()=>{window.scrollBy=()=>{};send({cmd:'start',speed:120,i:3})})
  await drain()
  assert.equal(await page.evaluate(()=>events.at(-1)[1]),words[3])
 }
 await page.close()
 return words
}
;(async()=>{
 const b=process.env.TEST_FIREFOX?await firefox.launch():await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
 try{
  const ending='<article lang="zh"><p>——要像建设祖国一样建设自己。</p><p>那个五岁的小男孩</p></article>'
  for(const mode of [false,true]){
   const words=await check(b,ending,mode,false)
   assert.deepEqual(words.slice(0,8),['要','像','建设','祖国','一样','建设','自己','那个'])
  }
  for(const legacy of process.env.ICU_PROBE?[false,true]:[false]){
   const normal=await check(b,sample,false,legacy)
   assert.deepEqual(await check(b,sample,true,legacy),normal)
   console.log(legacy?'ICU':'Intl',normal.join('|'))
  }
  for(const file of process.argv.slice(2)){
   const words=await check(b,fs.readFileSync(file,'utf8'),false,false)
   console.log(file,words.length,words.slice(0,18).join('|'))
  }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
