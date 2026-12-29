const assert=require('node:assert/strict')
const {chromium,firefox}=require('playwright')
;(async()=>{
 const engine=process.env.TEST_FIREFOX?firefox:chromium
 const b=await engine.launch(engine===firefox?{}:{executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
 try{
  for(const mode of [false,true]){
   const page=await b.newPage()
   await page.route('https://reader.invalid/**',r=>r.fulfill({contentType:'text/html',body:'<article><p>one two three four five six</p></article>'}))
   await page.goto('https://reader.invalid/story')
   await page.evaluate(()=>{
    window.events=[]
    window.browser={runtime:{connectNative:()=>({onMessage:{addListener:fn=>window.send=fn},onDisconnect:{addListener(){}},postMessage:m=>events.push(m)})}}
   })
   for(const f of ['detect','reader'])await page.addScriptTag({path:'src/main/assets/reader/'+f+'.js'})
   const result=await page.evaluate(mode=>{
    window.setTimeout=fn=>{window.step=fn;return 7}
    window.clearTimeout=()=>window.step=null
    if(mode)send({cmd:'mode'})
    send({cmd:'start',speed:120,run:1,i:0})
    history.replaceState({},'',location.pathname+'#middle')
    step()
    history.pushState({},'','/story?part=2')
    step()
    send({cmd:'stop'})
    const stopped=step===null
    if(!mode){
     const paragraph=document.createElement('p')
     paragraph.textContent='new content above'
     document.querySelector('article').prepend(paragraph)
    }
    send({cmd:'start',run:2,i:2,resume:true,speed:120})
    const highlight=[...CSS.highlights.get('b6590')][0].toString()
    step()
    send({cmd:'start',run:3,i:0,resume:false,speed:120})
    return {events,stopped,highlight}
   },mode)
   assert(result.stopped)
   assert.equal(result.highlight,'three')
   assert.deepEqual(result.events.map(m=>m.word),['one','two','three','three','four',mode?'one':'new'])
   assert.deepEqual(result.events.map(m=>m.run),[1,1,1,2,2,3])
   assert.equal(result.events[3].i,mode?2:5)
   assert(result.events[1].url.endsWith('#middle'))
   assert(result.events[2].url.endsWith('?part=2'))
   await page.close()
  }
  console.log('PASS history, stop, dynamic insertion, resume, explicit restart, reader mode')
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
