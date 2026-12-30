(() => {
 if(window.__visual6590) return;
 let receive;
 const browser={runtime:{connectNative:()=>({
   onMessage:{addListener:fn=>receive=fn},
   onDisconnect:{addListener(){}},
   postMessage(m){
     if(m.done) chrome.webview.postMessage("done");
     if(m.segments) receive({request:m.request,ranges:m.segments.map(([,text])=>
       Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)).flatMap(x=>[x.index,x.index+x[0].length]))});
   }
 })}};
 /* READER */
 window.__visual6590=(cmd,speed)=>{
   receive({cmd,speed,i:0,resume:true,run:1});
 };
})();
