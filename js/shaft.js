// Deep Descent's five chapters as one shaft you fall down. Drawn at the game's own pixel size, with its own tiles and bosses.
import { painter, pointer, image, xmas, clamp, mix, smooth, calm } from "./stage.js";

export const DEPTH = 8;            // how far each chapter goes, in shaft units (one is four tiles)
const FLOORS = 10;                 // two to a chapter: who lives there, then the boss
const BOSSES = ["brute", "gunner", "summoner", "juggernaut", "overlord", "claus"];
// who each chapter brings into the game. At Christmas the dasher has a deer for company
const ENEMIES = [["slime", "archer"], xmas ? ["dasher", "dasher-xmas"] : ["dasher"], ["bouncer"], ["ember"], ["lasermaster"]];

const SHADER = `
uniform sampler2D tiles, folk;
uniform vec3 cam, lamp;
uniform vec2 hole[${FLOORS}];      // the way through each floor. The last one has none
uniform vec4 spr[28];              // x, y, z, half size
uniform vec4 look[28];             // where in the sheet, its size, and whether it glows
uniform float heroFrame, heroScale, px;
uniform vec2 hero;
const vec2 HALF = vec2(1.75, 1.3);
const float DEPTH = ${DEPTH}.;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
vec3 tile(float chapter, float wall, vec2 at){
  vec2 c = mod(floor(at*64.), 16.);
  return texture(tiles, (vec2(chapter*16., wall*16.) + c + .5)/vec2(80, 32)).rgb;
}
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int x = i.x ^ i.y;
  return float(((x & 1) << 3) | ((i.y & 1) << 2) | (x & 2) | ((i.y & 2) >> 1))/16.; }
vec3 mood(float c){ return c < .5 ? vec3(.36, .42, .62) : c < 1.5 ? vec3(.3, .55, .25) : c < 2.5 ? vec3(.3, .7, .8) : c < 3.5 ? vec3(.95, .36, .12) : vec3(.55, .3, .95); }
void main(){
  vec2 q = (2.*gl_FragCoord.xy - res)/res.y + 1e-4;   // never exactly along an axis
  vec3 rd = vec3(q, 1.25);
  // the walls
  vec2 w = (sign(rd.xy)*HALF - cam.xy)/(rd.xy + 1e-5);
  float k = min(w.x, w.y); vec3 p = cam + rd*k, n = w.x < w.y ? vec3(-sign(rd.x), 0, 0) : vec3(0, -sign(rd.y), 0);
  vec2 uv = w.x < w.y ? p.zy : p.xz; float kind = 1.;
  // the stone floors, each with a way through
  float gap = DEPTH/2., first = floor(cam.z/gap) + 1.;
  for (float j = 0.; j < 5.; j++) {
    float i = first + j - 1.; if (i > ${FLOORS - 1}.) break;
    vec2 way = hole[int(i)];
    float z = (i + 1.)*gap, h = (z - cam.z)/rd.z;
    if (h > k) break;
    vec3 s = cam + rd*h; vec2 e = abs(s.xy - way) - .78;
    if (max(e.x, e.y) > 0.) { k = h; p = s; n = vec3(0, 0, -1); uv = s.xy; kind = max(e.x, e.y) < .0625 ? 2. : 0.; break; }
    // the thickness of the floor, seen on the way through
    vec2 side = (way + sign(rd.xy)*.78 - cam.xy)/(rd.xy + 1e-5); float m = min(side.x, side.y);
    if (m < h + .25/rd.z && m < k) { k = m; p = cam + rd*m; n = side.x < side.y ? vec3(-sign(rd.x), 0, 0) : vec3(0, -sign(rd.y), 0); uv = side.x < side.y ? p.zy : p.xz; kind = 1.; break; }
  }
  float chapter = clamp(floor((p.z - .01)/DEPTH), 0., 4.);
  vec3 col = tile(chapter, kind > .5 ? 1. : 0., uv + 40.);
  if (kind > 1.5) col = col*.6 + .12;
  // light coming out of the tile itself: coals, and whatever is in the Void
  vec3 glow = vec3(0);
  if (chapter == 3. && kind < .5) glow = col*smoothstep(.45, .8, col.r - col.b)*(.7 + .3*sin(t*2. + floor(uv.x*4.)*2. + floor(uv.y*4.)*3.));
  if (chapter == 4. && kind < .5) glow = col*smoothstep(.2, .5, col.b)*1.1;
  if (chapter == 4. && kind > .5) col *= .5;
  if (chapter == 1. && kind > .5) col *= .62;
  if (chapter == 2.) col *= .62;
  float shine = 0.;
  // everyone standing on a floor, and the coins you fall past
  float lit = k; bool body = false;
  for (int i = 0; i < 28; i++) {
    float h = (spr[i].z - cam.z)/rd.z; if (h < .12 || h > lit) continue;
    vec2 c = ((cam + rd*h).xy - spr[i].xy)/spr[i].w; if (max(abs(c.x), abs(c.y)) >= 1.) continue;
    vec4 l = look[i]; vec2 at = l.xy + floor((c*vec2(1, -1)*.5 + .5)*l.z);
    vec4 s = texelFetch(folk, ivec2(at), 0); if (s.a < .5) continue;
    lit = h; k = h; p = cam + rd*h; n = vec3(0, 0, -1); col = s.rgb; shine = l.w; glow = s.rgb*l.w; body = true;
    chapter = clamp(floor((p.z - .3)/DEPTH), 0., 4.);
  }
  // her lantern, in steps, the way the game would draw it
  vec3 to = lamp - p; float far = length(to);
  float flick = 1. + .05*sin(t*11.) + .04*sin(t*17.3);
  float light = (body ? .8 : max(dot(n, to/far), 0.)*.85 + .15)*flick*4.3/(1. + far*far*.62);
  float fog = exp(-max(k*1.25 - 1., 0.)*.17);
  light = floor(light*7. + bayer(gl_FragCoord.xy))/7.;
  vec3 c = col*(mix(vec3(1.08, .95, .78), mood(chapter)*1.7, .22)*light + mood(chapter)*.3) + glow*.95;
  c = mix(mood(chapter)*.035, c, fog);
  // dust and sparks streaming up past you
  for (float j = 1.; j < 5.; j++) {
    float r = .35*j + .25; float an = atan(q.y, q.x), z = 1.25*r/max(length(q), .001);
    vec2 cell = vec2(floor((an + 3.1416)*7.*j), floor((z + cam.z)*2.5));
    float g = hash(cell + j*13.);
    if (g > .955 && z*1.25 < k && fract((an + 3.1416)*7.*j) < .13 && fract((z + cam.z)*2.5) < .3) c += (mood(chapter)*.5 + .12)*exp(-z*.35);
  }
  // she falls just ahead of you
  vec2 cell = floor((gl_FragCoord.xy - hero*res)/heroScale) + vec2(8, 10);
  if (cell.x >= 0. && cell.x < 16. && cell.y >= 0. && cell.y < 20.) {
    vec4 s = texelFetch(folk, ivec2(heroFrame*16. + cell.x, 288. + 40. + 19. - cell.y), 0);
    if (s.a > .5) c = s.rgb*1.12;
  }
  float ring = length((gl_FragCoord.xy - hero*res)/res.y);
  c += vec3(1., .7, .35)*(floor(max(0., .3 - ring)*14. + bayer(gl_FragCoord.xy))/14.)*.42;
  frag = vec4(c, 1);
}`;

export async function makeShaft(canvas) {
  const load = names => Promise.all(names.map(n => image(`deep-descent/${n}.png`)));
  const [[tiles, hero, coin], bosses, enemies] = await Promise.all([load(["tiles", xmas ? "hero-xmas" : "hero", "coin"]), load(BOSSES), Promise.all(ENEMIES.map(load))]);
  // one sheet: a boss per 32 px row, then a 16 px row of enemies per chapter, then her, then a coin
  const sheet = document.createElement("canvas"), g = sheet.getContext("2d");
  sheet.width = 128; sheet.height = 400;
  bosses.forEach((im, i) => g.drawImage(im, 0, i * 32));
  enemies.forEach((ims, c) => ims.forEach((im, i) => g.drawImage(im, i * 64, 192 + c * 16)));
  g.drawImage(hero, 0, 288);
  g.drawImage(coin, 100, 300);
  const paint = await painter(canvas, SHADER);
  paint.texture("tiles", tiles);
  paint.texture("folk", sheet);

  const gap = DEPTH / 2, hole = [], things = [];
  for (let chapter = 0; chapter < 5; chapter++) {
    const side = chapter % 2 ? -1 : 1, last = chapter === 4;
    // first floor: the chapter's own enemy, or one on each side of the way down if there are two
    const z = chapter * DEPTH + gap - 0.12, own = ENEMIES[chapter], pair = own.length === 2;
    hole.push(pair ? [0, 0] : [side * 0.6, 0.1]);
    own.forEach((_, i) => things.push({ x: pair ? (i ? 1.2 : -1.2) : side * -0.85, y: -0.1, z, half: pair ? 0.42 : 0.56, col: i * 64, row: 192 + chapter * 16, size: 16 }));
    // second floor: the boss. At Christmas the Glacier has two, because Claus takes the Summoner's place
    const both = xmas && chapter === 2, boss = (x, y, half, row) => things.push({ x, y, z: z + gap, half, row: row * 32, size: 32, boss: true });
    hole.push(last ? [9, 9] : both ? [0, 0] : [side * -0.72, 0.2]);
    if (both) { boss(-1.08, -0.1, 0.74, 2); boss(1.08, -0.1, 0.74, 5); }
    else boss(last ? 0 : side * 0.86, last ? 0.1 : -0.2, 0.92, chapter);
  }
  // the way she falls: through the middle of every hole
  const path = z => {
    const i = z / gap - 1, a = Math.floor(i), k = smooth(0, 1, i - a), at = n => n < 0 || n > FLOORS - 2 ? [0, 0] : hole[n], A = at(a), B = at(a + 1);
    return [mix(A[0], B[0], k), mix(A[1], B[1], k)];
  };

  return {
    deepest: DEPTH * 5 - 1.4,
    draw({ t }, z) {
      const px = parseFloat(getComputedStyle(canvas).getPropertyValue("--px"));
      paint.size(Math.ceil(canvas.clientWidth / px), Math.ceil(canvas.clientHeight / px));
      const [x, y] = path(z), spr = [], look = [];
      const cam = [x + pointer.x * 0.16, y - pointer.y * 0.12, z];
      const near = things.filter(o => o.z > z).slice(0, 12);
      const tall = canvas.clientWidth < canvas.clientHeight;
      for (const o of near) {
        // a phone only sees the middle of the shaft, so everyone moves in closer to the way down
        const [way] = path(o.z + 0.12);
        spr.push(tall ? way + (o.x - way) * 0.56 : o.x, o.y + Math.sin(t * 2 + o.row + o.x) * (o.boss ? 0.02 : 0.035), o.z, tall ? o.half * 0.72 : o.half);
        look.push((o.col ?? 0) + Math.floor(t * 6 + o.row / 7) % 4 * o.size, o.row, o.size, o.boss ? 0.34 : 0.14);
      }
      // coins hang in a spiral all the way down
      for (let i = Math.ceil((z + 0.5) / 0.7), n = near.length; n < 28; n++, i++) {
        const at = i * 0.7, [cx, cy] = path(at), a = i * 0.55;
        const wide = i % 9 < 5 && at < DEPTH * 5 - 2;
        spr.push(cx + Math.cos(a) * 0.52, cy + Math.sin(a) * 0.52, wide ? at : -9, 0.07);
        look.push(100, 300, 6, 0.55);
      }
      const at = [0.5 + pointer.x * 0.03 + Math.sin(t * 0.9) * 0.012, (innerWidth > 900 ? 0.42 : 0.36) + Math.sin(t * 1.3) * 0.02 - pointer.y * 0.02];
      paint.draw({
        t: t % 1000, cam, hole: hole.flat(), spr, look, hero: at, heroScale: innerWidth > 900 ? 2 : 1, heroFrame: calm ? 0 : Math.floor(t * 14) % 6,
        lamp: [cam[0] + pointer.x * 0.35, cam[1] - pointer.y * 0.3, z + 1.1],
      });
    },
  };
}
