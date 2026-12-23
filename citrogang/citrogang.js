import { scene, wake, calm, mix, clamp } from "../js/stage.js";
import { makeDistrict } from "../js/district.js";
import { launch } from "../js/launch.js";

// The map: drag it, or pick a place and the camera goes there.
const PLACES = { "at-blocks": [650, 430], "at-kiosk": [1540, 735], "at-garages": [1320, 610], "at-bins": [800, 590], "at-benches": [1070, 530] };
const map = document.querySelector(".map");
const goal = [...PLACES["at-blocks"]], cam = calm ? [...goal] : [900, 330];
let drag = null, zoom = calm ? 2 : 0.9;
// what's picked sits in the clear half of the picture, away from the words
const close = () => innerWidth < 900 ? 1.5 : Math.max(2, Math.round(innerWidth / 900));
map.addEventListener("pointerdown", e => {
  if (e.button || e.target.closest("a, input, label")) return;
  drag = { x: e.clientX, y: e.clientY, from: [...goal] };
  map.setPointerCapture(e.pointerId);
});
map.addEventListener("pointermove", e => {
  if (!drag) return;
  goal[0] = clamp(drag.from[0] - (e.clientX - drag.x) / zoom, 100, 1788);
  goal[1] = clamp(drag.from[1] - (e.clientY - drag.y) / zoom, 80, 1100);
  wake();
});
for (const type of ["pointerup", "pointercancel"]) map.addEventListener(type, () => { drag = null; });
// a click, not a change: picking the place you're already on should bring you back to it
document.querySelector(".places").addEventListener("click", e => {
  if (e.target.matches("input")) { goal.splice(0, 2, ...PLACES[e.target.id]); wake(); }
});
try {
  const yard = await makeDistrict(map.querySelector(".yard")), sign = map.querySelector(".sign");
  map.classList.add("live");
  scene(map, f => {
    const k = calm ? 1 : 1 - Math.exp(-f.dt * (drag ? 18 : 2.6));
    cam[0] = mix(cam[0], goal[0], k); cam[1] = mix(cam[1], goal[1], k);
    zoom = mix(zoom, close(), calm ? 1 : 1 - Math.exp(-f.dt * 1.6));
    const flash = yard.draw(f, cam[0] - (innerWidth > 900 ? innerWidth * 0.12 / zoom : 0), cam[1] + (innerWidth > 900 ? 0 : 40), zoom);
    sign.style.setProperty("--flash", flash.toFixed(2));
  });
} catch (e) { console.info("Showing the still picture instead:", e.message); }
launch(() => { if (!calm) { zoom = 0.9; cam[0] = 900; cam[1] = 330; } });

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

// what a hit looks like: a shockwave and sparks off the ring, and the whole arena jolts
const arena = document.querySelector(".arena"), air = arena.querySelector(".impact"), a2 = air.getContext("2d");
const TONE = { Perfect: "#ffc861", Blocked: "#7fe08a", Hit: "#ff5d52" };
let bits = [], waves = [], kick = 0, showing = false;
function impact(result) {
  if (calm) return;
  const box = air.getBoundingClientRect(), r = parry.querySelector("svg").getBoundingClientRect();
  const x = r.left - box.left + r.width / 2, y = r.top - box.top + r.height / 2, big = result === "Perfect";
  for (let i = 0; i < (big ? 150 : 45); i++) {
    const a = Math.random() * 7, v = (big ? 900 : 480) * (0.2 + Math.random() ** 2);
    bits.push({ x: x + Math.cos(a) * r.width * 0.15, y: y + Math.sin(a) * r.width * 0.15, dx: Math.cos(a) * v, dy: Math.sin(a) * v, left: 0.35 + Math.random() * 0.6, size: 3 + Math.floor(Math.random() * 3) * 3, color: TONE[result] });
  }
  waves.push({ x, y, r: r.width * 0.15, v: big ? 1500 : 800, left: 0.6, color: TONE[result] });
  kick = big ? 10 : result === "Hit" ? 16 : 5;
  if (!showing) { showing = true; then = performance.now(); requestAnimationFrame(show); }
}
let then = 0;
function show(now) {
  const dt = Math.min(0.05, (now - then) / 1000), w = air.clientWidth, h = air.clientHeight;
  then = now;
  if (air.width !== w || air.height !== h) { air.width = w; air.height = h; }
  a2.clearRect(0, 0, w, h);
  for (const s of waves) { s.r += s.v * dt; s.left -= dt; a2.globalAlpha = Math.max(0, s.left) * 1.1; a2.strokeStyle = s.color; a2.lineWidth = 26 * Math.max(0, s.left) + 1; a2.beginPath(); a2.arc(s.x, s.y, s.r, 0, 7); a2.stroke(); }
  for (const b of bits) { b.x += b.dx * dt; b.y += b.dy * dt; b.dx *= 0.95; b.dy = b.dy * 0.95 + 14; b.left -= dt; a2.globalAlpha = Math.min(1, Math.max(0, b.left * 3)); a2.fillStyle = b.color; a2.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size); }
  bits = bits.filter(b => b.left > 0); waves = waves.filter(s => s.left > 0);
  kick *= Math.exp(-dt * 11);
  parry.style.translate = kick > 0.4 ? `${(Math.random() - 0.5) * kick}px ${(Math.random() - 0.5) * kick}px` : "";
  if (bits.length || waves.length || kick > 0.4) requestAnimationFrame(show);
  else { showing = false; a2.clearRect(0, 0, w, h); }
}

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
  requestAnimationFrame(closing);
}
function closing(now) {
  if (!live) return;
  const s = STRIKES[n], t = Math.max(0, (now - began) / 1000);
  ring.setAttribute("r", Math.max(2, R0 + speed(s) * (s - t)));
  if (t > s + GOOD) return land(null);
  requestAnimationFrame(closing);
}
function land(err) {
  live = false;
  const result = err === null ? "Hit" : grade(err);
  const ms = Math.round(Math.abs(err) * 1000);
  results.push(result);
  impact(result);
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
