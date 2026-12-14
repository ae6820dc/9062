"""Fresh mobile profiles, deterministic generation, speech and counter rollover tests."""
import shutil
import sys
import tempfile
import threading
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright
from legacy import Handler
from upgrade import SEED, digest, ready


def check(page, url, expected):
    page.goto(url)
    ready(page)
    assert digest(page) == expected
    assert page.evaluate("""() => {
        for(let j = 0; j < cycleLimits.length; j++){
            const period = cycleLimits.slice(j).reduce((a,n) => a*(n+1n), 1n);
            batchesGenerated = period-1n;
            showBatchCount();
            if(cycleFields[j].textContent !== String(cycleLimits[j])) return false;
            batchesGenerated = period;
            showBatchCount();
            if(cycleFields[j].textContent !== '0') return false;
        }
        return !document.body.innerText.includes('undefined') &&
            document.querySelector('#settings-about-page code').textContent === config.programId;
    }""")
    page.wait_for_function("speechSynthesis.getVoices().length > 0")
    # Observe the native start event while forwarding the real utterance to Chromium.
    page.evaluate("""() => {
        window.started = false;
        const speak = speechSynthesis.speak.bind(speechSynthesis);
        speechSynthesis.speak = utterance => {
            utterance.addEventListener('start', () => window.started = utterance.voice?.lang || utterance.lang);
            speak(utterance);
        };
    }""")
    page.locator(".story-speaker").first.click()
    page.wait_for_function("window.started")
    assert page.evaluate("config.voices.some(pattern => pattern.test(window.started))")
    voice = page.evaluate("window.started")
    page.evaluate("openStory(0)")
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert page.evaluate("!playback && !speechSynthesis.speaking")
    page.reload()
    ready(page)
    assert page.evaluate("detail.open")
    print(url, voice, "OK", flush=True)


if __name__ == "__main__":
    hashes = Path(__file__).with_name("generated.sha256").read_text().splitlines()
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        site = Path(temp, "9062")
        site.mkdir()
        (site / "news").symlink_to(Path("news").resolve(), target_is_directory=True)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=temp)) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-speech-dispatcher"])
            context = browser.new_context(viewport={"width": 390, "height": 844})
            page = context.new_page()
            page.set_default_timeout(90000)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("dialog", lambda d: (errors.append(d.message), d.dismiss()))
            page.add_init_script(SEED)
            for edition in (sys.argv[1:] or range(1, 20)):
                i = int(edition)
                check(page, f"http://127.0.0.1:{server.server_port}/9062/news/{i}/4/", hashes[i-1].split()[0])
                assert not errors, errors
            browser.close()
            server.shutdown()
