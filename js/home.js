// The home page: one long fall. Each scene is a picture without this, and a place with it.
import { scene, wake, calm, xmas, clamp, mix, smooth } from "./stage.js";
import { makeFlake, newFlake, LOGO } from "./flake.js";
import { makeShaft, DEPTH } from "./shaft.js";
import { makeDistrict } from "./district.js";
import { makeAntarctica } from "./antarctica.js";
import { launch } from "./launch.js";

const $ = q => document.querySelector(q);

// a scene that can't start leaves its still picture up
async function begin(el, make) {
  try { await make(); el.classList.add("live"); }
  catch (e) { el.classList.add("flat"); console.info("Showing the still picture instead:", e.message); }
  wake();
}
let arrive = () => {};
const fade = (el, k) => { el.style.opacity = k; el.style.visibility = k < 0.01 ? "hidden" : "visible"; };

// The name is drawn into the sky, so the ice can bend it. Only the band it sits in, at twice the size it's shown.
function wordmark(canvas) {
  const w = canvas.width = Math.min(4096, Math.round(innerWidth * devicePixelRatio * 2)), h = w * innerHeight / innerWidth, g = canvas.getContext("2d");
  const wide = w > h * 1.05, s = wide ? Math.min(w * 0.128, h * 0.32) : w * 0.3;
  canvas.height = Math.min(h, s * (wide ? 1.6 : 3));
  const y = canvas.height / 2;
  g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = `700 ${s}px "Atkinson Hyperlegible", system-ui, sans-serif`; g.letterSpacing = `${-s * 0.045}px`;
  if (wide) {
    g.textAlign = "left"; g.fillText("Purify", w * 0.04, y);
    g.textAlign = "right"; g.fillText("Games", w * 0.957, y);
  } else {
    g.textAlign = "center"; g.fillText("Purify", w / 2, y - s * 0.72); g.fillText("Games", w / 2, y + s * 0.6);
  }
  return canvas.height / h;
}

// --- through the snowflake and down the shaft
const fall = $(".fall"), floors = [...document.querySelectorAll(".floors li")];
if (xmas) floors[2].querySelector("span").textContent = "The Summoner is at the bottom. At Christmas, it's Claus of the Depths";
const down = () => begin(fall, async () => {
  const [shaft] = await Promise.all([makeShaft($(".shaft")), document.fonts.load('700 100px "Atkinson Hyperlegible"')]);
  const ice = $(".flake"), flake = await makeFlake(ice), word = document.createElement("canvas");
  let band = 1;
  const letter = () => { band = wordmark(word); flake.paint.texture("word", word, true); };
  letter();
  arrive = () => flake.arrive();
  addEventListener("resize", letter);
  ice.addEventListener("click", () => flake.grow(newFlake()));
  const title = $(".dd"), cue = $(".cue"), OPEN = 0.21, HOLD = 0.34, END = 0.98;
  scene(fall, f => {
    const open = calm ? 0 : clamp(f.p / OPEN), z = 0.4 + clamp(f.p / HOLD) * 1.2 + clamp((f.p - HOLD) / (END - HOLD)) ** 1.15 * (shaft.deepest - 1.6);  // she hangs there while the title is up
    if (open > 0.05 || calm) shaft.draw(f, calm ? 1.2 : z);
    ice.hidden = open >= 1;
    if (open < 1) {
      if (open > 0.05) flake.paint.texture("below", $(".shaft"));
      flake.draw(f, { open, wordy: 1, band, dist: innerWidth > innerHeight * 1.05 ? 3.1 : 5.2 });
    }
    if (calm) return;
    fade(cue, 1 - smooth(0, 0.25, open));
    fade(title, smooth(0.8, 1, open) * (1 - smooth(HOLD, HOLD + 0.04, f.p)));
    title.style.translate = `0 ${mix(-60, 0, smooth(HOLD + 0.05, HOLD, f.p))}px`;
    // the name of each chapter as you go through it, and of whoever is at the bottom of it
    floors.forEach((li, i) => {
      const at = (z - i * DEPTH) / DEPTH, from = i ? 0.04 : 0;
      fade(li, smooth(HOLD + 0.04, HOLD + 0.06, f.p) * smooth(from, from + 0.12, at) * (1 - smooth(0.86, 0.96, at)));
      li.style.setProperty("--k", clamp(at));
    });
  });
});

// --- over the rooftops and down into the yard
const storm = $(".storm");
const over = () => begin(storm, async () => {
  const yard = await makeDistrict($(".yard")), sign = $(".storm .sign"), says = [...document.querySelectorAll(".says p")], head = $(".storm .scene-head");
  // where the camera is, how close, and which line goes with it
  const STOPS = [[0, 1700, 1080, 0.5], [0.16, 1660, 1040, 0.6], [0.36, 1420, 900, 1.15], [0.5, 1440, 960, 1.2], [0.66, 2330, 1180, 1.2], [0.82, 1060, 1150, 1.45], [1, 1060, 1150, 1.6]];
  scene(storm, f => {
    const i = Math.max(1, STOPS.findIndex(s => s[0] >= f.p)), a = STOPS[i - 1], b = STOPS[i], k = smooth(a[0], b[0], f.p);
    const small = innerWidth < 700 ? 0.72 : Math.max(1, innerWidth / 1500);
    const flash = yard.draw(f, mix(a[1], b[1], k) + (small < 1 ? 70 : 0), mix(a[2], b[2], k), a[3] * (b[3] / a[3]) ** k * small);
    sign.style.setProperty("--flash", flash.toFixed(2));
    if (calm) return;
    fade(head, 1 - smooth(0.14, 0.22, f.p));
    head.style.translate = `0 ${-smooth(0.1, 0.24, f.p) * 90}px`;
    says.forEach((p, n) => { const s = 0.27 + n * 0.25; fade(p, smooth(s, s + 0.05, f.p) * (n === 2 ? 1 : 1 - smooth(s + 0.17, s + 0.22, f.p))); });
  });
});

// --- night falls on the station
const polar = $(".antarctica");
const out = () => begin(polar, async () => {
  const place = await makeAntarctica($(".station"));
  scene(polar, f => place.draw(f, calm ? 1 : smooth(0.05, 0.6, f.p)));
});

// --- the studio: no two alike
const studio = $(".studio");
const home = () => begin(studio, async () => {
  const flake = await makeFlake($(".own"));
  let first = true;
  scene(studio, f => { if (first) { flake.grow(LOGO); first = false; } flake.draw(f, { dist: 3.3 }); });
  const another = () => { flake.grow(newFlake()); wake(); };
  $(".another").hidden = false;
  $(".another").addEventListener("click", another);
  $(".own").addEventListener("click", another);
});

// a link to a section, or a reload half-way down, only lands once the page has loaded
if (document.readyState !== "complete") await Promise.race([new Promise(r => addEventListener("load", r, { once: true })), new Promise(r => setTimeout(r, 2000))]);
await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

// The part of the page you're looking at first, then the way in, then the rest while you look around
const scenes = [[fall, down], [storm, over], [polar, out], [studio, home]];
const seen = ([el]) => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };
const first = scenes.filter(seen), rest = scenes.filter(s => !first.includes(s));
await Promise.all(first.map(s => s[1]()));
await launch(() => arrive());
for (const [, start] of rest) await start();
