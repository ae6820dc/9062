"""Run from the repository root with Playwright and system Chromium."""
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ready(page):
    page.wait_for_function("stories.length === 12 && !newButton.disabled")


def check(context, number, port):
    page = context.new_page()
    url = f"http://127.0.0.1:{port}/news/{number}/7/"
    page.goto(url)
    ready(page)
    assert page.evaluate("mainCount === 0n && document.dir === config.direction")
    page.click("#new")
    page.wait_for_function("mainCount === 1n")
    title = page.evaluate("stories[0].title")
    page.evaluate("""() => {
        setVisualSpeed(10);
        const b = document.querySelector("article .visual-reader");
        b.click();
        b.click();
        b.click();
        b.click();
    }""")
    assert page.evaluate("mainCount === 2n && visualProgress[0] === 0")
    page.reload()
    ready(page)
    assert page.evaluate("stories[0].title") == title
    assert page.evaluate("mainCount === 2n && visualProgress[0] === 0")
    page.close()
    page = context.new_page()
    page.goto(url)
    ready(page)
    assert page.evaluate("""() => {
        const b = document.querySelector("article .visual-reader");
        b.click();
        b.click();
        return mainCount === 2n && autoScroll;
    }""")
    page.evaluate("""() => {
        // Advance the actual reader one fragment at a time without wall-clock races.
        const schedule = window.setTimeout;
        let next;
        window.setTimeout = (fn, delay, ...args) => {
            if (fn.name === "step" && delay === 6000) next = fn;
            else return schedule(fn, delay, ...args);
        };
        const h = document.createElement("div"), p = document.createElement("p");
        h.style.cssText = "width:45px;word-break:break-all;font:20px monospace";
        h.textContent = "abcdefghijklmno! xyz";
        const story = {titleLengths: "15,2,3"};
        stories.push(story);
        const button = visualButton(h, p, story);
        document.body.append(h, p, button);
        button.click();
        next();
        if (mainCount !== 3n) throw Error("split word");
        button.click();
        button.click();
        if (mainCount !== 3n) throw Error("resume");
        for (let i=0; i<20 && mainCount===3n; i++) next();
        if (mainCount !== 4n || visualProgress[12] !== 1 || h.querySelectorAll("span").length !== 2) throw Error("next word");
        button.click();
        window.setTimeout = schedule;
        const last = [...document.querySelectorAll("article .visual-reader")].at(-1);
        window.scrollTo(0, document.documentElement.scrollHeight);
        last.click();
        last.click();
        if (mainCount !== 5n || visualProgress[11] !== 0 ||
            cycleFields[4].textContent !== "5") throw Error("last article");
        const limits = [536870911n,16777215n,524287n,16383n,511n];
        if (cycleFields.length !== 5) throw Error("fields");
        let period = 1n;
        for (let i=4; i>=0; i--) {
            period *= limits[i]+1n;
            mainCount = period-2n;
            incrementCounter();
            if (cycleFields[i].textContent !== String(limits[i])) throw Error("limit");
            incrementCounter();
            if (cycleFields[i].textContent !== "0" || batchDigits.textContent !== String(period)
                || (i && cycleFields[i-1].textContent !== "1")) throw Error("carry");
        }
    }""")
    print(number, page.evaluate("lang"), "OK", flush=True)
    page.close()


with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    context = browser.new_context(viewport={"width": 390, "height": 844})
    for number in map(int, sys.argv[1:] or range(1, 41)):
        check(context, number, server.server_port)
    browser.close()
    server.shutdown()
