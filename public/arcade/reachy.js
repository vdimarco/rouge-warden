/* Desk robot reactions, off unless this browser opted in with ?reachy=1 (?reachy=0 turns it off).
   Games call window.reachy("win") or window.reachy("death"); a local sidekick moves the robot. */
(() => {
  const asked = new URLSearchParams(location.search).get("reachy");
  let on = false;
  try {
    if (asked === "1") localStorage.setItem("reachy", "1");
    if (asked === "0") localStorage.removeItem("reachy");
    on = localStorage.getItem("reachy") === "1";
  } catch { on = asked === "1"; }
  window.reachy = event => {
    if (!on) return;
    fetch("http://127.0.0.1:8765/event", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event }),
    }).catch(() => {}); // no robot running: the game carries on
  };
})();
