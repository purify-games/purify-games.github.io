// The studio's snowflake as a real piece of ice: a ridged solid, ray marched, bending whatever is behind it.
import { painter, pointer, clamp, mix, smooth, calm } from "./stage.js";

const SHADER = `
uniform vec3 br[4];      // branches: where on the arm, how long, half width
uniform vec4 tip;        // diamond: where, half width, half height, wall (0 = solid)
uniform vec3 arm;        // half width, length, hub
uniform mat3 turn;
uniform float dist, melt, wordy, wordZoom;
uniform float band;
uniform sampler2D word, below;

float box(vec2 p, vec2 a, vec2 dir, float len, float w){
  p -= a; vec2 q = vec2(dot(p, dir), p.x*dir.y - p.y*dir.x);
  vec2 d = vec2(abs(q.x - len*.5) - len*.5, abs(q.y) - w);
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.);
}
float rhomb(vec2 p, vec2 b){
  p = abs(p);
  float h = clamp((b.x*(b.x - 2.*p.x) - b.y*(b.y - 2.*p.y))/dot(b, b), -1., 1.);
  float d = length(p - .5*b*vec2(1. - h, 1. + h));
  return d*sign(p.x*b.y + p.y*b.x - b.x*b.y);
}
float shape(vec2 p){
  // one arm is enough: fold the plane six ways, then in half
  p = abs(p);
  const vec2 n = vec2(-.8660254, .5);
  p -= 2.*min(dot(p, n), 0.)*n;
  p.x = abs(p.x);
  float d = box(p, vec2(0), vec2(0, 1), arm.y, arm.x);
  const vec2 dir = vec2(.8660254, .5);
  for (int i = 0; i < 4; i++) if (br[i].y > .004) d = min(d, box(p, vec2(0, br[i].x), dir, br[i].y, br[i].z));
  if (tip.z > .004) { float r = rhomb(p - vec2(0, tip.x), tip.yz); d = min(d, tip.w > 0. ? abs(r + tip.w) - tip.w : r); }
  d = min(d, p.y*.8660254 + p.x*.5 - arm.z);
  return d;
}
const float TOP = .05, SLOPE = .95;
float ice(vec3 p){ float d = shape(p.xy); return max(d, (abs(p.z) + d*SLOPE - TOP)*.725); }
vec3 normal(vec3 p){
  vec2 e = vec2(.0022, 0); float s = p.z < 0. ? -1. : 1.;
  float d = shape(p.xy); vec2 g = vec2(shape(p.xy + e.xy) - d, shape(p.xy + e.yx) - d)/e.x;
  return d > -.002 && abs(p.z) < TOP*.8 ? normalize(vec3(g, .15*s)) : normalize(vec3(g*SLOPE, s));
}
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }

vec3 sky(vec2 q){
  float a = noise(vec2(q.x*1.3 + t*.03, q.y*.35 - t*.02)), b = noise(vec2(q.x*2.6 - t*.045 + 7., q.y*.5));
  vec3 c = mix(vec3(.016, .036, .075), vec3(.045, .11, .2), smoothstep(1.2, -1., q.y));
  return c + vec3(.05, .26, .36)*pow(a*b, 1.6)*1.5*smoothstep(-1.1, .5, q.y);
}
// the letters: the texture only holds the band of the screen they sit in
float letters(vec2 q){
  if (wordy <= 0.) return 0.;
  vec2 uv = q/wordZoom*vec2(res.y/res.x, 1)*.5;
  return texture(word, vec2(uv.x + .5, .5 - uv.y/band), -.6).a*wordy;
}
const vec3 INK = vec3(.84, .915, .985);
vec3 deep(vec2 q){ vec2 uv = q*vec2(res.y/res.x, 1)*.5 + .5; return texture(below, vec2(uv.x, 1. - uv.y)).rgb; }
// the light ice throws back: a few bright bands, cold above and warm at one low edge
vec3 room(vec3 d){
  float up = d.y*.5 + .5;
  vec3 c = mix(vec3(.05, .13, .28), vec3(.62, .86, 1.), up*up);
  c += vec3(.9, 1., 1.05)*smoothstep(.86, .98, sin(d.x*4.5 + d.y*3. + 1.))*.9;
  return c + vec3(1., .72, .4)*pow(max(0., dot(d, normalize(vec3(-.8, -.35, .5)))), 7.)*.7;
}
float snow(vec2 q, float size, float speed){
  q = q*size + vec2(sin(t*.3 + size)*.6, t*speed);
  vec2 i = floor(q), f = fract(q) - .5; float r = hash(i + size);
  vec2 o = vec2(r - .5, hash(i.yx + 3.) - .5)*.6 + vec2(sin(t + r*20.)*.08, 0);
  return smoothstep(.07*r + .02, 0., length(f - o))*step(.55, r);
}
void main(){
  vec2 q = (2.*gl_FragCoord.xy - res)/res.y;
  vec3 air = melt < 1. ? sky(q) : vec3(.016, .05, .1), col = mix(air, INK, letters(q));
  vec3 ro = turn*vec3(0, 0, dist + TOP), rd = turn*normalize(vec3(q, -2.1));
  // enter the slab the flake lives in
  float lim = TOP + .07, a = (sign(ro.z)*lim - ro.z)/rd.z, far = (-sign(ro.z)*lim - ro.z)/rd.z;
  float k = abs(ro.z) > lim ? max(a, 0.) : 0., d = 1., px = 2./(2.1*res.y), cover = 0., near = 1e3, at = k;
  bool hit = false;
  if (length((ro + rd*k).xy) < 1.4) for (int i = 0; i < 44; i++) {
    d = ice(ro + rd*k);
    if (d < px*k*.35) { hit = true; cover = 1.; break; }
    if (d/k < near) { near = d/k; at = k; }
    k += d*.86; if (k > far) break;
  }
  // a ray that only just misses still counts for part of a pixel, which is what keeps the edges smooth
  if (!hit && near < px*1.1) { hit = true; k = at; cover = 1. - near/(px*1.1); }
  vec3 miss = col;
  if (melt < 1.) miss += vec3(.2, .45, .7)*exp(-max(shape((ro + rd*(-ro.z/rd.z)).xy), 0.)*9.)*.28*(1. - melt);
  col = miss;
  if (hit) {
    vec3 p = ro + rd*k, n = normal(p);
    if (dot(n, rd) > 0.) n = -n;
    vec3 v = transpose(turn)*rd, m = transpose(turn)*n;
    // in through the front, out through the facet on the other side
    vec3 in1 = refract(rd, n, .77);
    vec3 back = normal(vec3(p.xy + in1.xy*.06, -p.z));
    vec2 bend = (transpose(turn)*(in1 - rd)).xy*.95 - (transpose(turn)*back).xy*.16;
    vec3 c = vec3(0);
    if (melt < 1.) {
    float frost = noise(p.xy*46.)*.5 + noise(p.xy*120.)*.5;
    bend += (frost - .5)*.035;
    float f = .045 + .955*pow(1. - clamp(-dot(v, m), 0., 1.), 4.);
    vec3 thru = mix(air, INK, vec3(letters(q + bend*.88), letters(q + bend), letters(q + bend*1.14)));
    float solid = clamp(-shape(p.xy)/.045, 0., 1.);
    c = thru*vec3(.8, .93, 1.) + vec3(.13, .27, .42)*(.45 + .55*solid) + vec3(.24, .3, .34)*frost*frost;
    c = mix(c, room(reflect(v, m)), clamp(f*1.2 + .24, 0., 1.));
    vec3 h = normalize(normalize(vec3(.5, .8, .7)) - v);
    c += vec3(1., .98, .95)*pow(max(dot(m, h), 0.), 90.)*1.3;
    c += vec3(.55, .82, 1.)*smoothstep(.014, .0, abs(shape(p.xy) + .006))*.35;   // the cut edge catches the light
    float g = hash(floor(p.xy*150.));                        // glints that come and go
    c += step(.985, g)*pow(.5 + .5*sin(t*2.2 + g*900.), 8.)*.9;
    }
    // as it opens, the ice clears and the dungeon shows through it
    if (melt > 0.) {
    vec3 open = vec3(deep(q + bend*.5*(1. - melt)).r, deep(q + bend*.6*(1. - melt)).g, deep(q + bend*.7*(1. - melt)).b);
    float rim = 1. - smoothstep(0., .02, -shape(p.xy));
    c = mix(c, open + rim*vec3(.5, .8, 1.)*(1. - melt*.6), melt);
    }
    col = mix(miss, c, cover);
  }
  if (melt < 1.) col += (snow(q, 3.5, .35) + snow(q + 3.7, 6., .5)*.7 + snow(q + 9.1, 11., .7)*.45)*vec3(.75, .88, 1.)*(1. - melt);
  col *= 1. - .22*dot(q*.55, q*.55)*(1. - melt);
  frag = vec4(col + (hash(gl_FragCoord.xy + fract(t)) - .5)/255., 1);
}`;

// the studio's own flake, measured from the logo
export const LOGO = { br: [[0.24, 0.23, 0.042], [0.46, 0.28, 0.052]], tip: [0.79, 0.125, 0.205, 0.028], arm: [0.036, 0.62, 0.06] };

const rnd = (a, b) => a + Math.random() * (b - a);
export function newFlake() {
  const n = 2 + Math.floor(Math.random() * 3), br = [];
  for (let i = 0; i < n; i++) {
    const at = 0.17 + (i + rnd(0.1, 0.8)) * 0.58 / n;
    br.push([at, Math.min(at * 0.95, rnd(0.1, 0.36)), rnd(0.024, 0.052)]);
  }
  const reach = rnd(0.7, 0.8), high = rnd(0.07, 0.2);
  return { br, tip: [reach + high * 0.8, high * rnd(0.45, 0.75), high, Math.random() < 0.6 ? rnd(0.014, 0.028) : 0], arm: [rnd(0.022, 0.042), reach, Math.random() < 0.55 ? rnd(0.12, 0.24) : rnd(0.04, 0.08)] };
}

// a flake part-way through growing: arms first, then each branch as the arm passes it, then the tip
function grown(f, g) {
  const out = i => clamp((g - i) / 0.35);
  const ease = k => 1 - (1 - k) ** 3;
  return {
    br: Array.from({ length: 4 }, (_, i) => { const b = f.br[i]; return b ? [b[0], b[1] * ease(out(b[0] * 0.8)), b[2]] : [0, 0, 0]; }).flat(),
    tip: [f.tip[0], ...[1, 2, 3].map(i => f.tip[i] * ease(out(0.68)))],
    arm: [f.arm[0], f.arm[1] * ease(clamp(g / 0.7)), f.arm[2] * ease(clamp(g / 0.25))],
  };
}

function turning(x, y, z) {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [c * e, c * f, -d, b * d * e - a * f, b * d * f + a * e, b * c, a * d * e + b * f, a * d * f - b * e, a * c];
}

export async function makeFlake(canvas) {
  const paint = await painter(canvas, SHADER);
  const blank = document.createElement("canvas");
  blank.width = blank.height = 1;
  paint.texture("word", blank, true);
  paint.texture("below", blank);
  let flake = LOGO, g = calm ? 1.2 : 0, kick = 0, spin = 0, rush = 0;
  return {
    paint,
    grow(f) { flake = f; g = calm ? 1.2 : 0; kick = 1; },
    // the way in from the loading screen: it comes at you out of the distance
    arrive() { if (!calm) { g = 0.35; kick = 1.4; rush = 1; } },
    // open: 0 is a snowflake in the sky, 1 is the view through it
    draw({ t, dt }, { open = 0, wordy = 0, dist = 3.1, band = 1 } = {}) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      // every pixel of the screen while there's something to read. Once you're moving through it, it can be softer.
      const full = Math.min(devicePixelRatio, Math.sqrt(3000000 / (w * h))), scale = open < 0.12 ? full : Math.min(full, Math.sqrt((open < 0.3 ? 1100000 : 800000) / (w * h)));
      paint.size(w * scale, h * scale);
      g = Math.min(1.2, g + dt / 1.9);
      kick *= Math.exp(-dt * 2); rush *= Math.exp(-dt * 3.2);
      spin += dt * (0.12 + kick * 3);
      const still = 1 - smooth(0, 0.55, open);
      const x = (pointer.y * 0.45 + Math.sin(t * 0.5) * 0.12) * still, y = (pointer.x * 0.6 + Math.sin(t * 0.37) * 0.38) * still;
      paint.draw({
        t: t % 1000, ...grown(flake, g), turn: turning(-x, -y, spin),
        dist: dist * Math.exp(-Math.pow(open, 1.5) * 5.6) + rush * 9, melt: smooth(0.1, 0.5, open),
        wordy: wordy * (1 - smooth(0.12, 0.5, open)), wordZoom: (1 + open * open * 6) * (1 - rush * 0.6), band,
      });
    },
  };
}
