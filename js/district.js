// CitroGang's Courtyards at night, lit and rained on. The picture is the game's own; the weather is added here.
import { painter, pointer, image, mix, clamp, smooth, calm } from "./stage.js";

// the baked picture holds 1.8 of its pixels to one of the game's; a tile is this far across and down
const TX = 28.8, TY = 14.4, ZERO = [1560, 600];
const place = (x, y) => [ZERO[0] + (x - y) * TX, ZERO[1] + (x + y) * TY];
const LANE = 26.7;  // where the crew walks: front.webp is everything that stands nearer than this
const LAMPS = [[6.5, 7.5], [24.5, 13.5], [24.5, 21.5], [42.5, 9.5], [30.5, 24.5], [10.5, 29.5], [36.5, 29.5], [47.5, 24.5]];
// the game's own light on people: the grey evening, warmer near a lamp
const light = (x, y) => {
  let k = 0;
  for (const [lx, ly] of LAMPS) k += 0.75 * Math.max(0, 1 - Math.hypot(x - lx, y - ly) / 7) ** 1.7;
  k = Math.min(k, 0.8);
  return [0.74 + k, 0.82 + k * 0.66, 0.98 + k * 0.3];
};

const SHADER = `
uniform sampler2D back, front, wet, walk;
uniform vec2 cam, torch; uniform float zoom, flash;
uniform vec4 crew[8], glow[8];
const vec2 SIZE = vec2(3390, 2160), CELL = vec2(90, 112), FOOT = vec2(44, 88);
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
vec3 lum(vec3 c){ return vec3(dot(c, vec3(.3, .55, .15))); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 p = cam + (s - res*.5)/zoom, uv = p/SIZE;
  float street = texture(wet, uv).r, lod = max(0., -log2(zoom));
  vec3 col = texture(back, uv).rgb;
  vec4 f = texture(front, uv);

  // wet ground: whatever shines above it runs down it, broken up by the drops
  if (street > .05) {
    vec2 g = p*vec2(1, 2)/44.; vec2 id = floor(g); float ripple = 0.;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      vec2 at = id + vec2(x, y) - step(fract(g), vec2(.5)); float h = hash(at + 7.);
      float n = t*(.7 + h*.5) + h*9., age = fract(n); vec2 c = at + .5 + (vec2(hash(at + floor(n)), h) - .5)*.6;
      ripple += smoothstep(.05, 0., abs(length(g - c) - age*.4))*(1. - age);
    }
    float wob = sin(p.y*.3 + t*2.4)*2. + ripple*5.;
    vec3 run = vec3(0);
    for (float j = 1.; j < 9.; j++) {
      vec2 q = (p + vec2(wob*(.4 + j*.18), -j*17.))/SIZE; vec4 b = textureLod(front, q, 3.);
      vec3 l = textureLod(back, q, 3.).rgb*(1. - b.a) + b.rgb;
      run += l*max(lum(l).r - .36, 0.)*(2.6 - j*.22);
    }
    col += min(run, 1.)*street*.32 + ripple*street*vec3(.07, .09, .12);
  }

  for (int i = 0; i < 8; i++) {
    vec2 c = p - crew[i].xy + FOOT;
    col *= 1. - .5*glow[i].a*smoothstep(1., .3, length((c - FOOT)/vec2(25, 11)));
    if (c.x < 1. || c.y < 1. || c.x > CELL.x - 1. || c.y > CELL.y - 1.) continue;
    vec4 w = textureLod(walk, (c + crew[i].zw*CELL)/(CELL*vec2(16, 8)), min(lod, 2.))*glow[i].a;
    col = col*(1. - w.a) + w.rgb*glow[i].rgb;
  }
  col = col*(1. - f.a) + f.rgb;

  // the pointer is a torch
  float beam = length((p - torch)*vec2(1, 1.6)); col *= 1. + .8*smoothstep(230., 0., beam)*vec3(1., .82, .55);

  // lightning: the whole yard, flat and blue, for a moment
  col = mix(col, lum(col)*vec3(1.3, 1.6, 2.2) + vec3(.03, .04, .08), flash*.45);

  // three depths of rain
  for (float j = 0.; j < 3.; j++) {
    vec2 r = s/res.y*900./(.8 + j*.35); r.x += r.y*.25;
    float lane = hash(vec2(floor(r.x/9.), j)), y = fract(r.y/(330. + 160.*lane) - t*(1.3 + lane*.8 + j*.2) + lane*7.);
    float line = smoothstep(.13, .03, abs(fract(r.x/9.) - .5)); col += step(.62, lane)*line*smoothstep(.93, 1., y)*vec3(.8, .87, .92)*(.12 + j*.06)*(1. + flash*2.);
  }
  vec2 edge = min(p, SIZE - p); col = mix(vec3(.102, .129, .188), col, smoothstep(-10., 90., min(edge.x, edge.y)));
  vec2 v = s/res - .5; col *= 1. - dot(v, v)*.5;
  frag = vec4(col, 1);
}`;

export async function makeDistrict(canvas) {
  const [back, front, wet, walk] = await Promise.all(["back.webp", "front.webp", "wet.png", "crew-walk.webp"].map(n => image("citrogang/" + n)));
  const paint = await painter(canvas, SHADER);
  paint.texture("back", back, true);
  paint.texture("front", front, true);
  paint.texture("wet", wet, true);
  paint.texture("walk", walk, true);
  let next = 3, struck = -9;
  return {
    // x, y: the point of the picture in the middle of the frame. zoom: screen pixels to one of the game's
    draw({ t, quality }, x, y, zoom) {
      const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1500000 / (canvas.clientWidth * canvas.clientHeight))) * quality;
      paint.size(canvas.clientWidth * scale, canvas.clientHeight * scale);
      if (!calm && t > next) { struck = t; next = t + 9 + Math.random() * 9; }
      const age = t - struck, flash = calm ? 0 : age < 0.09 ? 1 : age < 0.2 ? 0.25 : 0.8 * Math.exp(-(age - 0.2) * 4);
      // the crew walks the long street, in at one end and out at the other, a step for every bit of road
      const crew = [], glow = [];
      for (let i = 0; i < 8; i++) {
        const x = (calm ? 34 : t * 2.1 % 78) - i * 2.1, at = place(clamp(x, 0, 54), LANE);
        crew.push(...at, calm ? 4 : Math.floor(((x + 90) / 1.75 % 1) * 16), i);
        glow.push(...light(x, LANE), smooth(0.5, 3, x) * smooth(53.5, 51, x));
      }
      const cam = [x + pointer.x * 14, y + pointer.y * 9];
      paint.draw({
        t: t % 1000, cam, zoom: zoom * scale, flash, crew, glow,
        torch: pointer.tx || pointer.ty ? [cam[0] + pointer.x * innerWidth / 2 / zoom, cam[1] + pointer.y * innerHeight / 2 / zoom] : [-999, -999],
      });
      return flash;
    },
  };
}
