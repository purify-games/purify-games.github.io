// From the loading screen into the page: the white snowflake becomes a window, and you go through the middle of it.
import { calm, clamp } from "./stage.js";

const root = document.documentElement.classList;

export async function launch(begin) {
  const loader = document.querySelector(".loader"), svg = loader.querySelector("svg");
  if (!root.contains("loading")) return begin();   // it took too long, and the page is already showing
  // on a quick connection, let it be seen
  await new Promise(r => setTimeout(r, Math.max(0, 900 - performance.now())));
  const done = () => { root.remove("launching"); loader.remove(); };
  if (calm) { root.replace("loading", "launching"); begin(); await new Promise(r => setTimeout(r, 420)); return done(); }

  const canvas = document.createElement("canvas"), g = canvas.getContext("2d"), scale = Math.min(devicePixelRatio, 1.5);
  const w = canvas.width = Math.round(innerWidth * scale), h = canvas.height = Math.round(innerHeight * scale);
  const flake = new Path2D(svg.querySelector("path").getAttribute("d"));
  const m = new DOMMatrix(getComputedStyle(svg).transform), from = Math.atan2(m.b, m.a), size = 0.66 * scale;
  const cut = (k, angle, white) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.rotate(angle); g.scale(k, k);
    g.globalCompositeOperation = "destination-out"; g.fill(flake);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = white; g.fillStyle = "#fff"; g.fill(flake); g.globalAlpha = 1;
  };
  cut(size, from, 1);
  svg.replaceWith(canvas);
  root.replace("loading", "launching");
  begin();
  // wide enough that the solid middle covers the corners
  const last = Math.hypot(w, h) / 2 / 3.2, LONG = 1500;
  let start = null;
  await new Promise(over => requestAnimationFrame(function frame(now) {
    start ??= now;
    const t = clamp((now - start) / LONG);
    if (t >= 1) { done(); return over(); }
    // a small breath in, then away
    const grow = t < 0.22 ? -0.12 * Math.sin(t / 0.22 * Math.PI / 2) : -0.12 + 1.12 * ((t - 0.22) / 0.78) ** 2.1;
    cut(size * (last / size) ** grow, from + t * 2.4 + t ** 3 * 2.2, 1 - clamp((t - 0.12) / 0.4));
    requestAnimationFrame(frame);
  }));
}
