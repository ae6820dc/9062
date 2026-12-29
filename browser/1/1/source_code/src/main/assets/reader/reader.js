(()=>{
 const port=browser.runtime.connectNative('reader')
 let timer,words=[],i=0,lastScroll=0,mode
 addEventListener('touchmove',()=>lastScroll=Date.now(),{passive:true})
 const style=document.createElement('style')
 style.textContent='::highlight(b6590){background:#ffe168;color:#141524}'
 document.documentElement.append(style)
 function scan(){
  words=[]
  const walk=document.createTreeWalker(mode||document.body,NodeFilter.SHOW_TEXT)
  while(walk.nextNode()){
   const n=walk.currentNode,p=n.parentElement
   if(!p||p.closest('script,style,noscript,textarea,select,[hidden],[contenteditable],nav')||!p.getClientRects().length)continue
   for(const m of n.data.matchAll(/\S+/gu)){
    words.push([n,m.index,m[0]])
    if(words.length>=100000)return
   }
  }
 }
 function show(m){
  if(!words[i])return port.postMessage({done:true})
  const [node,start,word]=words[i]
  if(!node.isConnected)return port.postMessage({done:true})
  const r=new Range()
  r.setStart(node,start)
  r.setEnd(node,start+word.length)
  if(window.Highlight&&CSS.highlights)CSS.highlights.set('b6590',new Highlight(r))
  else {const s=getSelection();s.removeAllRanges();s.addRange(r)}
  const b=r.getBoundingClientRect()
  if(Date.now()-lastScroll>4000&&(b.top<0||b.bottom>innerHeight)){
   if(mode)mode.scrollTop+=b.top-innerHeight/3
   else scrollBy(0,b.top-innerHeight/3)
  }
  port.postMessage({i,word:word.slice(0,200),url:location.href})
  i++
  timer=setTimeout(()=>{try{show(m)}catch{port.postMessage({done:true})}},60000/m.speed)
 }
 port.onMessage.addListener(m=>{
  try{
   if(m.cmd==='html')return port.postMessage({html:document.documentElement.outerHTML.slice(0,5000000)})
   clearTimeout(timer)
   if(m.cmd==='mode'){
    if(mode){mode.remove();mode=null;return}
    const text=(document.querySelector('article,main')||document.body).innerText
    mode=document.createElement('section')
    mode.style.cssText='position:fixed;inset:0;overflow:auto;z-index:2147483647;background:#fff9ed;color:#152435;padding:7vw;font:21px/1.7 serif;white-space:pre-wrap'
    mode.textContent=text
    document.body.append(mode)
   }
   if(m.cmd==='start'){scan();i=m.i<words.length?m.i:0;show(m)}
  }catch{port.postMessage({done:true})}
 })
 port.onDisconnect.addListener(()=>clearTimeout(timer))
})()
