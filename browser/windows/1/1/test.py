"""python test.py <published directory>"""
import sys,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1])
js=(base/'Bridge.js').read_text().replace('/* READER */',';\n'.join((base/'reader'/name).read_text() for name in ['detect.js','reader.js'])+';')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page()
    p.set_content('<article lang="hu">Első második harmadik</article>')
    p.evaluate('window.chrome.webview={postMessage:s=>window.result=s}')
    p.add_script_tag(content=js)
    p.evaluate("window.__visual6590('start',120,false)")
    word="Array.from(CSS.highlights.get('b6590'))[0].toString()"
    assert p.evaluate(word)=='Első'
    p.wait_for_function(word+"==='második'")
    p.evaluate("window.__visual6590('stop',120,false)")
    p.evaluate("window.__visual6590('start',120,false)")
    assert p.evaluate(word)=='második'
    p.wait_for_function("window.result==='done'")
    p.evaluate("window.__visual6590('mode',120,false)")
    assert p.inner_text('section')=='Első második harmadik'
    browser.close()
    print('PASS Visual Reader')
