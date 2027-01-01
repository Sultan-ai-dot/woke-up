// Картина дня. Каждый столбец пикселей — своё время суток: слева ночь, потом рассвет,
// день, закат и снова ночь. Горы — ясность ума, открытая вода между ними — сон.
import { W as SW, H as SH, texture as skyTexture } from './sky.js';
import { W as TW, H as TH, PERIOD } from './terrain.js';
import { SHORE } from './shape.js';

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uT0, uSpan, uC0, uC1, uUnit, uTime, uSnow, uRise, uSun, uSummer, uTall;
uniform sampler2D uCurve, uTerr, uSky, uWorld; uniform vec4 uMoon; uniform vec2 uMoonDir;
out vec4 o;
const float SH = ${SHORE}, PER = ${PERIOD.toFixed(3)};
#define TALL uTall
float dither(vec2 p){ return (fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5) / 255.; }
float hash(float n){ return fract(sin(n * 91.345) * 47453.5453); }
vec4 curve(float t, float row){ return texture(uCurve, vec2((t - uC0) / (uC1 - uC0), row)); }
vec4 terr(float X, float z){ return texture(uTerr, vec2(X / PER, z)); }
vec4 wave(float X, float z){ return texture(uTerr, vec2(X / PER, abs(fract(z * .5) * 2. - 1.))); }
vec3 lut(float alt, float row){ float u = pow(clamp((alt + 20.) / 80., 0., 1.), .625); return texture(uSky, vec2((u * ${SW - 1}. + .5) / ${SW}., (row + .5) / ${SH}.)).rgb; }
vec3 skyAt(float alt, float h){ return lut(alt, 2. + (1. - clamp(h * 1.35, 0., 1.)) * ${SH - 3}.); }
float altitude(float t){ return curve(t, .25).b * 90.; }
// Сумерки на картине вдвое длиннее настоящих: иначе рассвет был бы шириной в палец
float slow(float a){ return a * (.46 + .54 * smoothstep(3., 30., abs(a))); }
vec3 gamma(vec3 c){ return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec3 linear(vec3 c){ return pow(c, vec3(2.2)); }
`;

// Неподвижная часть картины: небо, светила, хребты. Перерисовывается, только когда меняется график.
const WORLD =
  COMMON +
  `
vec3 dusk(float t, float y){ // граница дня и ночи волнистая, как край облака, и смыкается к зениту
  float X = (t - 12.) * uUnit, w = (wave(X * .21 + .13, .35 + y * .55).r - .45) * 2.6 + (wave(X * .6 + .5, y * 1.3).r - .45) * .9;
  float a = slow(altitude(t + w * smoothstep(.02, .3, y))); return skyAt(a - 10. * y * smoothstep(26., 4., a) * smoothstep(-20., -10., a), y); }
// Солнце каждый час, как на снимке с многократной экспозицией
vec3 suns(float t, float y, vec3 c){
  float px = 1. / uRes.y;
  for (int i = 0; i < 2; i++) {
    float k = floor(t) + float(i), a = altitude(k); if (a < -.5) continue;
    float d = length(vec2((t - k) * uUnit, y - (uTall + .03) * (1. - exp(-a / 14.))));
    c = mix(c, min(lut(a, 1.) * 1.1 + .1, 1.), smoothstep(.0085 + px, .0085 - px, d) * .5);
  }
  float a = altitude(uSun);
  if (a > -2.) {
    float d = length(vec2((t - uSun) * uUnit, y - (uTall + .03) * (1. - exp(-a / 14.)))); vec3 s = lut(max(a, 1.), 1.);
    c += s * (exp(-d * 13.) * .28 + exp(-d * 34.) * .5) * smoothstep(-2., 1., a) * (1. - c * .6) * smoothstep(-5., 2., slow(altitude(t)));
    c = mix(c, mix(vec3(1., .8, .5), vec3(1., .985, .93), smoothstep(0., 12., a)), smoothstep(.022 + px, .022 - px, d));
  }
  return c;
}
vec3 moonDisc(float t, float y, vec3 c){
  if (uMoon.z < 0.) return c;
  vec2 q = vec2((t - uMoon.x) * uUnit, y - uMoon.y) / .023; float r = length(q), dark = smoothstep(2., -8., altitude(t));
  c += vec3(.13, .17, .25) * exp(-r * .5) * uMoon.z * dark * .8;
  if (r < 1.1) {
    vec3 n = vec3(q, sqrt(max(0., 1. - r * r))); float e = uMoon.w, lit = dot(n, vec3(uMoonDir * sin(e), -cos(e)));
    float spots = .8 + .2 * smoothstep(.35, .75, terr(q.x * .09 + .4, .35 + q.y * .12).a);
    c = mix(c, mix(vec3(.05, .07, .12), vec3(.97, .95, .88) * spots, smoothstep(-.06, .16, lit)), smoothstep(1.05, .97, r) * mix(.5, 1., dark));
  }
  return c;
}
vec3 clouds(float t, float y, vec3 c){
  float a = slow(altitude(t)), X = (t - 12.) * uUnit, n = wave(X * .33 + .7, .3 + y * 1.1).r + .55 * wave(X * .85, .2 + y * 2.3).r + .25 * wave(X * 2.1, y * 5.).r;
  float m = smoothstep(.75, 1.35, n) * smoothstep(.1, .24, y) * smoothstep(.7, .4, y) * .4;
  vec3 lit = mix(skyAt(a, .02) * 1.05, lut(max(a, 1.), 1.), .45) + vec3(.5, .12, .08) * exp(-pow((a + 1.) / 3.5, 2.));
  return mix(c, lit, m * smoothstep(-7., 0., a));
}
// Дальний берег: низкие хребты в дымке
vec4 ranges(float t, float X, float y){
  float a = slow(altitude(t)), moon = curve(t, .75).g; vec4 acc = vec4(0.);
  for (int i = 0; i < 2; i++) {
    float f = float(i), s = 1.1 - f * .35, off = .37 + f * .93;
    float top = (.105 - f * .045) * (.35 + .75 * terr(X * s + off, .8).r), cover = smoothstep(-.8, .8, (top - y) * uRes.y);
    if (cover > 0.) {
      vec4 m = terr(X * s + off, .25 + .5 * clamp(y / top, 0., 1.));
      vec3 n = normalize(vec3(-m.g * .4, 1., m.b * .4)), L = normalize(vec3(curve(t, .25).a, .5, .5));
      float d = max(dot(n, L), 0.), sn = smoothstep(uSnow - .25, uSnow + .1, y / top * .9 + (m.a - .5) * .3);
      vec3 k = mix(vec3(.14, .16, .21), vec3(.84, .88, .95), sn) * (lut(a, 0.) * 1.1 + lut(a, 1.) * d * .8 * smoothstep(-3., 4., a) + vec3(.07, .1, .17) * moon * d * smoothstep(0., -6., a) + vec3(.014, .027, .045) * smoothstep(0., -8., a));
      acc.rgb = mix(acc.rgb, mix(k, dusk(t, .012), .6 - f * .2), cover); acc.a = max(acc.a, cover);
    }
  }
  return acc;
}
// Тянь-шаньская ель узкая, как свеча: три ряда у самой воды
float spruce(float X, float y, float e){
  float m = 0., grove = smoothstep(.38, .62, wave(X * 1.3 + .3, .55).a + .25 * (wave(X * 4., .3).a - .5)) * smoothstep(.06, .3, e);
  for (int j = 0; j < 3; j++) {
    float cw = .0052 + .0012 * float(j), u = X / cw + float(j) * 3.7, id = floor(u), k = hash(id + float(j) * 31.), tall = (.01 + .022 * k) * grove * (1. - .18 * float(j)), q = (y - .002 * float(j)) / max(tall, 1e-4);
    float w = (1. - q) * .5 * (.72 + .28 * fract(q * 6. + k)); m = max(m, step(.1, grove) * step(0., y) * step(q, 1.) * smoothstep(w + .12, w - .05, abs(fract(u) - .5 + (k - .5) * .25)));
  }
  return m;
}
const float LIFT = .03;
float ground(float X, float z, float e){ return e * TALL * terr(X, z).r + z * LIFT * smoothstep(0., .12, e); }
void main(){
  vec2 p = gl_FragCoord.xy / uRes; float y = p.y * (1. - SH), t = uT0 + p.x * uSpan, X = (t - 12.) * uUnit;
  vec3 c = clouds(t, y, dusk(t, y)); c = suns(t, y, moonDisc(t, y, c)); float open = 1.;
  vec4 far = ranges(t, X, y); c = mix(c, far.rgb, far.a); open -= far.a;
  vec4 cu = curve(t, .25), ex = curve(t, .75); float e = cu.r * uRise, a = cu.b * 90., sa = slow(a), land = 0., hit = -1., prev = 0., top = 0.; const int N = 44;
  if (e > .002) for (int i = 1; i <= N; i++) { // от зрителя вглубь до первого склона, закрывающего пиксель
    float q = float(i) / float(N), g = ground(X, q, e); top = max(top, g);
    if (g >= y) { float lo = prev, hi = q; for (int k = 0; k < 6; k++) { float m = (lo + hi) * .5; if (ground(X, m, e) >= y) hi = m; else lo = m; } hit = hi; break; }
    prev = q;
  }
  land = hit < 0. ? clamp(1. - (y - top) * uRes.y / (1. - SH), 0., 1.) * step(.002, e) : 1.; if (hit < 0.) hit = .8;
  float trees = spruce(X, y, e);
  if (land > 0. || trees > 0.) {
    vec4 m = terr(X, hit), f = wave(X * 2.3 + .2, y * 4.1 + X * .4), f2 = wave(X * 5.3, y * 9.); float h = e * m.r;
    float de = (curve(t + .15, .25).r - curve(t - .15, .25).r) / (.3 * uUnit) * uRise;
    vec2 g = vec2(e * m.g + de * m.r, e * m.b) * TALL; float steep = length(g) + (f.a - .5) * .7 + (f2.a - .5) * .3, hard = smoothstep(1.05, 1.9, steep);
    vec3 n = normalize(vec3(-g.x - f.g * .03 * hard, 1., g.y + f.b * .02 * hard));
    vec3 L = normalize(vec3(cu.a * 1.15, max(.25, sin(radians(max(a, 0.))) * 1.1), .6)), ML = normalize(vec3(clamp((uMoon.x - t) * .12, -1., 1.), .5, .6));
    float sh = 1.; // тень от соседних склонов
    for (int i = 1; i <= 10; i++) {
      float s = float(i) * .014, q = hit - L.z * s * 1.4; if (q < 0.) break;
      sh = min(sh, 1. - smoothstep(0., .045, curve(t + L.x * s / uUnit, .25).r * uRise * TALL * terr(X + L.x * s, q).r - (h * TALL + L.y * s * .9 + .004)));
    }
    float ao = mix(.5, 1.06, m.a), lineH = h + (m.a - .5) * .2 + (f.a - .5) * .08;
    float snow = smoothstep(uSnow - .1, uSnow + .1, lineH + .05) * smoothstep(mix(1.7, 2.7, h), mix(1.1, 1.7, h), steep);
    vec4 f3 = wave(X * 3.4 + y * 1.9, y * 7.3 - X); snow = max(snow, smoothstep(.55, .85, f3.a) * smoothstep(.35, .6, f.a) * smoothstep(uSnow - .1, uSnow + .1, lineH) * .6); // снег на полках скал
    vec3 rock = mix(vec3(.035, .043, .07), vec3(.21, .2, .215), clamp(f.a * .6 + f2.a * .5 + m.a * .3 - .2, 0., 1.)), meadow = mix(vec3(.25, .2, .12), vec3(.1, .17, .05), uSummer);
    vec3 alb = mix(mix(rock, meadow, smoothstep(1.6, .8, steep) * smoothstep(.55, .15, h)), vec3(.8, .85, .93), snow);
    float wood = smoothstep(.52, .62, wave(X * 1.5 + .6, hit * 1.7).a + (f2.a - .5) * .3) * smoothstep(.36, .12, h) * smoothstep(.12, .3, e);
    alb = mix(alb, mix(vec3(.018, .045, .04), vec3(.13, .18, .22), snow * f2.a), wood * .8);
    float day = smoothstep(-3.5, 3., sa), key = smoothstep(.1, 1., dot(n, L)) * sh, moon = smoothstep(.1, .9, dot(n, ML)) * ex.g * smoothstep(0., -5., sa);
    vec3 light = lut(sa, 0.) * (.62 + .3 * n.y) * ao + lut(max(sa, -3.), 1.) * key * day * .85 + vec3(.1, .145, .25) * moon + vec3(.008, .014, .028) * ao;
    vec3 k = alb * light; k /= 1. + max(k - .75, 0.) * .5; k = mix(k, dusk(t, .02), .05 + .2 * hit * hit);
    c = mix(c, k, land); open *= 1. - land;
    if (trees > 0.) { vec3 tr = mix(vec3(.01, .03, .028), vec3(.16, .21, .25), smoothstep(.3, 0., uSnow) * .35 * f2.a) * (light * .8 + .004); c = mix(c, mix(tr, dusk(t, .01), .08), trees); open *= 1. - trees; }
  }
  o = vec4(gamma(c) + dither(gl_FragCoord.xy), open);
}`;

// Каждый кадр: готовая картина, отражение в воде, блики, туман
const FINAL =
  COMMON +
  `
vec3 world(float x, float y){ return linear(texture(uWorld, vec2(x, clamp(y / (1. - SH), 0., .998))).rgb); }
void main(){
  vec2 p = gl_FragCoord.xy / uRes; float t = uT0 + p.x * uSpan, X = (t - 12.) * uUnit, y = p.y - SH, asp = uRes.x / uRes.y; vec3 c;
  float a = slow(altitude(t));
  if (y >= 0.) c = world(p.x, y);
  else {
    float d = -y / SH, q = .12 + d; // q — насколько близко вода к зрителю: волны крупнее
    float z = 40. * (1. - .12 / q), w1 = wave(X * .7 / q + uTime * .003, z + uTime * .03).a - .5, w2 = wave(X * 1.9 / q - uTime * .006, z * 2.3 - uTime * .02).a - .5, w = w1 + w2 * .6;
    c = world(p.x + w * .012 * q / asp, -y * 1.35 + w * .07 * q);
    vec3 deep = mix(vec3(.0035, .017, .028), vec3(.012, .11, .15), smoothstep(-6., 10., a));
    c = mix(c * vec3(.8, .88, .92), deep, .1 + .55 * d * d);
    c += dusk2(t) * smoothstep(.05, .35, w) * .06 * q;
    if (uMoon.z >= 0.) { float g = exp(-pow((t - uMoon.x) * uUnit / (.012 + .05 * d), 2.)) * smoothstep(.12, .42, w) * smoothstep(0., -6., a); c += vec3(.62, .62, .56) * g * uMoon.z * (1. - .5 * d); }
    float sa = altitude(uSun); if (sa > -1.) { float g = exp(-pow((t - uSun) * uUnit / (.014 + .05 * d), 2.)) * smoothstep(.1, .45, w); c += lut(max(sa, 1.), 1.) * g * .55 * smoothstep(-1., 3., sa); }
    c = mix(c, vec3(.0035, .0185, .0297), smoothstep(.35, 1., d) * .9); // к цвету страницы
    c += lut(a, 0.) * .25 * smoothstep(.02, 0., d);
  }
  float fog = curve(t, .75).b; // туман: вялость после подъёма
  if (fog > .004) { float n = wave(X * .8 + uTime * .006, .4 + y).r * .6 + wave(X * 1.9 - uTime * .004, .7 + y * 2.).r * .4; fog *= exp(-pow((y - .03) / .055, 2.)) * (.25 + .9 * n); c = mix(c, (lut(a, 0.) * .9 + lut(max(a, 1.), 1.) * .18 * smoothstep(-4., 4., a)) + .012, min(fog, .9)); }
  o = vec4(gamma(c) + dither(gl_FragCoord.xy), 1.);
}`.replace('void main', 'vec3 dusk2(float t){ return skyAt(slow(altitude(t)), .3); }\nvoid main');

const STAR_V = `#version 300 es
in vec2 p; in vec3 k; uniform float uTime, uDpr; out vec3 c; out vec2 at;
void main(){ gl_Position = vec4(p * 2. - 1., 0., 1.); at = p; float tw = .8 + .2 * sin(uTime * (1.3 + fract(k.y * 7.) * 2.) + k.y * 40. + p.x * 90.);
  gl_PointSize = max(2., k.x * uDpr * 2.4); float b = clamp(k.y, -.4, 2.); c = mix(mix(vec3(.72, .82, 1.), vec3(1.), smoothstep(-.3, .4, b)), vec3(1., .78, .55), smoothstep(.5, 1.7, b)) * k.z * tw; }`;
const STAR_F = `#version 300 es
precision highp float; in vec3 c; in vec2 at; uniform sampler2D uWorld; out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; vec4 w = texture(uWorld, vec2(at.x, (at.y - ${SHORE}) / ${1 - SHORE})); float dark = smoothstep(.34, .1, max(w.b, w.r)); o = vec4(c * (exp(-d * d * 5.) - .006) * w.a * dark, 0.); }`;

function program(gl, v, f) {
  const p = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'p');
  gl.bindAttribLocation(p, 1, 'k');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {},
    n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i);
    u[a.name] = gl.getUniformLocation(p, a.name);
  }
  return { p, u };
}

export class Scene {
  /** Бросает исключение, если WebGL 2 недоступен: тогда рисует запасной вариант (flat.js). */
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('нет WebGL 2');
    this.canvas = canvas;
    this.gl = gl;
    this.view = { t0: -4, span: 30 };
    this.look = { snow: 0.3, summer: 0, sun: 12, rise: 1, tall: 0.44, moon: null };
    this.list = null;
    this.sources = {};
    this.init();
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      this.onrestore?.();
    });
  }
  init() {
    const gl = this.gl,
      s = this.sources;
    this.world = program(gl, VERT, WORLD);
    this.final = program(gl, VERT, FINAL);
    this.pts = program(gl, STAR_V, STAR_F);
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.starVao = gl.createVertexArray();
    gl.bindVertexArray(this.starVao);
    this.starBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    this.sky = this.texture(gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8, SW, SH, 0, gl.RGB, gl.UNSIGNED_BYTE, skyTexture());
    this.terr = this.texture(gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array([0, 0, 0, 0.5]));
    this.curve = this.texture(gl.CLAMP_TO_EDGE);
    this.frame = this.texture(gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer();
    this.size = '';
    if (s.terrain) this.setTerrain(s.terrain);
    if (s.curve) this.setCurve(...s.curve);
    if (this.list) this.setStars(this.list);
  }
  texture(wrapS) {
    const gl = this.gl,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  setTerrain(data) {
    const gl = this.gl;
    this.sources.terrain = data;
    gl.bindTexture(gl.TEXTURE_2D, this.terr);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, TW, TH, 0, gl.RGBA, gl.FLOAT, data);
    this.ready = true;
    this.dirty = true;
  }
  /** data: две строки по n текселей RGBA. Первая: высота, запас, высота Солнца/90, сторона Солнца. Вторая: запас, свет Луны, туман, запас. */
  setCurve(t0, t1, n, data) {
    const gl = this.gl;
    this.sources.curve = [t0, t1, n, data];
    this.range = [t0, t1];
    gl.bindTexture(gl.TEXTURE_2D, this.curve);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, n, 2, 0, gl.RGBA, gl.FLOAT, data);
    this.dirty = true;
  }
  /** list: [x, y, размер, цвет B−V, яркость], x и y в долях картины. */
  setStars(list) {
    const gl = this.gl;
    this.list = list;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starBuf);
    gl.bufferData(gl.ARRAY_BUFFER, list, gl.DYNAMIC_DRAW);
  }
  resize(w, h, dpr) {
    this.dpr = dpr;
    const W = Math.round(w * dpr),
      H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
      this.dirty = true;
    }
  }
  /** Меняли view или look — вызови touch(), чтобы перерисовать неподвижную часть. */
  touch() {
    this.dirty = true;
  }
  pass({ p, u }, w, h, time) {
    const gl = this.gl,
      k = this.look,
      m = k.moon;
    gl.useProgram(p);
    gl.bindVertexArray(this.quad);
    gl.viewport(0, 0, w, h);
    [
      [this.curve, 'uCurve'],
      [this.terr, 'uTerr'],
      [this.sky, 'uSky'],
      [this.frame, 'uWorld'],
    ].forEach(([t, n], i) => {
      if (!(n in u)) return;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(u[n], i);
    });
    gl.uniform2f(u.uRes, w, h);
    for (const [n, v] of [
      ['uT0', this.view.t0],
      ['uSpan', this.view.span],
      ['uC0', this.range[0]],
      ['uC1', this.range[1]],
      ['uUnit', this.canvas.width / this.canvas.height / this.view.span],
      ['uTime', time],
      ['uSnow', k.snow],
      ['uSummer', k.summer],
      ['uRise', k.rise],
      ['uTall', k.tall],
      ['uSun', k.sun],
    ])
      if (n in u) gl.uniform1f(u[n], v);
    gl.uniform4f(u.uMoon, m ? m.t : 0, m ? m.y - SHORE : 0, m ? 0.25 + 0.75 * m.lit : -1, m ? m.angle : 0);
    if (u.uMoonDir) gl.uniform2f(u.uMoonDir, m ? m.dx : 1, m ? m.dy : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  render(time = 0) {
    if (!this.range || this.lost) return;
    const gl = this.gl,
      { width: w, height: h } = this.canvas,
      H = Math.round(h * (1 - SHORE));
    gl.disable(gl.BLEND);
    if (this.dirty) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.frame);
      if (this.size !== w + 'x' + H) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        this.size = w + 'x' + H;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.frame, 0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      const keep = this.frame;
      this.frame = null;
      this.pass(this.world, w, H, 0);
      this.frame = keep;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.dirty = false;
    }
    this.pass(this.final, w, h, time);
    if (this.list?.length) {
      const { p, u } = this.pts;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(p);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uDpr, this.dpr || 1);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.frame);
      gl.uniform1i(u.uWorld, 3);
      gl.bindVertexArray(this.starVao);
      gl.drawArrays(gl.POINTS, 0, this.list.length / 5);
    }
  }
}
