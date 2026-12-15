"""Replay a real update from the original R7 at the same origin. Run from repository root."""
import hashlib
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright
from legacy import Handler

BASE = "6cc48540a9aa92044a232546974a3cff2bd4344d"
SEED = """let rngSeed = 234;
Math.random = () => ((rngSeed = Math.imul(1664525, rngSeed) + 1013904223 >>> 0) / 4294967296);"""


def digest(page):
    return hashlib.sha256(page.evaluate("JSON.stringify(stories)").encode()).hexdigest()


def ready(page):
    page.wait_for_function("""document.querySelectorAll('article').length === 12 &&
        !document.querySelector('#new').disabled""")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")


def exercise(page, context, site, edition, origin):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.set_default_timeout(90000)
    page.add_init_script(SEED)
    folder = Path("news", str(edition), "4")
    url = f"{origin}/{folder}/"
    page.goto(url)
    ready(page)
    first = digest(page)
    count = page.evaluate("wordForms.length" if edition <= 12 else "words.length")
    if edition >= 13:
        # Original external scripts only arm reading-state when restoring an existing batch.
        page.reload()
        ready(page)
    page.evaluate("""() => {
        localStorage.setItem(batchCountKey, '511');
        setVisualSpeed(360);
        rememberVisual(stories[0], 9);
        openStory(0);
    }""")
    page.wait_for_function("""openNewsDB().then(db => new Promise(resolve => {
        const name = db.objectStoreNames[0];
        const req = db.transaction(name).objectStore(name).get(visualProgressKey);
        req.onsuccess = () => resolve(req.result?.positions[0] === 9);
    }))""")
    shutil.copytree(folder, site / folder, dirs_exist_ok=True)
    page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => true)")
    page.wait_for_function("""caches.keys().then(keys => keys.length === 1 &&
        keys[0].includes(':core-'))""")
    page.reload()
    ready(page)
    assert digest(page) == first
    assert page.evaluate("""detail.open && visualPosition(stories[0]) === 9 &&
        visualSpeed === 360 && batchesGenerated === 511n && words.length === config.size &&
        getComputedStyle(document.body).direction === config.direction""")
    assert page.evaluate("words.length") == count
    floating = page.locator("#detail .floating-reader")
    floating.click()
    page.wait_for_function("visualProgress[0] > 9")
    floating.click()
    pos = page.evaluate("visualProgress[0]")
    assert not page.locator(".visual-word-active").count()
    page.reload()
    ready(page)
    assert page.evaluate("visualProgress[0]") == pos
    floating.click()
    assert page.locator(".visual-word-active").count() == 1
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert page.evaluate("!visualSession")
    page.click("#close")
    page.click("#settings-open")
    page.click("#settings-about-open")
    assert "4.0 · R7" in page.inner_text("#settings-about-page")
    page.click("#about-back")
    page.click("#settings-speed-open")
    assert page.evaluate("""speedInput.min === '10' && speedInput.max === '1200' &&
        speedInput.step === '10' && speedInput.defaultValue === '120' &&
        ui.minimum.startsWith('10 ') && ui.maximum.startsWith('1200 ') &&
        ui.reset.includes('(120)')""")
    for speed in (10, 20, 1200):
        page.locator("#visual-speed").fill(str(speed))
        assert page.evaluate("""n => visualSpeed === n &&
            localStorage.getItem(visualSpeedKey) === String(n) &&
            speedOutput.textContent === n + ui.rate + Math.round(60000 / n) + ui.ms""", speed)
    page.click("#speed-reset")
    assert page.evaluate("""visualSpeed === 120 && speedInput.value === '120' &&
        localStorage.getItem(visualSpeedKey) === '120'""")
    page.click("#settings-close")
    page.fill("#search", "ZZZZZZZZZZZZZZZ")
    assert not page.locator("article").count()
    page.fill("#search", page.evaluate("stories[0].title.slice(0,30)"))
    assert page.locator("article").count() == 1
    page.fill("#search", "")
    page.evaluate("""navigator.share = async s => window.shared = s;
        document.querySelector('.actions button:last-child').click()""")
    assert page.evaluate("shared.text.includes(stories[0].body)")
    page.set_viewport_size({"width": 375, "height": 812})
    assert page.evaluate("document.documentElement.scrollWidth <= 375")
    page.locator(".actions button:nth-child(3)").first.click()
    page.click("#close")
    page.evaluate("rngSeed = 234")
    page.click("#new")
    ready(page)
    assert digest(page) == first, "Changed generation sequence"
    assert page.evaluate("""batchesGenerated === 512n && cycleFields[4].textContent === '0' &&
        cycleFields[3].textContent === '1'""")
    page.click("#new")
    ready(page)
    fresh = digest(page)
    assert fresh != first
    context.set_offline(True)
    page.goto(url + "index.html")
    ready(page)
    assert fresh == digest(page) and page.evaluate("batchesGenerated === 513n")
    assert not errors, errors
    print(folder, count, first, "OK", flush=True)


if __name__ == "__main__":
    editions = list(map(int, sys.argv[1:])) or list(range(1, 20))
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        site = Path(temp, "9062")
        archive = Path(temp, "baseline.tar")
        subprocess.run(["git", "archive", "-o", archive, BASE, *[f"news/{i}/4" for i in editions]], check=True)
        with tarfile.open(archive) as source:
            source.extractall(site, filter="data")
        archive.unlink()
        with ThreadingHTTPServer(("127.0.0.1", 0), lambda *args: Handler(*args, directory=temp)) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
            for edition in editions:
                context = browser.new_context(viewport={"width": 1280, "height": 800})
                exercise(context.new_page(), context, site, edition, f"http://127.0.0.1:{server.server_port}/9062")
                context.close()
            browser.close()
            server.shutdown()
