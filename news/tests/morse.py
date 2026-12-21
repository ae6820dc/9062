"""Exercise the two-build PWA lifecycle and decode real offline exports."""
import base64
import datetime
import io
import os
import re
import subprocess
import sys
import threading
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
from mutagen.id3 import ID3
from PIL import Image

version = 7 if os.getenv("NEWS_VERSION") == "7" else 6
old = set()


class EditionHandler(SimpleHTTPRequestHandler):
    # Serve a synthetic previous revision until its worker controls the page.
    def log_message(self, *a):
        pass

    def do_GET(self):
        path = Path(self.translate_path(self.path))
        if path.is_dir():
            path /= "index.html"
        if path.name in ["index.html", "sw.js"] and path.parent in old:
            data = re.sub(b"[0-9a-f]{16}", b"0000000000000000", path.read_bytes())
            self.send_response(200)
            self.send_header("Content-type", self.guess_type(str(path)))
            self.end_headers()
            self.wfile.write(data)
        else:
            super().do_GET()


ThreadingHTTPServer.request_queue_size = 64
s = ThreadingHTTPServer(("127.0.0.1", 0), EditionHandler)
threading.Thread(target=s.serve_forever, daemon=True).start()


def run(i, c):
    d = Path(f"news/{i}/{version}").resolve()
    old.add(d)
    p = c.new_page()
    p.set_default_timeout(30000)
    errors = []
    p.on("pageerror", lambda error: errors.append(str(error)))
    dialogs = []

    # Reject the first reload after encoding, then accept the next one.
    def dialog(a):
        dialogs.append(a.type)
        if len(dialogs) > 2:
            a.accept()
        else:
            a.dismiss()

    p.on("dialog", dialog)
    e = p.evaluate
    w = p.wait_for_function
    p.goto(f"http://127.0.0.1:{s.server_port}/news/{i}/{version}/")
    w(
        "navigator.serviceWorker.controller && !checkingBuild && buildStatus.textContent===messages.current"
    )
    w("!newButton.disabled && stories.length===12")
    batch = e("JSON.stringify(stories)")
    assert e("loadedBuild") == "0" * 16
    e(
        """async()=> {
          await writeRecord("test-key","preserve");
          localStorage.setItem(newsConfig.keys.morseSettingsKey,JSON.stringify({speed:55,hz:650,volume:42}))
        }"""
    )
    old.remove(d)
    e("buildCheck.click()")
    w("!buildReload.hidden")
    e(
        """()=> {
          window.sample={title:"E",body:"SOS"};
          const b=morseButton(sample);
          document.body.append(b);
          b.click();
          buildReload.click()
        }"""
    )
    w("!!download")
    assert dialogs == ["alert"], dialogs
    e("buildReload.click()")
    w("!buildReload.disabled", timeout=45000)
    assert dialogs == ["alert", "confirm"], (dialogs, e("buildStatus.textContent"))
    with p.expect_navigation(timeout=45000):
        e("buildReload.click()")
    w("loadedBuild===availableBuild")
    assert e(
        "document.querySelector('body > div[role=status][style]')?.textContent.includes(loadedBuild) && morseSettings.speed===55 && document.querySelector('#news-build-id').textContent===loadedBuild"
    )
    c.set_offline(True)
    p.reload()
    w("!checkingBuild && buildStatus.textContent===messages.failed")
    assert e('readRecord("test-key")') == "preserve"
    assert e("async()=>JSON.stringify(await readRecord(storageKey))") == batch
    assert e("morseSettings.hz") == 650
    title = e('ui.language+" Á東 عִ😀"')
    e(
        """title=> {
          window.sample={title,body:"SOS"};
          const b=morseButton(sample);
          document.body.append(b);
          window.start=Date.now();
          b.click()
        }""",
        title,
    )
    w("!!download")
    name, bid, pid, app, lang, raw = e(
        """async()=> {
          const blob = await (await fetch(download.url)).blob();
          const raw = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          return [download.name, loadedBuild, newsConfig.programId, ui.appName, lang, raw];
        }"""
    )
    assert re.fullmatch(r"\d{13}\.mp3", name) and int(name[:13]) >= e("start")
    a = base64.b64decode(raw)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-xerror", "-i", "pipe:0", "-f", "null", "-"],
        input=a,
        check=True,
    )
    t = ID3(io.BytesIO(a), translate=False)
    assert t.version == (2, 3, 0)
    iso = "hun eng deu fra spa ita rus jpn lat ara zho kor heb fas vie nob pol por nep tur hin ell ukr nld swe fin dan ces slk ron bul srp hrv tha ind ben urd tam swa epo".split()[
        i - 1
    ]
    dt = datetime.datetime.fromtimestamp(int(name[:13]) / 1000, datetime.timezone.utc)
    for k, v in {
        "TIT2": title,
        "TPE1": pid,
        "TALB": app.split(" ", 1)[1],
        "TLAN": iso,
        "TXXX:Language": lang,
        "TXXX:Build ID": bid,
        "TXXX:Unix timestamp ms": name[:13],
        "TXXX:Version": f"{version}.0 R1",
        "TXXX:Generated UTC": dt.isoformat(timespec="milliseconds").replace(
            "+00:00", "Z"
        ),
        "TDAT": dt.strftime("%d%m"),
        "TIME": dt.strftime("%H%M"),
        "TYER": str(dt.year),
        "TIT3": "Morse Edition",
        "TCON": "Morse Code",
        "TSSE": "LAME MP3",
        "TENC": app.split(" ", 1)[1] + f" {version}.0 R1",
        "WOAS": f"https://ae6820dc.github.io/9062/news/{i}/{version}/",
    }.items():
        assert str(t[k]) == v, (k, t[k], v)
    assert (
        str(t.getall("COMM")[0]) == "55 WPM · 650 Hz · 42%"
        and t.getall("COMM")[0].lang == iso
    )
    im = Image.open(io.BytesIO(t.getall("APIC")[0].data))
    im.load()
    assert im.size == (512, 512) and im.format == "PNG"
    # Reuse the encoded Blob to isolate the cost of tagging a 256 MiB payload.
    # This measures JS heap change only, excluding native browser storage.
    mem = e(
        """async()=> {
          const audio=await(await fetch(download.url)).blob();
          const big=new Blob(Array(Math.ceil(268435456/audio.size)).fill(audio));
          const before=performance.memory.usedJSHeapSize;
          const tagged=await tagMorseMp3(big,sample,morseSettings,start);
          const delta=performance.memory.usedJSHeapSize-before;
          if(tagged.size<=big.size)throw Error();
          window.morseCover=async()=> { throw Error("Cover unavailable") };
          const fallback=await tagMorseMp3(audio,sample,morseSettings,start);
          if(fallback.size<=audio.size||fallback.size>=audio.size+2000)throw Error();
          return delta
        }"""
    )
    assert mem < 16000000
    assert not errors, errors
    print(i, lang, bid, mem, "OK")


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=["--no-sandbox", "--enable-precise-memory-info"],
    )
    failed = []
    for i in map(int, sys.argv[1:] or range(1, 21 if version == 7 else 41)):
        c = b.new_context(timezone_id="UTC")
        try:
            run(i, c)
        except Exception:
            failed.append(i)
            print(i, "FAIL")
            traceback.print_exc()
        finally:
            c.close()
    b.close()
    if failed:
        sys.exit(f"Failed editions {failed}")
