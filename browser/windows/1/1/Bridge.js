(() => {
 if(window.__visual6590) return;
 let receive;
 const browser={runtime:{connectNative:()=>({
   onMessage:{addListener:fn=>receive=fn},
   onDisconnect:{addListener(){}},
   postMessage(m){
     if(m.done) chrome.webview.postMessage("done");
     if(m.word && voice) speechSynthesis.speak(new SpeechSynthesisUtterance(m.word));
     if(m.segments) receive({request:m.request,ranges:m.segments.map(([,text])=>
       Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)).flatMap(x=>[x.index,x.index+x[0].length]))});
   }
 })}};
 let voice=false;
 /* READER */
 window.__visual6590=(cmd,speed,speak)=>{
   if(voice) speechSynthesis.cancel();
   voice=speak;
   receive({cmd,speed,i:0,resume:true,run:1});
 };
})();
