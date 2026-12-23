// The map: the places below it move the camera in CSS; this adds dragging.
const map = document.querySelector(".map");
const world = map.querySelector(".world");
let drag = null;
map.addEventListener("pointerdown", e => {
  if (e.button) return;
  const s = getComputedStyle(world);
  drag = { x: e.clientX, y: e.clientY, fx: parseFloat(s.getPropertyValue("--fx")), fy: parseFloat(s.getPropertyValue("--fy")) };
  map.setPointerCapture(e.pointerId);
  world.style.transition = "none";
});
map.addEventListener("pointermove", e => {
  if (!drag) return;
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  world.style.setProperty("--fx", clamp(drag.fx - (e.clientX - drag.x) / 2, 1888));
  world.style.setProperty("--fy", clamp(drag.fy - (e.clientY - drag.y) / 2, 1180));
});
for (const type of ["pointerup", "pointercancel"]) map.addEventListener(type, () => { drag = null; });
document.querySelector(".places").addEventListener("input", () => world.removeAttribute("style"));
// picking the place you're already on should bring you back to it
document.querySelector(".places").addEventListener("click", e => { if (e.target.matches("input")) world.removeAttribute("style"); });

// The parry: the plain ring, with the game's own timing windows on Normal, in seconds either side of the beat.
const PERFECT = 0.08 * 0.8, GOOD = 0.2 * 0.8, R0 = 26;
const STRIKES = [1.2, 0.9, 0.7, 0.6, 0.45];  // how long the ring takes, from the slowest enemy's to the quickest
const speed = s => Math.max(50, Math.min(90, 50 / s));
const grade = err => Math.abs(err) <= PERFECT ? "Perfect" : Math.abs(err) <= GOOD ? "Blocked" : "Hit";
console.assert(grade(0.064) === "Perfect" && grade(-0.1) === "Blocked" && grade(0.17) === "Hit", "parry grades");

const parry = document.querySelector(".parry");
const ring = parry.querySelector(".ring"), gold = parry.querySelector(".gold"), green = parry.querySelector(".green");
const line = parry.querySelector(".parry-say"), marks = parry.querySelector(".marks");
let n = -1, began = 0, live = false, results = [], over = 0;

function strike() {
  n++;
  const s = STRIKES[n], v = speed(s);
  gold.setAttribute("stroke-width", 2 * PERFECT * v);
  green.setAttribute("stroke-width", 2 * GOOD * v);
  ring.setAttribute("r", R0 + v * s);
  line.textContent = "Wait for it…";
  // the ring shows for a moment before it starts to close, and never after the same wait
  began = performance.now() + 500 + Math.random() * 700;
  live = true;
  requestAnimationFrame(close);
}
function close(now) {
  if (!live) return;
  const s = STRIKES[n], t = Math.max(0, (now - began) / 1000);
  ring.setAttribute("r", Math.max(2, R0 + speed(s) * (s - t)));
  if (t > s + GOOD) return land(null);
  requestAnimationFrame(close);
}
function land(err) {
  live = false;
  const result = err === null ? "Hit" : grade(err);
  const ms = Math.round(Math.abs(err) * 1000);
  results.push(result);
  marks.children[n].className = result.toLowerCase();
  parry.dataset.result = result.toLowerCase();
  line.textContent = err === null ? "Hit. You never pressed." : `${result}. ${ms} ms ${err < 0 ? "early" : "late"}.`;
  setTimeout(() => {
    delete parry.dataset.result;
    if (n < STRIKES.length - 1) return strike();
    const count = r => results.filter(x => x === r).length;
    line.textContent = `${count("Perfect")} perfect, ${count("Blocked")} blocked, ${count("Hit")} hit. Press to go again.`;
    n = -1; over = performance.now();
  }, 900);
}
function press() {
  if (live) land((performance.now() - began) / 1000 - STRIKES[n]);
}
parry.addEventListener("pointerdown", press);
parry.addEventListener("keydown", e => {
  if (n < 0 || (e.code !== "Space" && e.code !== "Enter")) return;
  e.preventDefault();
  if (!e.repeat) press();
});
parry.addEventListener("click", () => {
  if (n >= 0 || performance.now() - over < 400) return;
  results = [];
  for (const m of marks.children) m.className = "";
  strike();
});
