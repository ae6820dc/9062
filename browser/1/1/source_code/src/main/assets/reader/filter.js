let denied=new Set(['doubleclick.net','googlesyndication.com','adnxs.com','googleadservices.com'])
let allowed=new Set(), enabled=true
function link(){
 const port=browser.runtime.connectNative('filters')
 port.onMessage.addListener(m=>{
  enabled=m.enabled
  allowed=new Set(m.exceptions.split('\n'))
  if(m.hosts) denied=new Set(m.hosts.split('\n'))
 })
 port.onDisconnect.addListener(()=>setTimeout(link,2000))
}
link()
browser.webRequest.onBeforeRequest.addListener(r=>{
 if(!enabled || r.type==='main_frame')return {}
 try{
  if(allowed.has(new URL(r.documentUrl||r.originUrl).hostname))return {}
  let h=new URL(r.url).hostname
  while(h.includes('.')){
   if(denied.has(h))return {cancel:true}
   h=h.slice(h.indexOf('.')+1)
  }
 }catch{}
 return {}
},{urls:['<all_urls>']},['blocking'])
