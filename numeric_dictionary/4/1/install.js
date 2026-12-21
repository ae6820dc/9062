(() => {
  const button = document.querySelector("#install");
  const help = document.querySelector("#installHelp");
  const menuLink = document.querySelector('a[href="./install.html"]');
  menuLink?.addEventListener("click", (event) => {
    if (!pending) return;
    event.preventDefault();
    document.querySelector("#settings").hidePopover();
    button.click();
  });
  const standalone = matchMedia("(display-mode: standalone)");
  let pending;
  let installed = false;
  function refresh() {
    button.hidden =
      installed ||
      standalone.matches ||
      navigator.standalone === true ||
      !pending;
    if (help && (installed || !button.hidden))
      help.textContent = installed
        ? "A böngésző elfogadta a telepítést."
        : "A böngésző felajánlotta az önálló telepítést.";
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pending = event;
    refresh();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    pending = null;
    refresh();
  });
  standalone.addEventListener("change", refresh);
  button.onclick = async () => {
    if (!pending) return;
    const event = pending;
    pending = null;
    button.disabled = true;
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") {
        installed = true;
      }
    } catch (error) {
      console.warn(error);
    } finally {
      button.disabled = false;
      refresh();
      if (!installed && !pending) {
        if (help)
          help.textContent = "Újabb próbához nyisd meg a böngésző menüjét.";
        else
          document.querySelector("#status").textContent =
            "A telepítés a Beállításokból is elérhető.";
      }
    }
  };
  refresh();
  if ("serviceWorker" in navigator)
    navigator.serviceWorker
      .register("./sw.js", { scope: "./", updateViaCache: "none" })
      .catch(
        () =>
          ((help || document.querySelector("#status")).textContent =
            "Az offline mentés sikertelen."),
      );
})();
