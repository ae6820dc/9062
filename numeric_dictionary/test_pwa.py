"""Serve repository parent on localhost:8192, run with Playwright & Chromium."""

from itertools import permutations
from playwright.sync_api import sync_playwright, expect
import os, tempfile

base = "http://localhost:8192/9062/"
paths = ["", "numeric_dictionary/1/1/", "numeric_dictionary/2/1/"]
starts = [base + p + "index.html" for p in paths]
ids = [base, *starts[1:]]


def functional(p):
    p.set_viewport_size(dict(width=375, height=812))
    expect(p.locator("#offline")).to_have_text("Offline szótár mentve")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    q = [p.locator("#q" + str(i)) for i in range(3)]
    for col, value, other, result in [
        (0, "2", 2, "Haus"),
        (2, "apfel", 1, "alma"),
        (1, "vár", 2, "Burg"),
    ]:
        q[col].fill(value)
        expect(q[other]).to_have_value(result)
    p.locator("#results button").filter(has_text="warten").first.click()
    expect(q[0]).to_have_value("11")
    q[0].fill("28")
    expect(p.locator("#status")).to_have_text("Nincs találat.")
    q[0].fill("11")
    expect(q[2]).to_have_value("warten")
    p.click("#prev")
    expect(q[0]).to_have_value("10")
    p.click("#next")
    expect(q[0]).to_have_value("11")
    p.evaluate(
        """()=>{window.spoken=[];speechSynthesis.speak=u=>spoken.push(u.lang);navigator.clipboard.writeText=async t=>window.copied=t}"""
    )
    for lang in ["Magyar", "Német"]:
        p.click('[title="' + lang + ' felolvasása"]')
    assert p.evaluate("spoken") == ["hu-HU", "de-DE"]
    p.click("#copyAll")
    assert p.evaluate("copied") == "11 · vár · warten"
    p.click("#random")
    p.wait_for_function("!document.querySelector('#copyAll').disabled")
    last = q[0].input_value()
    p.reload()
    expect(q[0]).to_have_value(last)
    p.click("#menu")
    p.click("[data-page=stats]")
    expect(p.locator("dd").nth(1)).to_have_text("1")
    p.once("dialog", lambda dialog: dialog.accept())
    p.click("#reset")
    expect(p.locator("dd").nth(1)).to_have_text("0")
    p.keyboard.press("Escape")


def run(b, order):
    p = b.new_page()
    c = b.new_cdp_session(p)
    for i in order:
        p.goto(starts[i])
        p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        assert not c.send("Page.getAppManifest")["errors"]
        assert not c.send("Page.getInstallabilityErrors")["installabilityErrors"]
        c.send("PWA.install", dict(manifestId=ids[i], installUrlOrBundleUrl=starts[i]))
        if i == 2:
            functional(p)
    assert len(p.evaluate("caches.keys()")) == 3
    assert sorted(
        p.evaluate(
            "navigator.serviceWorker.getRegistrations().then(rs=>rs.map(r=>r.scope))"
        )
    ) == sorted([starts[0], base + paths[1], base + paths[2]])
    for i in order:
        c.send("PWA.getOsAppState", dict(manifestId=ids[i]))
        target = c.send("PWA.launch", dict(manifestId=ids[i]))["targetId"]
        assert (
            c.send("Target.getTargetInfo", dict(targetId=target))["targetInfo"]["url"]
            == starts[i]
        )
        p.goto(starts[i])
        p.evaluate("navigator.serviceWorker.ready.then(r=>r.update()).then(()=>true)")
    b.set_offline(True)
    for i in order:
        p.goto(starts[i])
        if i:
            expect(p.locator("#q1")).not_to_have_value("")
            p.fill("#q0", "2")
            expect(p.locator("#q2")).to_have_value("Haus" if i == 2 else "house")
        else:
            expect(p.locator("#list a").first).to_be_visible()
    b.set_offline(False)
    for k, i in enumerate(order):
        c.send("PWA.uninstall", dict(manifestId=ids[i]))
        for j in order[k + 1 :]:
            c.send("PWA.getOsAppState", dict(manifestId=ids[j]))
    print(order, "OK", flush=True)


with sync_playwright() as pw:
    for order in permutations(range(3)):
        with tempfile.TemporaryDirectory() as tmp:
            b = pw.chromium.launch_persistent_context(
                tmp,
                executable_path="/usr/bin/chromium",
                headless=False,
                args=["--ozone-platform=headless"],
                env=dict(os.environ, HOME=tmp, XDG_DATA_HOME=tmp + "/data"),
            )
            try:
                run(b, order)
            finally:
                b.close()
