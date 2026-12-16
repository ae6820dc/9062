from playwright.sync_api import sync_playwright
def test(browser,f):
 p=browser.new_page()
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto('http://127.0.0.1:8231/'+str(f))
 p.wait_for_function('()=>ready&&!busy',timeout=4000)
 ev=p.evaluate
 ev("""async()=>{
 const check=x=>{if(!x)throw Error(pathKey()+' '+path.slice(-3))};
 const choices=typeof chessFolders==='undefined'?explorerFolders:chessFolders;const base=['Game',...'123456789012345678'], [a,b]=choices;
 await navigate(base);const k=pathKey()+'/';
 await enter(a);await enter(a);check(pathKey()===k+'1/0/');
 $('newFile').click();$('fileName').value='test.txt';await $('fileForm').onsubmit({preventDefault(){}});
 check(currentFiles.length===1);
 await goBack();check(!currentFiles.length);await enter(b);check(pathKey()===k+'1/1/'&&!currentFiles.length);
 await navigate(base);await enter(b);await enter(b);check(currentFiles[0].name==='test.txt');
 await goBack();await goForward();await enter(a);await enter(b);check(pathKey()===k+'1/0/1/1/');
 }""")
 p.reload();p.wait_for_function('()=>ready&&!busy')
 ev('''async()=>{
 await goBack();if(!pathKey().endsWith('/1/0/1/'))throw Error('reload back');
 await goForward();if($('address').value!==pathKey())throw Error('address');
 }''')
 with p.expect_download(timeout=5000) as download:
  ev('()=>exportHtml()')
 exported=download.value.path().read_text().replace('<wbr>','')
 assert 'test.txt' in exported and '/1/0/' in exported,f
 ev("""async()=>{
 const choices=typeof chessFolders==='undefined'?explorerFolders:chessFolders;await enter(choices[0]);if(!pathKey().endsWith('/1/0/1/1/0/'))throw Error(pathKey());
 const base=path.slice(0,19);
 await navigate([...base,...Array(MAX_DEPTH-19).fill(choices[0])]);await enter(choices[1]);
 if(path.length!==MAX_DEPTH||validPath([...path,choices[0]]))throw Error('limit');
 }""")
 ev("""async()=>{
 const base=path.slice(0,19);
 await navigate(base);await enter(playerFolders[0]);await enter(playerFolders[0]);
 if(!pathKey().endsWith("/1/0/")||!currentFiles.some(f=>f.name==="test.txt"))throw Error("player");
 const results=typeof RESULTS!=="undefined"?RESULTS:typeof resultFolders==="undefined"?[]:resultFolders;
 for(const [i,r] of results.entries()){
   await navigate(base);await enter(r);await enter(playerFolders[0]);
   if(path.at(-1)!==r||!pathKey().endsWith("/1/"))throw Error("terminal "+r);
   if(typeof RESULT_FILES!=="undefined"){
     if(currentFiles[0].name!==RESULT_FILES[i]||!reservedFile(storedFolderKey(),RESULT_FILES[i]))throw Error("protected");
   }
 }
 }""")
 assert not errors,errors
 p.context.close()
