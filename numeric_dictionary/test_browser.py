"""python -m pip install playwright; provide CHROMIUM or use /usr/bin/chromium."""

from playwright.sync_api import sync_playwright, expect
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import os, json, time
from pathlib import Path


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/1/1/index.html"
data = json.loads(Path("1/1/pairs.json").read_text())
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    ctx = b.new_context(permissions=["clipboard-write", "clipboard-read"])
    ctx.add_init_script("speechSynthesis.speak=u=>window.spoken=[u.text,u.lang,u.rate]")
    p = ctx.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def click(s):
        p.locator(s).click(timeout=4000)

    def check(i):
        for j, s in enumerate([str(i), *data[i - 1]]):
            expect(p.locator("#q" + str(j))).to_have_value(s)

    def menu(s):
        click("#menu")
        click('[data-page="' + s + '"]')

    t = time.monotonic()
    p.goto(url)
    check(1)
    print("ready ms", round(1000 * (time.monotonic() - t)))
    for w in [320, 768, 1024, 1440]:
        p.set_viewport_size({"width": w, "height": 750})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), w
    p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    ctx.set_offline(True)
    p.reload()
    check(1)
    click("#prev")
    check(len(data))
    click("#next")
    check(1)
    p.fill("#q0", "3")
    check(3)
    p.fill("#q1", "vár")
    check(10)
    click("#results button:nth-of-type(2)")
    check(11)
    p.fill("#q2", "apple")
    check(1)
    p.fill("#q1", "kutya")
    check(3)
    for i, expected in enumerate(["3", "kutya", "dog"]):
        click("article:nth-child(" + str(i + 1) + ") button:last-child")
        p.wait_for_function(
            "async v=>(await navigator.clipboard.readText())===v",
            arg=expected,
            timeout=3000,
        )
    click("#copyAll")
    p.wait_for_function(
        "async ()=>(await navigator.clipboard.readText())==='3 · kutya · dog'",
        timeout=3000,
    )
    menu("speed")
    p.locator("input[type=range]").press("ArrowRight")
    click("#speed form button")
    p.reload()
    check(3)
    for lab, lang, word in [("Magyar", "hu-HU", "kutya"), ("Angol", "en-GB", "dog")]:
        click('[title="' + lab + ' felolvasása"]')
        spoken = p.evaluate("spoken")
        print(spoken)
        assert spoken[:2] == [word, lang] and abs(spoken[2] - 1.1) < 1e-6
    click("#random")
    p.wait_for_function("!document.querySelector('#copyAll').disabled")
    i = int(p.input_value("#q0"))
    check(i)
    menu("stats")
    expect(p.locator("dd").first).to_have_text("4")
    expect(p.locator("dd").nth(1)).to_have_text("1")
    p.once("dialog", lambda d: d.dismiss())
    click("#reset")
    expect(p.locator("dd").first).to_have_text("4")
    p.once("dialog", lambda d: d.accept())
    click("#reset")
    expect(p.locator("dd").first).to_have_text("0")
    p.reload()
    check(i)
    p.goto(url.replace("index.html", "") + "#2")
    check(2)
    # Offline installation help and a simulated browser prompt.
    click("#menu")
    click('#settings a[href="./install.html"]')
    expect(p.locator("#installHelp")).to_be_visible()
    p.evaluate("""() => {
        const event = new Event("beforeinstallprompt", {cancelable:true});
        event.prompt = async () => window.prompts = (window.prompts || 0) + 1;
        event.userChoice = Promise.resolve({outcome:"accepted"});
        dispatchEvent(event);
    }""")
    click("#install")
    assert p.evaluate("window.prompts") == 1
    expect(p.locator("#install")).to_be_hidden()
    assert not errors, errors
    print(
        "offline, search, clipboard, speech arguments, navigation, storage, stats OK",
        b.version,
    )
    b.close()
server.shutdown()
