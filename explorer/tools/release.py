"""Run from repository root with a local HTTP server on 127.0.0.1:8231."""
import re, secrets, shutil
from pathlib import Path
from check import test, sync_playwright

root = Path('explorer')
versions = [5,5,5,5,3,5,3,5,4,5,5,4,7,4,4,4,None,2]
reference = (root/'1/5/sample1.html').read_text()
used = set()
for file in root.glob('*/*/sample*.html'):
    used.update(re.findall('[0-9a-f]{16}',file.read_text().lower()))

def fresh():
    while True:
        value = secrets.token_hex(8)
        if value not in used:
            used.add(value)
            return value

def section(s,start,end):
    return s[s.index(start):s.index(end,s.index(start))]

def upgrade(s,i):
    key = section(reference,'// Keep folder choices','function folderOrderKey')
    s = re.sub(r'function pathKey\(p=path\)\{.*?\}\n',lambda _:key,s,count=1,flags=re.S)
    form = "$('addressForm').onsubmit"
    copy = "$('copy').onclick"
    address = section(reference,form,copy).replace('128 binary',"${MAX_DEPTH-19} binary").replace("toast('Start","toast(`Start").replace("steps.');","steps.`);")
    if i==13:
        address=address.replace('parts.length>MAX_DEPTH','parts.length>MAX_DEPTH+1')
        # Permanent chess entries depend on the terminal choice, never the shared file key.
        s=s.replace("const match=/\\/(?:R|Result)(1[0-2]|[0-9])$/.exec(folder);",
                    "const match=folder===storedFolderKey() && /^Result(1[0-2]|[0-9])$/.exec(path.at(-1));")
        assert 'folder===storedFolderKey()' in s
    s=s.replace(section(s,form,copy),address)
    s=re.sub('(<label[^>]*for="address"[^>]*>)[^<]*',r'\1Path, starting with /Game. Press Enter to open.',s)
    s=s.replace('function locationTask(next,mode)','function locationTask(next,mode,entries=history,index=cursor)')
    s=s.replace('listMode:mode});','listMode:mode,entries,index});',1)
    restore=section(reference,'if(Array.isArray(state?.entries)','const [files,order]')
    linked='let historyNode=null' in s
    if linked:
        # Keep the linked history in memory. Persist single-step changes without recursive objects.
        s=s.replace('listMode:mode,entries,index','listMode:mode,entries:packHistory(entries),index')
        restore="""if(Array.isArray(state?.entries)&&Number.isInteger(state.index)){
  const nodes=[];
  for(const entry of state.entries){
    const parent=nodes.at(-1)??null;
    if(Array.isArray(entry)){
      if(!validPath(entry))break;
      nodes.push(historyLocation(entry));
    }else if(typeof entry==='string'){
      nodes.push({parent,symbol:entry,depth:(parent?.depth??0)+1});
    }else break;
  }
  if(nodes.length===state.entries.length && state.index in nodes &&
     JSON.stringify(historyPath(nodes[state.index]))===JSON.stringify(path)){
    history=nodes;cursor=state.index;historyNode=nodes[cursor];
  }
}
"""
        s=s.replace('function historyPath',"""function packHistory(entries){
  return entries.map((node,i)=>node && node.parent===(entries[i-1]??null)
    ? node.symbol : historyPath(node));
}
function historyPath""")
    pos=s.index('cursor=0;',s.index('async function initialize'))+len('cursor=0;')
    s=s[:pos]+'\n'+restore+s[pos:]
    for name in ['navigate','goBack','goForward']:
        start='function '+name+'('
        line=next(l for l in reference.splitlines() if l.startswith(start))
        line=line.replace("next.join('/')===path.join('/')","JSON.stringify(next)===JSON.stringify(path)")
        if linked:
            line=line.replace('entries.push([...next])','entries.push(historyLocation(next))').replace('next=history[cursor-1]','next=historyPath(history[cursor-1])').replace('next=history[cursor+1]','next=historyPath(history[cursor+1])').replace('render();','historyNode=history[cursor];render();')
        s=s.replace(section(s,start,'\n'),line)
    assert 'listMode:mode,entries' in s
    return s

ids=re.compile(r"""(id="programId">|data-storage-key="|(?:STORAGE_KEY|DATABASE_NAME)\s*=\s*')([0-9a-f]{16})""")
def build(browser,i,v):
    dest=root/str(i)/str(v)
    src=dest if i==1 else dest.parent/str(v-1)
    dest.mkdir(exist_ok=True)
    def links(s):
        return re.sub(f'explorer/{i}/[0-9]+/',f'explorer/{i}/{v}/',s)
    template=(src/'sample1.html').read_text()
    if i==18:
        for f in src.iterdir():
            if f.name.startswith('sample') or f.name=='readme.html':continue
            if f.suffix=='.png':shutil.copyfile(f,dest/f.name)
            else:
                data=links(f.read_text())
                if f.name=='prime-explorer.js':data=upgrade(data,i)
                (dest/f.name).write_text(data)
    elif i!=1:
        template=upgrade(template,i)
    title=re.search('<title>(.*?)</title>',template)[1]
    for n in range(1,25):
        f=dest/f'sample{n}.html'
        if i!=1 or n!=1:
            old=dict(ids.findall(f.read_text())) if f.exists() else {}
            data=links(template).replace('/sample1.html','/'+f.name)
            data=ids.sub(lambda m:m[1]+(old.get(m[1]) or fresh()),data)
            assert len(ids.findall(data))>=2
            f.write_text(data)
        if n==1:
            test(browser,f)
            print(dest,title,'PASS',flush=True)
    anchors='\n'.join(f'<li><a href="sample{n}.html">Sample {n}</a></li>' for n in range(1,25))
    (dest/'readme.html').write_text(f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · {i}/{v}</title>
<h1>{title} · {i}/{v}</h1>
<ul>
{anchors}
</ul></html>
""")

if __name__=='__main__':
    with sync_playwright() as w:
        browser=w.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        for i,v in enumerate(versions,1):
            if v is not None: build(browser,i,v)
