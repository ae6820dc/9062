"""Test independent PWA scopes and offline restart on the GitHub Pages path."""
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        return super().translate_path(path.removeprefix("/9062"))


def check(context, origin, number, offline):
    scope = f"{origin}/9062/news/{number}/7/"
    page = context.new_page()
    page.goto(scope + "index.html")
    page.wait_for_function("stories.length === 12 && !newButton.disabled")
    assert page.evaluate("navigator.serviceWorker.ready.then(r => r.scope)") == scope
    revision = page.evaluate("loadedBuild")
    name = f"9062-news-pwa:/9062/news/{number}/7/:{revision}"
    assert name in page.evaluate("caches.keys()"), name
    # Distinct values above Number.MAX_SAFE_INTEGER expose rounding and collisions.
    expected = str(2**64 + number)
    if offline:
        assert page.evaluate("batchDigits.textContent") == expected
        assert page.evaluate("mainCount.toString()") == expected
    else:
        session = context.new_cdp_session(page)
        session.send("Page.enable")
        errors = session.send("Page.getInstallabilityErrors")["installabilityErrors"]
        assert not errors, (number, errors)
        page.evaluate("n => { mainCount = BigInt(n) - 1n; incrementCounter(); }", expected)
    print(number, "offline restart" if offline else "installability", "OK", flush=True)
    page.close()


numbers = list(map(int, sys.argv[1:] or range(1, 41)))
with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with TemporaryDirectory() as profile:
        for offline in (False, True):
            browser = pw.chromium.launch_persistent_context(
                profile, executable_path="/usr/bin/chromium"
            )
            browser.set_offline(offline)
            for number in numbers:
                check(browser, f"http://127.0.0.1:{server.server_port}", number, offline)
            browser.close()
    server.shutdown()
