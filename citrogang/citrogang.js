import { scene, wake, calm, mix, clamp } from "../js/stage.js";
import { makeDistrict } from "../js/district.js";
import { launch } from "../js/launch.js";

// The map: drag it, or pick a place and the camera goes there.
const PLACES = { "at-blocks": [1500, 760], "at-shop": [1157, 1110], "at-garages": [2430, 1150], "at-bins": [2136, 1050], "at-benches": [1545, 890] };
const map = document.querySelector(".map");
const goal = [...PLACES["at-blocks"]], cam = calm ? [...goal] : [1700, 900];
let drag = null, zoom = calm ? 1.1 : 0.45;
// what's picked sits in the clear half of the picture, away from the words
const close = () => innerWidth < 900 ? 0.85 : Math.max(1.1, innerWidth / 1300);
map.addEventListener("pointerdown", e => {
  if (e.button || e.target.closest("a, input, label")) return;
  drag = { x: e.clientX, y: e.clientY, from: [...goal] };
  map.setPointerCapture(e.pointerId);
});
map.addEventListener("pointermove", e => {
  if (!drag) return;
  goal[0] = clamp(drag.from[0] - (e.clientX - drag.x) / zoom, 100, 3290);
  goal[1] = clamp(drag.from[1] - (e.clientY - drag.y) / zoom, 100, 2060);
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
launch(() => { if (!calm) { zoom = 0.45; cam[0] = 1700; cam[1] = 900; } });

// The parry, with the game's own timing windows on Normal, in seconds either side of the beat.
const PERFECT = 0.08 * 0.8, GOOD = 0.2 * 0.8, R0 = 26;
const grade = err => Math.abs(err) <= PERFECT ? "Perfect" : Math.abs(err) <= GOOD ? "Blocked" : "Hit";
console.assert(grade(0.064) === "Perfect" && grade(-0.1) === "Blocked" && grade(0.17) === "Hit", "parry grades");

// Everyone has their own way to swing, as in the game. The bands are drawn from the timing windows, so what you see is what is judged.
// v: how far it moves in a second. move: where it is with `left` seconds to go.
const ringV = s => Math.max(50, Math.min(90, 50 / s));
const target = v => `<circle class="green" r="${R0}" stroke-width="${2 * GOOD * v}"/><circle class="gold" r="${R0}" stroke-width="${2 * PERFECT * v}"/><circle class="mark" r="${R0}"/>`;
const gate = (v, h) => `<rect class="green-bar" x="${-GOOD * v}" y="${-h}" width="${2 * GOOD * v}" height="${2 * h}"/><rect class="gold-bar" x="${-PERFECT * v}" y="${-h}" width="${2 * PERFECT * v}" height="${2 * h}"/>`;
const arc = (cls, a) => `<path class="${cls}" stroke-width="7" d="M${-40 * Math.sin(a)} ${-40 * Math.cos(a)}A40 40 0 0 1 ${40 * Math.sin(a)} ${-40 * Math.cos(a)}"/>`;
const JAW = `<path class="solid" d="M0 -36h22v72h-22zM0 -32l-9 7 9 7zM0 -14l-9 7 9 7zM0 4l-9 7 9 7zM0 22l-9 7 9 7z"/>`;
const SWINGS = {
  jaws: { v: ringV, bands: v => gate(v, 40), mover: `<g>${JAW}</g><g>${JAW}</g>`, move(g, left, v) {
    const x = Math.max(left * v, -4);
    g.children[0].setAttribute("transform", `translate(${x})`); g.children[1].setAttribute("transform", `translate(${-x}) scale(-1 1)`);
  } },
  slash: { v: s => 72 / s, bands: v => gate(v, 44), mover: `<path class="trail" d="M-26 34L-14 -34H12L-12 34z"/><path class="blade" d="M-12 36L12 -36"/>`, move(g, left, v) { g.setAttribute("transform", `translate(${-left * v})`); } },
  punch: { v: ringV, bands: target, mover: `<path class="trail" d="M0 -5H30V5H0z"/><rect class="solid" x="-9" y="-9" width="19" height="18" rx="6"/><path class="mark" d="M-9 -3H0M-9 3H0"/>`, move(g, left, v, side) { g.setAttribute("transform", `rotate(${side}) translate(${Math.max(0, R0 + left * v)})`); } },
  ring: { v: ringV, bands: target, mover: `<circle class="blade"/>`, move(g, left, v) { g.firstElementChild.setAttribute("r", Math.max(2, R0 + left * v)); } },
  // here v is an angle: a hand going round to the notch
  hand: { v: () => 5.5, bands: v => `<circle class="mark" r="40"/>` + arc("green", GOOD * v) + arc("gold", PERFECT * v), mover: `<path class="trail" d="M0 0L-24 -34A42 42 0 0 1 0 -42z"/><path class="blade" d="M0 0V-46"/><circle class="solid" r="4"/>`, move(g, left, v) { g.setAttribute("transform", `rotate(${-left * v * 180 / Math.PI})`); } },
};
// slowest to quickest. s: seconds from the start of the swing to the beat, from each one's rhythm in the game
const TURNS = [
  { who: "Tank", swing: SWINGS.jaws, s: 1.2, how: "Press as the jaws shut." },
  { who: "Scar", swing: SWINGS.slash, s: 0.9, how: "Press as the blade crosses." },
  { who: "Knuckles", swing: SWINGS.punch, s: 0.7, how: "Press as the fist lands." },
  { who: "Dart", swing: SWINGS.ring, s: 0.6, how: "Press as the ring closes." },
  { who: "Razor", swing: SWINGS.hand, s: 0.45, how: "Press as the hand hits the notch." },
];

const parry = document.querySelector(".parry"), bands = parry.querySelector(".bands"), mover = parry.querySelector(".mover");
const line = parry.querySelector(".parry-say"), marks = parry.querySelector(".marks"), stages = document.querySelectorAll(".stages i");
let n = -1, began = 0, live = false, results = [], over = 0, turn, side = 0;
// the next one steps up, in the next place
function face(i) {
  turn = TURNS[i];
  side = Math.floor(Math.random() * 4) * 90;
  bands.innerHTML = turn.swing.bands(turn.swing.v(turn.s));
  mover.innerHTML = turn.swing.mover;
  mover.removeAttribute("transform");
  at(0);
  rival.is(turn.who);
  stages.forEach((el, k) => el.classList.toggle("here", k === i));
}
// t seconds into the swing. White while it's coming, pale gold when a press would be perfect, green for a block, red once it's gone
function at(t) {
  const err = t - turn.s;
  turn.swing.move(mover, -err, turn.swing.v(turn.s), side);
  mover.style.color = Math.abs(err) <= PERFECT ? "#fff6c8" : Math.abs(err) <= GOOD ? "#8fe09a" : err > 0 ? "#ff7a70" : "#fff";
}

// The fighters, on the game's own frames. A sheet holds only some of each move: [first cell, frames a second, which frames].
const CELLS = { Citro: [306, 290, 153, 8, 7, 6], Tank: [330, 260, 135, 12, 9, 4], Scar: [299, 275, 142, 7, 9, 4], Knuckles: [215, 232, 80, 6, 9, 4], Dart: [281, 237, 137, 5, 9, 4], Razor: [326, 331, 126, 6, 9, 4] };
const IDLE = [0, 6, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]];
const CITRO = { idle: IDLE, parry: [12, 12, [0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 17, 18]], block: [24, 12, [0, 1, 2, 3, 5, 7, 9, 11, 12, 14, 15]], hurt: [34, 12, [0, 1, 2, 3, 4, 6, 8, 10, 12]] };
const RIVAL = { idle: IDLE, ready: [12, 12, [0, 1, 2, 3, 7, 8, Infinity]], hit: [18, 24, [0, 1, 2, 3, 4, 6, 8, 11, 15, 20, 26, 32, 36]], hurt: [30, 12, [0, 1, 2, 4, 6, 8, 10]] };
function fighter(el, moves) {
  const span = el.firstElementChild;
  let cols = 1, rows = 1, move = moves.idle, from = 0;
  return {
    is(name) {
      const [w, h, x, y, c, r] = CELLS[name];
      cols = c; rows = r;
      span.style = `--w:${w};--h:${h};--x:${x};--y:${y};--cols:${c};background-image:url(../assets/citrogang/duel-${name.toLowerCase()}.webp)`;
      this.play("idle");
    },
    play(name, wait = 0) { move = moves[name]; from = performance.now() + wait * 1000; },
    draw(now) {
      const [first, fps, at] = move, end = at[at.length - 1];
      let k = Math.max(0, (now - from) / 1000 * fps);
      if (k >= end) { if (move !== moves.idle) this.play("idle"); k = move === moves.idle ? k % end : 0; }
      const cell = (k < end && move[2] === at ? first + at.findLastIndex(v => v <= k) : 0);
      span.style.backgroundPosition = `${cell % cols / (cols - 1) * 100}% ${Math.floor(cell / cols) / (rows - 1) * 100}%`;
    },
  };
}
const citro = fighter(parry.querySelector(".citro-stands"), CITRO), rival = fighter(parry.querySelector(".rival-stands"), RIVAL);
citro.is("Citro");
face(0);
function clash(result) {
  rival.play("hit", -0.08);
  citro.play({ Perfect: "parry", Blocked: "block", Hit: "hurt" }[result], result === "Hit" ? 0 : -0.12);
  if (result === "Perfect") setTimeout(() => rival.play("hurt"), 260);
}

// until somebody plays, Citro shows how it's done, one enemy after another
let shown = -1, demo = null;
function show_how(now) {
  if (n >= 0) { demo = null; return; }
  if (over && now - over < 4000) return;
  if (!demo || now > demo.next) {
    shown = (shown + 1) % TURNS.length;
    face(shown);
    demo = { began: now + 900, next: now + 900 + turn.s * 1000 + 1500, done: false };
    rival.play("ready", 0.9);
  }
  const t = clamp((now - demo.began) / 1000, 0, turn.s);
  if (demo.done) return;
  at(t);
  if (t === turn.s) { demo.done = true; clash("Perfect"); }
}

// what a hit looks like: a shockwave and sparks off the ring, and the whole arena jolts
const arena = document.querySelector(".arena"), air = arena.querySelector(".impact"), a2 = air.getContext("2d");
const TONE = { Perfect: "#ffc861", Blocked: "#7fe08a", Hit: "#ff5d52" };
if (!calm) scene(arena, () => { const now = performance.now(); show_how(now); citro.draw(now); rival.draw(now); });
// the next one's sheet is there before they step up
new IntersectionObserver(([e], seen) => { if (e.isIntersecting) { seen.disconnect(); for (const { who } of TURNS) new Image().src = `../assets/citrogang/duel-${who.toLowerCase()}.webp`; } }, { rootMargin: "100% 0px" }).observe(arena);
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
  for (const b of bits) { b.x += b.dx * dt; b.y += b.dy * dt; b.dx *= 0.95; b.dy = b.dy * 0.95 + 14; b.left -= dt; a2.globalAlpha = Math.min(1, Math.max(0, b.left * 3)); a2.fillStyle = b.color; a2.beginPath(); a2.arc(b.x, b.y, b.size / 2, 0, 7); a2.fill(); }
  bits = bits.filter(b => b.left > 0); waves = waves.filter(s => s.left > 0);
  kick *= Math.exp(-dt * 11);
  parry.style.translate = kick > 0.4 ? `${(Math.random() - 0.5) * kick}px ${(Math.random() - 0.5) * kick}px` : "";
  if (bits.length || waves.length || kick > 0.4) requestAnimationFrame(show);
  else { showing = false; a2.clearRect(0, 0, w, h); }
}

function strike() {
  n++;
  face(n);
  line.textContent = `${turn.who}. ${turn.how}`;
  // time to see who it is and what's coming, and never the same wait twice
  began = performance.now() + 1000 + Math.random() * 700;
  rival.play("ready", (began - performance.now()) / 1000);
  live = true;
  requestAnimationFrame(closing);
}
function closing(now) {
  if (!live) return;
  const t = Math.max(0, (now - began) / 1000);
  at(t);
  if (t > turn.s + GOOD) return land(null);
  requestAnimationFrame(closing);
}
function land(err) {
  live = false;
  const result = err === null ? "Hit" : grade(err);
  const ms = Math.round(Math.abs(err) * 1000);
  results.push(result);
  impact(result);
  clash(result);
  marks.children[n].className = result.toLowerCase();
  parry.dataset.result = result.toLowerCase();
  line.textContent = err === null ? "Hit. You never pressed." : `${result}. ${ms} ms ${err < 0 ? "early" : "late"}.`;
  setTimeout(() => {
    delete parry.dataset.result;
    if (n < TURNS.length - 1) return strike();
    const count = r => results.filter(x => x === r).length;
    line.textContent = `${count("Perfect")} perfect, ${count("Blocked")} blocked, ${count("Hit")} hit. Press to go again.`;
    n = -1; over = performance.now();
  }, 1200);
}
function press() {
  if (live) land((performance.now() - began) / 1000 - turn.s);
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
