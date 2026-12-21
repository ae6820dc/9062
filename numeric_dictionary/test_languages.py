"""Run from numeric_dictionary with Chromium and Playwright installed."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os, tempfile


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=Path.cwd().parent.parent, **kwargs)

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/9062/numeric_dictionary/"
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    context = pw.chromium.launch_persistent_context(
        tmp,
        headless=False,
        env=dict(os.environ, HOME=tmp, XDG_DATA_HOME=tmp + "/data"),
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox", "--ozone-platform=headless"],
    )
    errors = []
    for n in range(1, 11):
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        url = base + f"{n}/1/"
        page.goto(url + "index.html")
        expect(page.locator("#offline")).to_have_text(
            "Offline szótár mentve", timeout=30000
        )
        expect(page.locator("#q1")).to_have_value("alma")
        word = page.input_value("#q2")
        assert word and page.locator("#q2").get_attribute("dir") == (
            "rtl" if n == 9 else "ltr"
        )
        for width in [320, 768, 1440]:
            page.set_viewport_size(dict(width=width, height=800))
            assert page.evaluate(
                "document.documentElement.scrollWidth <= innerWidth"
            ), (n, width)
        c = context.new_cdp_session(page)
        assert not c.send("Page.getAppManifest")["errors"]
        assert not c.send("Page.getInstallabilityErrors")[
            "installabilityErrors"
        ], c.send("Page.getInstallabilityErrors")
        manifest_id = url + "index.html"
        c.send(
            "PWA.install",
            dict(manifestId=manifest_id, installUrlOrBundleUrl=manifest_id),
        )
        c.send("PWA.getOsAppState", dict(manifestId=manifest_id))
        context.set_offline(True)
        page.goto(url)
        expect(page.locator("#q1")).to_have_value("alma")
        page.fill("#q0", "10")
        expect(page.locator("#q1")).to_have_value("vár")
        page.click("#next")
        expect(page.locator("#q0")).to_have_value("11")
        page.fill("#q2", word)
        expect(page.locator("#q1")).to_have_value("alma")
        page.fill("#q1", "ház")
        expect(page.locator("#q0")).to_have_value("2")
        page.goto(url + "install.html")
        expect(page.locator("#installHelp")).to_be_visible()
        context.set_offline(False)
        c.send("PWA.uninstall", dict(manifestId=manifest_id))
        page.close()
        print(n, word, "OK", flush=True)
    assert not errors, errors
    context.close()
server.shutdown()
