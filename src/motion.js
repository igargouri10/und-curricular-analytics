// Small motion helpers. They read the current visual state before they start, so an action can be reversed half way.
const motion = (() => {
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const decimals = (value) => (String(value).split(".")[1] || "").length;
  const valueAt = (from, to, t) => from + (to - from) * (1 - (1 - clamp(t, 0, 1)) ** 3);

  // Buttons compress on pointer or key and spring back (see .is-pressed in styles.css).
  function initPress() {
    let pressed = null;
    const release = () => {
      const node = pressed;
      pressed = null;
      if (node) setTimeout(() => { if (pressed !== node) node.classList.remove("is-pressed"); }, 90);
    };
    const press = (event) => {
      const node = event.target.closest?.("button");
      if (!node || node.getAttribute("aria-disabled") === "true") return;
      pressed?.classList.remove("is-pressed");
      pressed = node;
      node.classList.add("is-pressed");
    };
    document.addEventListener("pointerdown", (event) => { if (event.button === 0) press(event); });
    document.addEventListener("keydown", (event) => { if (!event.repeat && (event.key === "Enter" || event.key === " ")) press(event); });
    ["pointerup", "pointercancel", "blur"].forEach((name) => window.addEventListener(name, release));
    document.addEventListener("keyup", release);
  }

  // Counts a figure to `text`, its final form. Screen readers get only the final form.
  const counts = new WeakMap();
  function countTo(node, text, from = 0, duration = 350) {
    const to = Number(text);
    const running = counts.get(node);
    const start = running ? running.value : Number(from);
    if (running) cancelAnimationFrame(running.frame);
    counts.delete(node);
    if (!Number.isFinite(to) || !Number.isFinite(start) || start === to || reduced() || document.hidden) {
      node.textContent = text;
      return;
    }
    const spoken = document.createElement("span");
    const shown = document.createElement("span");
    const places = decimals(text);
    spoken.className = "sr-only";
    spoken.textContent = text;
    shown.setAttribute("aria-hidden", "true");
    shown.textContent = start.toFixed(places);
    node.replaceChildren(spoken, shown);
    const run = { value: start, frame: 0 };
    const began = performance.now();
    const step = (now) => {
      const t = (now - began) / duration;
      if (t >= 1 || !node.isConnected) {
        counts.delete(node);
        node.textContent = text;
        return;
      }
      run.value = valueAt(start, to, t);
      shown.textContent = run.value.toFixed(places);
      run.frame = requestAnimationFrame(step);
    };
    run.frame = requestAnimationFrame(step);
    counts.set(node, run);
  }

  // Figure shown right now, for a count that starts again on a new node.
  const current = (node) => counts.get(node)?.value ?? Number(node.textContent);

  function magnetic(node) {
    if (!finePointer()) return;
    node.addEventListener("pointermove", (event) => {
      if (reduced() || node.getAttribute("aria-disabled") === "true") {
        node.style.translate = "";
        return;
      }
      const box = node.getBoundingClientRect();
      const now = getComputedStyle(node).translate.split(" ").map(parseFloat);
      const x = clamp((event.clientX - box.left + (now[0] || 0) - box.width / 2) * 0.2, -5, 5);
      const y = clamp((event.clientY - box.top + (now[1] || 0) - box.height / 2) * 0.2, -3, 3);
      node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    });
    node.addEventListener("pointerleave", () => { node.style.translate = ""; });
  }

  function spotlight(node) {
    if (!finePointer()) return;
    node.addEventListener("pointermove", (event) => {
      if (reduced()) return;
      const box = node.getBoundingClientRect();
      node.style.setProperty("--spot-x", `${Math.round(event.clientX - box.left)}px`);
      node.style.setProperty("--spot-y", `${Math.round(event.clientY - box.top)}px`);
      node.classList.add("is-lit");
    });
    node.addEventListener("pointerleave", () => node.classList.remove("is-lit"));
  }

  return { reduced, clamp, valueAt, decimals, initPress, countTo, current, magnetic, spotlight };
})();

if (typeof module !== "undefined") module.exports = motion;
