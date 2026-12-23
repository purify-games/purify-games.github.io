// Shared by every scene: a small WebGL 2 wrapper and one animation loop that only runs what's on screen.

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Christmas runs on Deep Descent's own dates, 1 December to 1 January
const today = new Date();
export const xmas = today.getMonth() === 11 || (today.getMonth() === 0 && today.getDate() === 1);

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export async function image(src) {
  const im = new Image();
  im.src = new URL("../assets/" + src, import.meta.url);
  await im.decode();
  return im;
}

// A canvas painted by one fragment shader. Throws where WebGL 2 is missing, and the page keeps its still pictures.
export async function painter(canvas, body) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("no WebGL 2");
  canvas.addEventListener("webglcontextlost", () => canvas.closest(".live")?.classList.remove("live"));
  const program = gl.createProgram();
  const add = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  };
  add(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}");
  add(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float;precision highp int;out vec4 frag;uniform vec2 res;uniform float t;\n" + body);
  gl.linkProgram(program);
  // let the driver build it in the background, so the loading snowflake keeps turning
  const later = gl.getExtension("KHR_parallel_shader_compile");
  while (later && !gl.isContextLost() && !gl.getProgramParameter(program, later.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 16));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error([...gl.getAttachedShaders(program)].map(s => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(program) || "the shader did not build");
  gl.useProgram(program);

  const at = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const u = gl.getActiveUniform(program, i), name = u.name.replace("[0]", "");
    at[name] = { where: gl.getUniformLocation(program, u.name), type: u.type };
  }
  const units = {};
  const set = (name, v) => {
    const u = at[name];
    if (!u) return;
    if (u.type === gl.FLOAT) gl.uniform1fv(u.where, [v].flat());
    else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.where, v);
    else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.where, v);
    else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.where, v);
    else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.where, false, v);
  };
  return {
    lost: () => gl.isContextLost(),
    // smooth: linear with mipmaps. Otherwise pixels stay pixels. Call again to refresh a live source.
    texture(name, source, soft = false) {
      if (!at[name]) return;
      const fresh = !(name in units);
      if (fresh) units[name] = [Object.keys(units).length, gl.createTexture()];
      const [unit, tex] = units[name];
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      if (soft) gl.generateMipmap(gl.TEXTURE_2D);
      if (!fresh) return;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, soft ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, soft ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(at[name].where, unit);
    },
    size(w, h) {
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    },
    draw(values) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      set("res", [canvas.width, canvas.height]);
      for (const name in values) set(name, values[name]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

// The pointer, -1 to 1 across the window, eased so everything that follows it has some weight.
export const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  pointer.tx = e.clientX / innerWidth * 2 - 1;
  pointer.ty = e.clientY / innerHeight * 2 - 1;
}, { passive: true });

// scene(el, paint): paint gets { t, dt, p } on every frame the element is on screen.
// p runs 0 to 1 while a tall element scrolls through the window.
const scenes = [];
let looping = false, last = 0;
export function scene(el, paint) {
  const s = { el, paint, on: false, p: null, heavy: 0, quality: 1, eased: 0 };
  scenes.push(s);
  new IntersectionObserver(([e]) => { s.on = e.isIntersecting; wake(); }, { rootMargin: "10% 0px" }).observe(el);
  return s;
}
export function wake() {
  if (looping || !scenes.some(s => s.on)) return;
  looping = true;
  last = performance.now();
  requestAnimationFrame(loop);
}
function loop(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
  last = now;
  pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 5));
  pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 5));
  const live = scenes.filter(s => s.on);
  for (const s of live) {
    const b = s.el.getBoundingClientRect(), room = b.height - innerHeight;
    const goal = room > 1 ? clamp(-b.top / room) : 0;
    // scrolling is eased, except for a jump from the menu
    s.p = s.p === null || calm || Math.abs(goal - s.p) * room > innerHeight * 1.5 ? goal : mix(s.p, goal, 1 - Math.exp(-dt * 10));
    // a machine that stays slow gets fewer pixels, not fewer frames, and gets them back when it keeps up again
    if (raw > 0.001 && raw < 0.5) s.heavy = mix(s.heavy, raw > 0.024 ? 1 : 0, 0.02);
    if (s.heavy > 0.7 && s.quality > 0.6) { s.quality = Math.max(0.6, s.quality * 0.85); s.heavy = 0; s.eased = now; }
    else if (s.heavy < 0.03 && s.quality < 1 && now - s.eased > 6000) { s.quality = Math.min(1, s.quality / 0.85); s.eased = now; }
    s.paint({ t: calm ? 4 : now / 1000, dt, p: s.p, quality: s.quality });
  }
  looping = false;
  // with reduced motion there is nothing to animate: one picture, drawn again when the page moves or changes size
  if (live.length && !calm) { looping = true; requestAnimationFrame(loop); }
}
if (calm) for (const type of ["scroll", "resize"]) addEventListener(type, wake, { passive: true });
