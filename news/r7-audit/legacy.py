"""Check the localStorage fallback and PWA eligibility in a temporary normal profile."""
import json
import re
import shutil
import sys
import tempfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(context, origin, folder):
    config = (folder / "config.js").read_text()
    keys = dict(re.findall(r'(\w+): "([0-9A-F]{16})"', config))
    title = "Legacy"
    story = dict(title=title, body="One two three", category="Old", symbol="🌍")
    data = {
        keys["storageKey"]: json.dumps([story]),
        keys["visualProgressKey"]: json.dumps({"0": dict(title=title, index=2)}),
        keys["readingKey"]: json.dumps(dict(query="Leg", article=dict(index=0, title=title, top=0))),
        keys["visualSpeedKey"]: "470",
        keys["batchCountKey"]: "99999999999999999999",
    }
    page = context.new_page()
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    cdp = context.new_cdp_session(page)
    page.add_init_script(f"""if (!localStorage.getItem('{keys["storageKey"]}'))
        Object.assign(localStorage, {json.dumps(data)});""")
    page.goto(origin + "/" + str(folder) + "/")
    for attempt in range(2):
        page.wait_for_function("document.querySelector('#new')?.disabled === false")
        assert page.evaluate("""detail.open && search.value === 'Leg' &&
            visualSpeed === 470 && batchesGenerated === 99999999999999999999n &&
            visualPosition(stories[0]) === 2 && stories.length === 1""")
        assert page.evaluate("readRecord(storageKey)") == [story]
        assert page.evaluate("localStorage.getItem(storageKey)") == data[keys["storageKey"]]
        assert page.evaluate("localStorage.getItem(visualProgressKey)") == data[keys["visualProgressKey"]]
        page.evaluate("navigator.serviceWorker.ready.then(() => true)")
        if not attempt:
            page.reload()
    result = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
    print(folder, "legacy OK", result, errors, flush=True)
    assert not result and not errors
    page.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        site = Path(temp, "site", "9062")
        site.mkdir(parents=True)
        (site / "news").symlink_to(Path("news").resolve(), target_is_directory=True)
        handler = partial(Handler, directory=site.parent)
        # Match the deployed path so the manifest id and start URL have the same scope.
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            context = pw.chromium.launch_persistent_context(
                str(Path(temp, "profile")), executable_path=shutil.which("chromium")
            )
            for edition in (sys.argv[1:] or range(1, 20)):
                check(context, f"http://127.0.0.1:{server.server_port}/9062", Path("news", str(int(edition)), "4"))
            context.close()
            server.shutdown()
