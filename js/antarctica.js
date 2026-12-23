// Project Antarctica: the station at dusk, going into the polar night as you scroll.
import { painter, pointer, image } from "./stage.js";

const SHADER = `
uniform sampler2D photo; uniform float night, wide; uniform vec2 look;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
const float SHORE = .738;
// curtains: a wandering line, lit from its lower edge upwards
vec3 aurora(vec2 p){
  vec3 c = vec3(0);
  for (float i = 0.; i < 4.; i++) {
    float x = p.x*(1.5 + i*.35) + i*2.7 + t*.018*(1. + i*.4);
    float line = .44 - i*.075 + (noise(vec2(x, t*.05 + i)) - .5)*.32 + (noise(vec2(x*3.7, t*.09)) - .5)*.07;
    float up = line - p.y;
    float rays = .45 + .55*noise(vec2(x*26. + sin(t*.2 + i), t*.35)); rays *= .55 + .45*noise(vec2(x*5., t*.13 + 4.));
    float body = smoothstep(-.012, .012, up)*exp(-max(up, 0.)*(7. - i*.6));
    c += body*rays*mix(vec3(.12, 1., .55), vec3(.42, .22, .95), clamp(up*4.6, 0., 1.))*(1. - i*.17);
  }
  return c;
}
float lamp(vec2 p, vec2 at, float r){ return exp(-dot((p - at)*vec2(1.778, 1), (p - at)*vec2(1.778, 1))/(r*r)); }
vec3 lamps(vec2 p){
  float w = lamp(p, vec2(.852, .591), .012) + lamp(p, vec2(.893, .591), .011) + lamp(p, vec2(.9225, .589), .011) + lamp(p, vec2(.774, .597), .008) + lamp(p, vec2(.786, .597), .008) + lamp(p, vec2(.8325, .607), .012);
  float b = lamp(p, vec2(.2145, .575), .006) + lamp(p, vec2(.2365, .575), .006) + lamp(p, vec2(.2585, .575), .006) + lamp(p, vec2(.281, .575), .006);
  float halo = lamp(p, vec2(.86, .6), .1)*.16 + lamp(p, vec2(.25, .58), .06)*.12;
  return vec3(1., .66, .28)*(w*1.1 + b + halo);
}
float snow(vec2 q, float size, float speed){
  q = q*size + vec2(-t*speed*.7 + sin(t*.4 + size)*.3, t*speed); vec2 i = floor(q), f = fract(q) - .5; float r = hash(i + size);
  vec2 o = vec2(r - .5, hash(i.yx + 3.) - .5)*.6; return smoothstep(.09*r + .02, 0., length((f - o)*vec2(1, 1.2)))*step(.45, r);
}
vec3 graded(vec2 p){
  vec3 c = texture(photo, p).rgb;
  float l = dot(c, vec3(.3, .55, .15));
  float skyish = smoothstep(.36, .7, l)*smoothstep(.62, .5, p.y);          // masts and roofs stay dark in front of it
  vec3 dark = mix(vec3(l), c, .5)*vec3(.1, .17, .33)*1.05;
  dark = mix(dark, vec3(.012, .03, .075) + vec3(.02, .05, .1)*p.y*1.4, skyish*.86);
  vec3 a = aurora(p);
  dark += a*skyish*.95 + l*l*vec3(.05, .24, .19)*(1. - skyish)*.62;         // and the snow picks up its colour
  vec2 g = floor(p*vec2(420, 236)); float s = hash(g); vec2 so = fract(p*vec2(420, 236)) - .5;
  dark += skyish*step(.9965, s)*smoothstep(.4, .0, length(so))*(.6 + .4*sin(t*2. + s*4000.))*1.2*smoothstep(.55, .3, p.y);
  dark += lamps(p)*1.3;
  return mix(c, dark, night);
}
void main(){
  // cover the frame, holding on to the shoreline
  vec2 s = gl_FragCoord.xy/res; s.y = 1. - s.y;
  float shape = res.x/res.y, z = 1.06;
  vec2 fit = shape > 1.7778 ? vec2(1, 1.7778/shape) : vec2(shape/1.7778, 1);
  vec2 p = (s - .5)*fit/z + vec2(mix(.72, .5, smoothstep(.5, 1.4, shape)), .5) + look*vec2(.012, .008);
  p.y = min(p.y + (1. - fit.y)*.16, .999);
  vec3 c;
  float w = p.y - SHORE, water = smoothstep(0., .012, w);
  vec2 q = p;
  if (w > 0.) {
    float far = .012 + w;
    float a = noise(vec2(p.x*34./(far*9. + .35), 1.6/far + t*.9)) - .5, b = noise(vec2(p.x*80./(far*9. + .35) + 9., 3.1/far - t*1.3)) - .5;
    q += vec2(a*.6 + b*.35, a*.35 + b*.2)*w*.14;
    c = graded(q);
    // the sky and the windows again, upside down
    vec2 m = vec2(p.x + (a + b)*.03, SHORE - w*1.75 + (a*.9 + b*.5)*.09);
    float calmness = 1. - smoothstep(.45, .75, dot(texture(photo, q).rgb, vec3(.33)));
    c += night*calmness*(aurora(vec2(m.x, m.y - .12))*.5 + lamps(vec2(m.x, .6 + (w - .06 + a*.04)*.35))*.55)*water;
  } else c = graded(p);
  vec2 sq = (s - .5)*vec2(shape, -1.);
  float fall = snow(sq, 7., .55)*1. + snow(sq + 4., 13., .8)*.7 + snow(sq + 8., 24., 1.1)*.5;
  c += fall*mix(.55, .5, night)*vec3(.9, .96, 1.);
  c *= 1. - .3*dot(s - .5, s - .5);
  c = mix(c, vec3(.039, .09, .157), smoothstep(.12, 0., s.y)*.0);
  frag = vec4(c + (hash(gl_FragCoord.xy + fract(t)) - .5)/200., 1);
}`;

export async function makeAntarctica(canvas) {
  const photo = await image(innerWidth * devicePixelRatio > 1300 ? "vernadsky.webp" : "vernadsky-1200.webp");
  const paint = await painter(canvas, SHADER);
  paint.texture("photo", photo, true);
  return {
    draw({ t, quality }, night) {
      const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1200000 / (canvas.clientWidth * canvas.clientHeight))) * quality;
      paint.size(canvas.clientWidth * scale, canvas.clientHeight * scale);
      paint.draw({ t: t % 1000, night, look: [pointer.x, pointer.y] });
    },
  };
}
