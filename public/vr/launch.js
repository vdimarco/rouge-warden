// Run independently of Three.js and the title, which installed launches hide.
(() => {
  let ready = false;
  function failed(reason) {
    if (ready || document.getElementById("launchFailure")) return;
    const panel = document.createElement("dialog");
    panel.id = "launchFailure";
    panel.setAttribute("aria-labelledby","failureTitle");
    panel.style.cssText = "position:fixed;inset:0;margin:auto;box-sizing:border-box;max-height:90dvh;width:min(24rem,90vw);overflow:auto;padding:22px;background:#21162e;color:#fff4de;border:3px solid #ffbd43;border-radius:12px;font:600 17px/1.4 system-ui;display:block;text-align:left";
    panel.innerHTML = '<h1 id="failureTitle" style="margin:0;font:700 26px/1.15 system-ui">City unavailable</h1>' +
      '<p style="font:inherit;color:inherit;text-align:left"></p><button style="font:inherit;background:#ffcb42;color:#20152f;padding:12px;border-radius:6px">Try again</button>' +
      '<a style="color:#fff4de;padding:12px;display:inline-block" href="/">Exit to arcade</a>';
    panel.querySelector("p").textContent = /webgl|context/i.test(reason)
      ? "This game needs WebGL 2. Close other 3D apps or enable graphics acceleration in your browser, then try again."
      : "The game couldn't load. Check your connection and try again.";
    panel.querySelector("button").onclick = () => location.reload();
    panel.oncancel = e => e.preventDefault();
    document.body.append(panel);
    panel.showModal();
  }
  window.swingLaunch = { failed, ready() { ready = true; } };
  addEventListener("error", e => {
    if (e.target?.matches?.('script[type="module"]') || e.error) failed(e.message || "");
  },true);

  if (!("serviceWorker" in navigator) || /[?&](emulate|nosw)(=|&|$)/.test(location.search)) return;
  const sw = navigator.serviceWorker;
  let applying = false;
  // Offer a complete release on the title or in the ride's pause menu.
  // Another tab can accept it without interrupting the current run.
  function offer(worker) {
    const menu = document.querySelector("#title .menu,dialog .actions");
    if (!menu || document.getElementById("updateBuild")) return;
    const button = document.createElement("button");
    button.id = "updateBuild";
    button.className = "btn";
    button.textContent = "Update & reload";
    button.style.cssText = "background:#ffd047;color:#21162e;min-height:44px;grid-column:1/-1";
    button.onclick = () => {
      if (worker?.state !== "installed") { location.reload(); return; }
      applying = button.disabled = true;
      worker.postMessage("activate");
    };
    menu.prepend(button);
  }
  sw.addEventListener("controllerchange", () => {
    if (applying) location.reload();
    else if (controlled) offer();
    controlled = true;
  });
  let controlled = !!sw.controller;
  addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" });
      function check() {
        if (reg.waiting && sw.controller) offer(reg.waiting);
        const next = reg.installing;
        if (next) next.addEventListener("statechange", () => {
          if (next.state === "installed" && sw.controller) offer(next);
        });
      }
      reg.addEventListener("updatefound", check);
      check();
      let checked = Date.now();
      const refresh = () => { checked = Date.now(); reg.update().catch(() => {}); };
      addEventListener("online",refresh);
      addEventListener("visibilitychange", () => {
        if (!document.hidden && Date.now()-checked > 60_000) refresh();
      });
      if (reg.active && !reg.installing && !reg.waiting) refresh();
    } catch { /* A private window can play without an offline cache. */ }
  });
})();
