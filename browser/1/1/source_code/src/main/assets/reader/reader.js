(()=>{
 const port=browser.runtime.connectNative('reader')
 let timer,words=[],i=0,mode,lastRange
 const style=document.createElement('style')
 style.textContent='::highlight(b6590){background:#ffe168;color:#141524}'
 document.documentElement.append(style)
 const segmenters=new Map()
 let pending,serial=0,modeRuns=[]
 function language(parent){
  for(let el=parent;el;el=el.parentElement){
   const value=el.getAttribute('lang')||el.getAttribute('xml:lang')
   if(value)try{
    const tag=Intl.getCanonicalLocales(value.trim().replace(/_/g,'-'))[0]
    if(tag&&tag!=='und')return tag
   }catch{}
  }
  return ''
 }
 function locale(text,hint){
  // Script evidence also handles foreign passages under a page-wide lang.
  const sample=text.slice(0,1024)
  for(const [re,code] of scripts){
   if(re.test(sample))return hint.split('-')[0]===code?hint:code
  }
  if(/\p{Script=Han}/u.test(sample))return /^(zh|ja|yue|ko)(-|$)/.test(hint)?hint:'zh'
  if(hint)return hint
  if(sample.length>=24 && typeof globalThis.detect6590==='function'){
   const guess=globalThis.detect6590(sample)
   if(guess && guess!=='und')return guess
  }
  return navigator.language||'en'
 }
 const scripts=[
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u,'ja'],
  [/\p{Script=Thai}/u,'th'],[/\p{Script=Lao}/u,'lo'],
  [/\p{Script=Khmer}/u,'km'],[/\p{Script=Myanmar}/u,'my'],
  [/\p{Script=Hangul}/u,'ko']
 ]
 // Some engines expose Segmenter without the necessary dictionary data.
 const probes={zh:'我们喜欢学习中文',ja:'日本語を読みます',th:'ประเทศไทยมีภาษาไทย',lo:'ສະບາຍດີຂ້ອຍເປັນຄົນລາວ',km:'ប្រទេសកម្ពុជាមានភាសាខ្មែរ'}
 // Gecko can report isWordLike=false for the last word before punctuation.
 // Keep the engine's boundaries, but classify the actual text on both paths.
 const containsWord=part=>/[\p{L}\p{N}]/u.test(part.segment)
 function segmenter(tag){
  if(typeof Intl.Segmenter!=='function')return null
  if(!segmenters.has(tag)){
   try{
    const engine=new Intl.Segmenter(tag,{granularity:'word'})
    const probe=probes[tag.split('-')[0]]
    if(probe){
     const result=Array.from(engine.segment(probe)).filter(containsWord)
     if(result.length<2||result.every(part=>part.segment.length===1)){
      segmenters.set(tag,null)
      return null
     }
    }
    segmenters.set(tag,engine)
   }catch{segmenters.set(tag,null)}
  }
  return segmenters.get(tag)
 }
 // Join adjacent inline text without inserting spans or changing the document.
 function* runs(root){
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT)
  let run
  const skipped='script,style,noscript,textarea,select,[hidden],[contenteditable],nav'
  while(walk.nextNode()){
   const n=walk.currentNode
   if(n.nodeType===1){
    if(run&&(n.matches('br,img,hr,iframe,'+skipped)||!['inline','contents'].includes(getComputedStyle(n).display))){
     yield run;run=null
    }
    continue
   }
   const p=n.parentElement
   if(!p||!n.data||p.closest(skipped)||!p.getClientRects().length)continue
   const hint=language(p)
   let block=p
   while(block!==root&&block.parentElement&&['inline','contents'].includes(getComputedStyle(block).display))block=block.parentElement
   if(run&&(run.block!==block||run.hint!==hint)){yield run;run=null}
   if(!run)run={block,hint,text:'',nodes:[]}
   run.nodes.push({node:n,base:run.text.length})
   run.text+=n.data
  }
  if(run)yield run
 }
 function add(run,a,b){
  const nodes=run.nodes
  let k=run.cursor||0
  while(k+1<nodes.length&&nodes[k+1].base<=a)k++
  const start=nodes[k]
  while(k+1<nodes.length&&nodes[k+1].base<b)k++
  run.cursor=k
  words.push([start.node,a-start.base,run.text.slice(a,b),nodes[k].node,b-nodes[k].base])
 }
 function scan(m){
  words=[]
  const iterator=mode?modeRuns[Symbol.iterator]():runs(document.body)
  function resume(){
   const batch=[],segments=[]
   let size=0
   function request(){
    const request=++serial
    pending={request,complete(ranges){
     if(ranges.length!==batch.length)return port.postMessage({done:true,run:m.run})
     for(let j=0;j<batch.length;j++){
      const pairs=ranges[j]
      for(let k=0;k<pairs.length&&words.length<100000;k+=2)add(batch[j],pairs[k],pairs[k+1])
     }
     resume()
    }}
    port.postMessage({run:m.run,request,segments})
   }
   while(words.length<100000){
    const next=iterator.next()
    if(next.done)break
    const run=next.value
    run.cursor=0
    if(!run.text.trim())continue
    const tag=locale(run.text,run.hint)
    const engine=segmenter(tag)
    if(!engine||batch.length){
     batch.push(run);segments.push([tag,run.text]);size+=run.text.length
     if(size>=16384||batch.length>=64)return request()
    }else{
     for(const part of engine.segment(run.text)){
      if(containsWord(part))add(run,part.index,part.index+part.segment.length)
      if(words.length>=100000)break
     }
    }
   }
   if(batch.length)return request()
   i=m.i<words.length?m.i:0
   // Insertions before the highlighted word can shift its ordinal on a rescan.
   if(m.resume && lastRange && lastRange.startContainer.isConnected){
    const anchored=words.findIndex(w=>w[0]===lastRange.startContainer && w[1]===lastRange.startOffset)
    if(anchored>=0)i=anchored
   }
   show(m,true)
  }
  resume()
 }
 function show(m,center=false){
  if(!words[i])return port.postMessage({done:true,run:m.run})
  const [node,start,word,endNode,end]=words[i]
  if(!node.isConnected||!endNode.isConnected)return port.postMessage({done:true,run:m.run})
  const r=new Range()
  r.setStart(node,start)
  r.setEnd(endNode,end)
  if(window.Highlight&&CSS.highlights)CSS.highlights.set('b6590',new Highlight(r))
  else {const s=getSelection();s.removeAllRanges();s.addRange(r)}
  if(center){
   const b=r.getBoundingClientRect()
   const top=mode?mode.getBoundingClientRect().top+mode.clientHeight/2:innerHeight/2
   ;(mode||window).scrollBy({top:b.top+b.height/2-top,behavior:'instant'})
  }
  lastRange=r
  port.postMessage({run:m.run,i,word:word.slice(0,200),url:location.href})
  i++
  timer=setTimeout(()=>{try{show(m)}catch{port.postMessage({done:true,run:m.run})}},60000/m.speed)
 }
 port.onMessage.addListener(m=>{
  try{
   if(m.ranges){
    if(pending&&pending.request===m.request){
     const job=pending;pending=null;job.complete(m.ranges)
    }
    return
   }
   if(m.cmd==='html')return port.postMessage({html:document.documentElement.outerHTML.slice(0,5000000)})
   pending=null
   clearTimeout(timer)
   if(m.cmd==='mode'){
    lastRange=null
    if(mode){mode.remove();mode=null;modeRuns=[];return}
    const source=document.querySelector('article,main')||document.body
    const text=source.innerText
    mode=document.createElement('section')
    mode.style.cssText='position:fixed;inset:0;overflow:auto;z-index:2147483647;background:#fff9ed;color:#152435;padding:7vw;font:21px/1.7 serif;white-space:pre-wrap'
    mode.lang=language(source)
    mode.textContent=text
    // Map language boundaries back onto the unchanged plain-text reader view.
    let offset=0
    function line(end,hint){
     if(end>offset)modeRuns.push({text:text.slice(offset,end),hint,nodes:[{node:mode.firstChild,base:-offset}]})
     offset=end
    }
    const fallback=language(source)
    for(const run of runs(source)){
     const part=run.text.trim().replace(/\s+/g,' ')
     if(!part)continue
     const pos=text.indexOf(part,offset)
     if(pos<0)continue
     line(pos,fallback)
     line(pos+part.length,run.hint)
    }
    line(text.length,fallback)
    document.body.append(mode)
   }
   if(m.cmd==='start')scan(m)
  }catch{port.postMessage({done:true,run:m.run})}
 })
 port.onDisconnect.addListener(()=>clearTimeout(timer))
})()
