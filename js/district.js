// CitroGang's Courtyards at night, lit and rained on. The picture is the game's own; the weather is added here.
import { painter, pointer, image, mix, calm } from "./stage.js";

const SHADER = `
uniform sampler2D back, front, wet, walk;
uniform vec2 cam, torch; uniform float zoom, flash;
uniform vec4 crew[8];
const vec2 SIZE = vec2(1888, 1180);
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
// pixels stay square and sharp at any zoom
vec2 crisp(vec2 p){ vec2 b = floor(p + .5); return b + clamp((p - b)*zoom, -.5, .5); }
vec3 lum(vec3 c){ return vec3(dot(c, vec3(.3, .55, .15))); }
void main(){
  vec2 s = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 p = cam + (s - res*.5)/zoom, uv = crisp(p)/SIZE, cell = floor(p);
  float street = texture(wet, uv).r;
  vec3 col = textureLod(back, uv, 0.).rgb;
  for (int i = 0; i < 8; i++) {
    vec2 c = floor(p - crew[i].xy); if (c.x < 0. || c.y < 0. || c.x >= 44. || c.y >= 60.) continue;
    vec4 w = texelFetch(walk, ivec2(c + vec2(crew[i].z*44., crew[i].w*60.)), 0);
    if (w.a > .5) { col = w.rgb*.95; street = 0.; }
  }
  vec4 f = textureLod(front, uv, 0.); col = mix(col, f.rgb/max(f.a, .001), f.a);
  street *= 1. - f.a;

  // now and then somebody turns a light off, or on
  vec2 win = floor(p/vec2(11., 15.)); float who = hash(win);
  vec4 nf = textureLod(front, uv, 3.);
  float around = lum(mix(textureLod(back, uv, 3.).rgb, nf.rgb/max(nf.a, .01), nf.a)).r;
  float bright = smoothstep(.1, .22, lum(col).r - around)*(1. - street);
  float out1 = step(.62, who)*smoothstep(.35, .4, sin(t*.23 + who*80.));
  col = mix(col, col*vec3(.3, .34, .48), bright*out1);

  // light hangs in wet air
  vec3 haze = vec3(0);
  for (float j = 0.; j < 8.; j++) {
    vec2 o = vec2(cos(j*2.4), sin(j*2.4))*sqrt(j + .5)*11./SIZE; vec4 hf = textureLod(front, uv + o, 3.6);
    vec3 h = mix(textureLod(back, uv + o, 3.6).rgb, hf.rgb/max(hf.a, .01), hf.a); haze += max(h - vec3(.4, .4, .43), 0.)/8.;
  }
  col += haze*vec3(1.2, 1., .8)*.8;

  // wet ground: whatever shines above it runs down it, broken up by the drops
  if (street > .05) {
    vec2 g = p*vec2(1, 2)/26.; vec2 id = floor(g); float ripple = 0.;
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      vec2 at = id + vec2(x, y) - step(fract(g), vec2(.5)) ; float h = hash(at + 7.);
      float age = fract(t*(.7 + h*.5) + h*9.); vec2 c = at + .5 + (vec2(hash(at + floor(t*(.7 + h*.5) + h*9.)), h) - .5)*.6;
      float d = length(g - c); ripple += smoothstep(.07, 0., abs(d - age*.5))*(1. - age);
    }
    float wob = sin(cell.y*.55 + t*2.6)*1.6 + ripple*4.;
    vec3 run = vec3(0);
    for (float j = 1.; j < 9.; j++) {
      vec2 q = (cell + .5 + vec2(wob*(.4 + j*.18), -j*11.))/SIZE; vec4 b = textureLod(front, q, 2.);
      vec3 l = mix(textureLod(back, q, 2.).rgb, b.rgb/max(b.a, .01), b.a);
      run += max(l - .3, 0.)*(1.15 - j*.1);
    }
    col = col*.86 + min(run, 1.1)*street*.6 + ripple*street*vec3(.1, .13, .17);
  }
  // the pointer is a torch
  float beam = length((p - torch)*vec2(1, 1.6)); col *= 1. + .85*(floor(smoothstep(120., 0., beam)*6.)/6.)*vec3(1., .86, .6);

  // lightning: the whole yard, flat and blue, for a moment
  col = mix(col, lum(col)*vec3(1.3, 1.6, 2.2) + vec3(.03, .04, .08), flash*.5);

  // three depths of rain
  for (float j = 0.; j < 3.; j++) {
    float size = 2. + j*1.5; vec2 r = floor(s/(max(1., res.y/450.)*(1. + j*.5))); r.x += floor(r.y*.33);
    float lane = hash(vec2(r.x, j)); float y = fract(r.y/(130. + 60.*lane) - t*(1.5 + lane + j*.45) + lane*7.);
    col += step(.93, lane)*step(.94, y)*vec3(.4, .48, .62)*(.16 + j*.09)*(1. + flash*2.);
  }
  vec2 edge = min(p, SIZE - p); col = mix(vec3(.062, .062, .078), col, smoothstep(-10., 90., min(edge.x, edge.y)));
  vec2 v = s/res - .5; col *= 1. - dot(v, v)*.55;
  frag = vec4(col, 1);
}`;

export async function makeDistrict(canvas) {
  const [back, front, wet, walk] = await Promise.all(["back.webp", "front.webp", "wet.png", "crew-walk.png"].map(n => image("citrogang/" + n)));
  const paint = await painter(canvas, SHADER);
  paint.texture("back", back, true);
  paint.texture("front", front, true);
  paint.texture("wet", wet, true);
  paint.texture("walk", walk);
  let next = 3, struck = -9;
  return {
    // x, y: the point of the picture in the middle of the frame. zoom: screen pixels to one of the game's
    draw({ t, quality }, x, y, zoom) {
      const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1500000 / (canvas.clientWidth * canvas.clientHeight))) * quality;
      paint.size(canvas.clientWidth * scale, canvas.clientHeight * scale);
      if (!calm && t > next) { struck = t; next = t + 9 + Math.random() * 9; }
      const age = t - struck, flash = calm ? 0 : age < 0.09 ? 1 : age < 0.2 ? 0.25 : 0.8 * Math.exp(-(age - 0.2) * 4);
      // the crew walks the long street, one after another
      const crew = Array.from({ length: 8 }, (_, i) => {
        const k = ((t + 24 - i * 1.7) / 60 % 1 + 1) % 1;
        return [Math.round(mix(343, 1479, k)), Math.round(mix(372, 940, k)), calm ? 0 : Math.floor(t / 0.175 + i) % 4, i];
      });
      const cam = [x + pointer.x * 14, y + pointer.y * 9];
      paint.draw({
        t: t % 1000, cam, zoom: zoom * scale, flash, crew: crew.flat(),
        torch: pointer.tx || pointer.ty ? [cam[0] + pointer.x * innerWidth / 2 / zoom, cam[1] + pointer.y * innerHeight / 2 / zoom] : [-999, -999],
      });
      return flash;
    },
  };
}
