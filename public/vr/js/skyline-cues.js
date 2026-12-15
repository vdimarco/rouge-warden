import { drawNeedle } from "./skyline-moves.js";
import { SAVE_KEY } from "./config.js";

// Keep the optional timing challenge independent of the mission save.
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing */
  }
}
const prefix = "skyline.";
export function createCues() {
  const get = (id) => document.getElementById(id);
  const cue = get("cue"),
    label = cue.querySelector("span"),
    needle = get("needle");
  const praise = get("praise"),
    guide = get("guidance"),
    prompts = get("prompts");
  const desktop = matchMedia("(pointer:fine)").matches;
  let streak = 0,
    best = Number(read(prefix + "best", 0)) || 0;
  const city = read(SAVE_KEY, {})?.settings || {};
  const sharedSound = () => read(SAVE_KEY + ".sound", city.sound ?? read("arcade.sound", true)) !== false;
  let linked = read(prefix + "linked", true) !== false;
  let audioOn = linked ? sharedSound() : read(prefix + "sound", sharedSound()) !== false;
  let enabled = read(SAVE_KEY + ".cue", city.cue ?? read(prefix + "prompts", true)) !== false;
  const motionMedia = matchMedia("(prefers-reduced-motion:reduce)");
  const legacy = city.verse === "calm" || city.verse === "off" ? "calm" : "system";
  let motion = read(prefix + "motion", city.motionPreference ?? legacy);
  // Skyline has two camera treatments. Both Off and Calm use the steady camera.
  if (motion === "off") motion = "calm";
  if (desktop) {
    guide.innerHTML = "Hold Space to swing &nbsp; · &nbsp; <b>Release on gold</b>";
    get("moves").textContent =
      "Hold Space or the mouse button. Use ← and → to steer into a twist or ↑ for a flip. Auto-catch keeps you flying.";
  }
  function update() {
    prompts.hidden = !enabled;
    get("timing").textContent = enabled
      ? "Hold to swing. Release on gold to boost and build a streak."
      : "Hold to swing. Lift on the upswing to boost and build a streak.";
    get("syncSound").setAttribute("aria-pressed", String(linked));
    get("syncSound").textContent = linked ? "Sound linked to city" : "Ride sound only";
    get("rideMotion").textContent = motion === "calm" ? "Calm motion" : motion === "full" ? "Full motion" : "Motion · System";
    get("rideMotion").setAttribute("aria-label", "Comic motion. " + get("rideMotion").textContent);
    for (const [id, name, on] of [
      ["hints", "Release cue", enabled],
      ["sound", "Sound", audioOn],
    ]) {
      const el = get(id);
      el.setAttribute("aria-pressed", String(on));
      el.textContent = name + (on ? " on" : " off");
    }
  }
  update();
  get("hints").onclick = () => {
    enabled = !enabled;
    save(SAVE_KEY + ".cue", enabled);
    update();
  };
  function notify(message, caption) {
    if (!enabled) return;
    const small = document.createElement("small");
    small.textContent = caption;
    praise.replaceChildren(message, small);
    praise.hidden = false;
    praise.style.animation = "none";
    void praise.offsetWidth;
    praise.style.animation = "snap 1.24s both";
  }
  return {
    get sound() {
      return audioOn;
    },
    get reduced() {
      return motion === "system" ? motionMedia.matches : motion === "calm";
    },
    cycleMotion() {
      motion = motion === "system" ? "calm" : motion === "calm" ? "full" : "system";
      save(prefix + "motion", motion);
      update();
    },
    toggleSoundLink() {
      linked = !linked;
      save(prefix + "linked", linked);
      if (linked) audioOn = sharedSound();
      else save(prefix + "sound", audioOn);
      update();
      return audioOn;
    },
    toggleSound() {
      audioOn = !audioOn;
      save(linked ? SAVE_KEY + ".sound" : prefix + "sound", audioOn);
      update();
      return audioOn;
    },
    score(perfect, manual, trick, early) {
      if (!perfect) {
        if (streak) notify(streak + " in a row", "STREAK ENDED");
        else if (manual) notify(early ? "Too early" : "Too late", "LET GO ON GOLD");
        streak = 0;
        return;
      }
      streak++;
      if (streak > best) {
        best = streak;
        save(prefix + "best", best);
      }
      notify(streak > 1 ? "Perfect ×" + streak : "Perfect", trick + "  +  BOOST");
    },
    draw(time, progress, ready) {
      if (!enabled) return;
      const show = progress >= 0;
      guide.style.opacity = time < 3.6 && !show ? "1" : "0";
      cue.hidden = !show;
      if (!show) return;
      drawNeedle(needle, progress);
      if (cue.classList.contains("ready") !== ready) {
        cue.classList.toggle("ready", ready);
        label.textContent = ready ? "Release!" : "Hold";
      }
    },
    stats(distance) {
      get("stats").textContent =
        Math.floor(distance).toLocaleString() + " m   ·   Streak " + streak + "   ·   Best " + best;
    },
  };
}
