// Deep Descent on the home page: the chase, and one room you can play.
// Speeds, hit points and timings are the game's own (tiles x 16 px), except the boss, which has a third of its health.

// Christmas runs on the game's own dates, 1 December to 1 January
const today = new Date();
const xmas = today.getMonth() === 11 || (today.getMonth() === 0 && today.getDate() === 1);
document.documentElement.classList.toggle("xmas", xmas);

const room = document.querySelector(".room");
const canvas = room.querySelector("canvas");
const g = canvas.getContext("2d");
const ui = room.querySelector(".room-ui");
const say = room.querySelector(".room-say");
const start = room.querySelector(".room-start");
const play = room.querySelector(".room-play");
const status = room.querySelector(".room-status");

const H = 128, WALL = 16, BLOCK = 16;
const KINDS = {
  slime: { hp: 3, speed: 27, r: 5, hurts: 1, coins: 2, size: 16 },
  archer: { hp: 2, speed: 21, r: 5, hurts: 1, coins: 3, size: 16, wait: 1.6 },
  dasher: { hp: 4, speed: 19, r: 5.5, hurts: 2, coins: 4, size: 16, wait: 1.2 },
  brute: { hp: 30, speed: 24, r: 11, hurts: 1, coins: 15, size: 32, wait: 1.6 },
};
const WAVES = [["slime", "slime", "slime"], ["archer", "slime", "slime", "archer"], ["dasher", "archer", "dasher"], ["brute"]];

const art = {};
let W, px, hero, foes, shots, coins, wave, keys, aim, firing, taken, running = false, last = 0;

const loadArt = () => Promise.all(Object.entries({
  hero: xmas ? "hero-xmas" : "hero", dasher: xmas ? "dasher-xmas" : "dasher",
  slime: "slime", archer: "archer", brute: "brute", pistol: "pistol", coin: "coin",
  mine: "shot-player", theirs: "shot-enemy", heart: "heart-full", empty: "heart-empty",
}).map(([name, file]) => {
  art[name] = new Image();
  art[name].src = `assets/deep-descent/${file}.png`;
  return art[name].decode();
}));

function resize() {
  px = parseFloat(getComputedStyle(room).getPropertyValue("--px"));
  W = Math.ceil(room.clientWidth / px);
  canvas.width = W;
  canvas.height = H;
}

// the pillars painted into crypt.png, which repeats every 640 px
const pillars = () => [64, 208, 320, 464, 576].flatMap(x => [x, x + 640, x + 1280]).filter(x => x < W).map(x => ({ x, y: 32 }));
const inPillar = (x, y, r) => pillars().some(b =>
  Math.hypot(x - Math.max(b.x, Math.min(x, b.x + BLOCK)), y - Math.max(b.y, Math.min(y, b.y + BLOCK))) < r);
const blocked = (x, y, r) => x < r || x > W - r || y < WALL + r || y > H - WALL - r || inPillar(x, y, r);

// one axis at a time, so you slide along walls. Returns false when something was in the way
function move(o, dx, dy) {
  const okX = !blocked(o.x + dx, o.y, o.r), okY = !blocked(o.x + (okX ? dx : 0), o.y + dy, o.r);
  if (okX) o.x += dx;
  if (okY) o.y += dy;
  return okX && okY;
}

function spawn(kind) {
  const k = KINDS[kind];
  let x, y, tries = 0;
  do {
    x = k.r + Math.random() * (W - 2 * k.r);
    y = WALL + k.r + Math.random() * (H - 2 * WALL - 2 * k.r);
  } while (++tries < 200 && (blocked(x, y, k.r) || Math.hypot(x - hero.x, y - hero.y) < 64));
  if (tries === 200) { x = hero.x < W / 2 ? W - 20 : 20; y = 80; }
  foes.push({ ...k, kind, x, y, max: k.hp, next: k.wait, arriving: 0.8, flash: 0, dash: 0, windup: 0, dx: 0, dy: 0, t: Math.random() });
}

const nearest = () => foes.filter(f => f.arriving <= 0)
  .sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y))[0];

function shoot(x, y, angle, speed, mine) {
  shots.push({ x, y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed, left: mine ? 112 : 400, mine });
}

function hurt(amount) {
  if (hero.safe > 0) return;
  hero.hp = Math.max(0, hero.hp - amount);
  hero.safe = 1;
  if (hero.hp === 0) end(false);
}

function step(dt) {
  hero.safe -= dt; hero.cool -= dt;
  let mx = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
  let my = (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0);
  if (hero.stick) [mx, my] = hero.stick;
  const len = Math.hypot(mx, my);
  hero.walking = len > 0;
  if (len) {
    const speed = 72 * Math.min(1, len) / len;
    move(hero, mx * speed * dt, my * speed * dt);
    hero.t += dt;
  }

  const target = nearest();
  if (aim) hero.angle = Math.atan2(aim.y - hero.y, aim.x - hero.x);
  else if (target) hero.angle = Math.atan2(target.y - hero.y, target.x - hero.x);
  else if (len) hero.angle = Math.atan2(my, mx);
  if ((firing || (hero.auto && target)) && hero.cool <= 0) {
    hero.cool = 0.4;
    shoot(hero.x + Math.cos(hero.angle) * 9, hero.y + Math.sin(hero.angle) * 9, hero.angle, 144, true);
  }

  for (const f of foes) {
    f.t += dt; f.flash -= dt;
    if (f.arriving > 0) { f.arriving -= dt; continue; }
    const dist = Math.hypot(hero.x - f.x, hero.y - f.y) || 1;
    const ux = (hero.x - f.x) / dist, uy = (hero.y - f.y) / dist;
    f.next -= dt;
    if (f.windup > 0) {
      f.windup -= dt;
      if (f.windup <= 0) { f.dash = f.kind === "brute" ? 0.8 : 0.33; f.dx = ux; f.dy = uy; }
    } else if (f.dash > 0) {
      f.dash -= dt;
      const speed = f.kind === "brute" ? 120 : 144;
      if (!move(f, f.dx * speed * dt, f.dy * speed * dt) || f.dash <= 0) { f.dash = 0; f.next = f.wait; }
    } else {
      // archers keep their distance, everyone else walks at you
      const way = f.kind === "archer" && dist < 72 ? -1 : 1;
      if (!(f.kind === "archer" && dist < 84 && dist > 72)) move(f, ux * way * f.speed * dt, uy * way * f.speed * dt);
      if (f.next <= 0) {
        const angle = Math.atan2(uy, ux);
        if (f.kind === "archer") { shoot(f.x, f.y, angle, 80); f.next = f.wait; }
        if (f.kind === "dasher" && dist < 80) f.windup = 0.6;
        if (f.kind === "brute") {
          f.turn = !f.turn;
          if (f.turn) f.windup = 0.6;
          else { for (let i = -2; i <= 2; i++) shoot(f.x, f.y, angle + i * 0.3, 80); f.next = f.wait; }
        }
      }
    }
    if (Math.hypot(hero.x - f.x, hero.y - f.y) < hero.r + f.r) hurt(f.hurts);
  }

  for (const s of shots) {
    s.x += s.dx * dt; s.y += s.dy * dt;
    s.left -= Math.hypot(s.dx, s.dy) * dt;
    if (blocked(s.x, s.y, 1)) s.left = 0;
    else if (!s.mine) { if (Math.hypot(s.x - hero.x, s.y - hero.y) < hero.r + 2) { s.left = 0; hurt(1); } }
    else {
      const f = foes.find(f => f.arriving <= 0 && f.hp > 0 && Math.hypot(s.x - f.x, s.y - f.y) < f.r + 3);
      if (f) {
        s.left = 0; f.hp--; f.flash = 0.08;
        if (f.hp === 0) for (let i = 0; i < f.coins; i++) coins.push({ x: f.x + (Math.random() - 0.5) * f.r * 3, y: f.y + (Math.random() - 0.5) * f.r * 3 });
      }
    }
  }
  shots = shots.filter(s => s.left > 0);
  foes = foes.filter(f => f.hp > 0);

  // coins come to you from two tiles away, or from anywhere once the room is clear
  const done = !foes.length && wave === WAVES.length;
  for (const c of coins) {
    const d = Math.hypot(hero.x - c.x, hero.y - c.y) || 1;
    if (d < 32 || done) { const v = Math.min(d, (done ? 260 : 128) * dt); c.x += (hero.x - c.x) / d * v; c.y += (hero.y - c.y) / d * v; }
    if (d < 6) { c.got = true; taken++; }
  }
  coins = coins.filter(c => !c.got);

  if (!running) return;
  if (done && !coins.length) end(true);
  else if (!foes.length && wave < WAVES.length) WAVES[wave++].forEach(spawn);
}

function sprite(image, frame, row, w, h, x, y, flip) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (flip) g.scale(-1, 1);
  g.drawImage(image, frame * w, row * h, w, h, -w / 2, 0, w, h);
  g.restore();
}

function draw() {
  g.clearRect(0, 0, W, H);
  g.imageSmoothingEnabled = false;
  for (const c of coins) g.drawImage(art.coin, Math.round(c.x - 3), Math.round(c.y - 3));
  for (const o of [...foes, hero].sort((a, b) => a.y + a.r - b.y - b.r)) {
    if (o === hero) {
      if (hero.safe > 0 && hero.hp && Math.floor(hero.safe * 12) % 2) continue;
      const c = Math.cos(hero.angle), s = Math.sin(hero.angle);
      const row = Math.abs(c) > Math.abs(s) ? 0 : s < 0 ? 1 : 2;
      const gun = () => {
        g.save();
        g.translate(Math.round(hero.x + c * 7), Math.round(hero.y + 2 + s * 7));
        g.rotate(hero.angle);
        if (c < 0) g.scale(1, -1);
        g.drawImage(art.pistol, -3, -4);
        g.restore();
      };
      if (row === 1) gun();
      sprite(art.hero, hero.walking ? Math.floor(hero.t * 10) % 6 : 0, row, 16, 20, hero.x, hero.y - 13, row === 0 && c < 0);
      if (row !== 1) gun();
    } else {
      if (o.arriving > 0) { g.globalAlpha = Math.floor(o.arriving * 10) % 2 ? 0.25 : 0.6; }
      const shake = o.windup > 0 ? Math.round(Math.sin(o.t * 60)) : 0;
      if (o.flash > 0) g.filter = "brightness(2.5)";
      sprite(art[o.kind], Math.floor(o.t * 7) % 4, 0, o.size, o.size, o.x + shake, o.y + o.r + 2 - o.size, false);
      g.filter = "none"; g.globalAlpha = 1;
      if (o.kind === "brute") {
        g.fillStyle = "#000"; g.fillRect(o.x - 17, o.y - 26, 34, 4);
        g.fillStyle = "#e83b3b"; g.fillRect(o.x - 16, o.y - 25, Math.ceil(32 * o.hp / o.max), 2);
      }
    }
  }
  for (const s of shots) { const im = s.mine ? art.mine : art.theirs; g.drawImage(im, Math.round(s.x - im.width / 2), Math.round(s.y - im.height / 2)); }
  for (let i = 0; i < 5; i++) g.drawImage(i < hero.hp ? art.heart : art.empty, 6 + i * 12, 4);
}

function frame(now) {
  if (!running) return;
  step(Math.min(0.05, (now - last) / 1000));  // a slow frame slows the game down, it never skips through a wall
  last = now;
  draw();
  requestAnimationFrame(frame);
}

function resume() {
  running = true;
  room.classList.add("playing");
  ui.hidden = true;
  canvas.hidden = false;
  canvas.focus({ preventScroll: true });
  last = performance.now();
  requestAnimationFrame(frame);
}

function stop(message, button) {
  running = false;
  firing = false; hero.stick = null; keys.clear();
  say.textContent = status.textContent = message;
  start.textContent = button;
  ui.hidden = false;
}

function end(won) {
  room.dataset.state = "over";
  play.hidden = false;
  stop(won ? `Room clear, ${taken} coins. The full descent is five chapters.` : `The dungeon wins. You had ${taken} coins.`, won ? "Again" : "Try again");
}

start.addEventListener("click", async () => {
  if (room.dataset.state === "paused") { room.dataset.state = "on"; return resume(); }
  await loadArt();
  resize();
  hero = { x: W / 2, y: 82, r: 4.8, hp: 5, safe: 1, cool: 0, angle: 0, t: 0, auto: matchMedia("(pointer: coarse)").matches };
  foes = []; shots = []; coins = []; wave = 0; taken = 0; keys = new Set(); aim = null; firing = false;
  room.dataset.state = "on";
  play.hidden = true;
  status.textContent = "";
  room.scrollIntoView({ block: "nearest" });
  resume();
});

const KEY = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
canvas.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Escape") return canvas.blur();
  if (KEY[e.code]) keys.add(KEY[e.code]);
  else if (e.code === "Space") { firing = true; aim = null; }  // on the keyboard alone, she aims for you
  else return;
  e.preventDefault();
});
canvas.addEventListener("keyup", e => {
  if (KEY[e.code]) keys.delete(KEY[e.code]);
  if (e.code === "Space") firing = false;
});
canvas.addEventListener("blur", () => {
  if (!running) return;
  room.dataset.state = "paused";
  stop("Paused.", "Carry on");
});

// a mouse aims and shoots. A finger is a stick: drag to walk, and she shoots by herself
let from = null;
const at = e => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left) / px, y: (e.clientY - b.top) / px }; };
canvas.addEventListener("pointerdown", e => {
  if (!running) return;
  canvas.setPointerCapture(e.pointerId);
  if (e.pointerType === "mouse") { aim = at(e); firing = true; }
  else { hero.auto = true; aim = null; from = at(e); }
});
canvas.addEventListener("pointermove", e => {
  if (!running) return;
  if (e.pointerType === "mouse") aim = at(e);
  else if (from) { const p = at(e); hero.stick = [(p.x - from.x) / 12, (p.y - from.y) / 12]; }
});
for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => {
  firing = false; from = null;
  if (hero) hero.stick = null;
});
addEventListener("resize", () => {
  if (!hero) return;
  const x = hero.x / W;
  resize();
  // everyone keeps their place across the room, and nobody ends up inside a pillar
  for (const o of [hero, ...foes]) { o.x = Math.max(o.r, Math.min(W - o.r, o === hero ? x * W : o.x)); if (blocked(o.x, o.y, o.r)) o.y = 80; }
  draw();
});

ui.hidden = false;
