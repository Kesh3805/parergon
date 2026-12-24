/**
 * Ribbons of satin between two places on the page. A strip is bent, turned over and lit in a small shader, on one
 * canvas. It draws only while something moves: at rest it costs nothing. Without WebGL the same strips are drawn flat.
 */

export type Tone = "data" | "typed" | "sheet";

/** One end is `a`, the other `b`: how far along, where across, and how wide there. In pixels of the canvas's box. */
export interface Strip {
  /** A strip that keeps its key moves to its new place. */
  readonly key: string;
  readonly a: readonly [along: number, across: number, wide: number];
  readonly b: readonly [along: number, across: number, wide: number];
  /** Red is the app's data, grey is what a model typed. A sheet is a whole wall of cloth, deep enough to read white on. */
  readonly tone: Tone;
  /** Half turns on the way. 1 shows its other side at the end; less only leans. */
  readonly turn?: number;
  /** How far it narrows in the middle, 0 to 1. A strip whose width is a measurement does not. */
  readonly pinch?: number;
  /** Sideways swing, in pixels, for a strip with both ends level. */
  readonly drift?: number;
  /** How much of it there is, 0 to 1. Less than 1 stops short. */
  readonly reach?: number;
  /** Comes loose at the end, for one that ends in the air. */
  readonly loose?: boolean;
}

/** Everything about a strip that moves, each on its own spring. */
const enum V { A0, C0, W0, A1, C1, W1, Turn, Pinch, Drift, Reach, Shade, Push, COUNT }
interface Live {
  key: string;
  tone: Tone;
  loose: boolean;
  at: Float64Array;
  speed: Float64Array;
  to: Float64Array;
  /** Set when it is to be taken away once it has rolled up. */
  gone: boolean;
  /** Milliseconds before it starts to unroll. */
  wait: number;
  /** How much it is moving in the air. Dies down by itself. */
  stir: number;
  /** Where a pulse of light is along it; over 1 is none. */
  pulse: number;
  seed: number;
}

const SEGMENTS = 96;
const ACROSS = 10;
/** Critically damped, stiffness 225: quick, and never past its place. */
const FAST = 15;
const UNROLL = 6.2;

const VERTEX = `#version 300 es
precision highp float;
in vec2 p;
uniform vec2 size;
uniform vec3 a, b;
uniform vec4 form;   // turn, pinch, drift, reach
uniform vec4 air;    // stir, time, push, push at
uniform float seed, down, thrown;
out vec3 at, normal, along;
out vec2 cell;
out float wide;
const float PI = 3.14159265;
float swing(float t) { return t * t * t * (t * (t * 6. - 15.) + 10.); }
vec3 place(float t, float s) {
  float q = swing(clamp(t, 0., 1.));
  float env = sin(PI * clamp(t, 0., 1.));

  float half_ = mix(a.z, b.z, q) * (1. - form.y * env * env) * .5;
  float mid = mix(a.y, b.y, q) + form.z * sin(2. * PI * t) * env;
  mid += air.x * env * (9. * sin(7. * t - air.y * 5.2 + seed) + 4. * sin(13. * t - air.y * 7.9 + seed * 2.));
  mid += air.z * exp(-pow((t - air.w) / .2, 2.)) * env;
  // The cloth rises and falls on its way, which is what the light runs along.
  float z = env * (1. + min(max(a.z, b.z), b.x - a.x) / 260.) * (17. * sin(8.2 * t + seed) + 7. * sin(17. * t + seed * 1.7) + air.x * 16. * sin(9. * t - air.y * 6. + seed));
  // It turns over about the middle, and its end is still curled while it unrolls.
  float where_ = .5 + .07 * sin(seed * 3.);
  // One edge turns before the other, so it folds there and is never a point.
  float turn = form.x * PI * smoothstep(where_ - .27, where_ + .27, t + s * .075);
  turn += (1. - form.w) * 2.2 * smoothstep(form.w - .3, form.w, t);
  if (thrown > 0.) half_ += thrown;
  float across = mid + s * half_ * (cos(turn) + .16 * sin(turn));
  z += s * half_ * sin(turn) - .34 * half_ * s * s * cos(turn);
  return vec3(mix(a.x, b.x, t) + (thrown > 0. ? 0. : .05 * half_ * s * sin(2. * PI * t)), across, z);
}
void main() {
  float e = .004;
  vec3 o = place(p.x, p.y);
  along = place(p.x + e, p.y) - place(p.x - e, p.y);
  vec3 over = place(p.x, p.y + .05) - place(p.x, p.y - .05);
  normal = cross(along, over);
  at = o;
  cell = p;
  wide = mix(a.z, b.z, swing(p.x)) * .5;
  vec2 xy = down > .5 ? o.yx : o.xy;
  if (thrown > 0.) xy += vec2(3., 15.);
  gl_Position = vec4(xy.x / size.x * 2. - 1., 1. - xy.y / size.y * 2., -o.z / 600., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 at, normal, along;
in vec2 cell;
in float wide;
uniform vec4 form;
uniform vec3 deep, body, lit, sheen, under;
uniform vec2 lamp;
uniform float thrown, shade, pulse, loose, dark, span;
out vec4 color;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  // The end is rounded, like cloth that is still rolled.
  float end = form.w + .002 - cell.y * cell.y * min(.5 * wide / span, .04) * step(form.w, .999);
  if (cell.x > end) discard;
  float fade = loose > .5 ? 1. - smoothstep(form.w - .34, form.w, cell.x) : 1.;
  if (thrown > 0.) {
    float soft = 1. - smoothstep(.1, 1., abs(cell.y));
    color = vec4(under * .25, 1.) * soft * soft * thrown * .009 * (dark > .5 ? 2.4 : 1.) * shade * fade * smoothstep(0., .12, cell.x) * smoothstep(1., .88, cell.x);
    return;
  }
  vec3 n = normalize(normal), t = normalize(along);
  bool front = n.z > 0.;
  if (!front) n = -n;
  // Threads run along the strip. Each lies a little differently, which is what makes satin shimmer.
  float thread = cell.y * max(wide, 5.) * 1.15;
  float lie = mix(hash(floor(thread)), hash(floor(thread) + 1.), smoothstep(0., 1., fract(thread))) - .5;
  vec3 l = normalize(vec3(lamp - at.xy, 380.));
  vec3 h = normalize(l + vec3(0., 0., 1.));
  float th = dot(t, h) + lie * .045;
  float across = 1. - th * th;
  float broad = pow(max(across, 0.), 16.), tight = pow(max(across, 0.), 130.);
  float face = clamp(dot(n, l), 0., 1.);
  vec3 c = mix(deep, body, smoothstep(.25, .98, face));
  c = mix(c, lit, broad * face * (front ? .62 : .26));
  c += sheen * tight * face * face * (front ? .34 : .1);
  if (!front) c = mix(c, deep, .2);
  // A woven edge catches the light on its own.
  float edge = (1. - abs(cell.y)) * wide;
  c += sheen * .16 * (1. - smoothstep(.5, 1.6, edge)) * step(6., wide);
  c += lit * .9 * exp(-pow((cell.x - pulse) / .07, 2.));
  color = vec4(c, 1.) * shade * fade;
}`;

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb;
/** Deepest fold, cloth, where it faces the light, the shine on it, and the shadow under it. */
const TONES = {
  light: { data: ["#4a0714", "#8c1730", "#cf4a63", "#ffd9df", "#3c0812"], typed: ["#69767c", "#98a4a9", "#dde3e5", "#ffffff", "#20282b"], sheet: ["#4c0815", "#74132a", "#8f2239", "#a83a50", "#3c0812"] },
  dark: { data: ["#4d0c1c", "#a32640", "#e0607a", "#ffdbe1", "#000000"], typed: ["#333d41", "#5e6b70", "#a3b0b5", "#f2f6f7", "#000000"], sheet: ["#2a050c", "#4c0c1a", "#641627", "#7a2a3b", "#000000"] },
} as const;

export class Cloth {
  private strips: Live[] = [];
  private gl: WebGL2RenderingContext | null = null;
  private flat: CanvasRenderingContext2D | null = null;
  private program!: WebGLProgram;
  private where = new Map<string, WebGLUniformLocation | null>();
  private frame = 0;
  private last = 0;
  private time = 0;
  private lamp = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, set: false };
  private box = { width: 0, height: 0, ratio: 1 };
  private seen = true;
  private watch?: IntersectionObserver;
  private pointer: { x: number; y: number; at: number } | undefined;
  down = false;
  dark = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly still: () => boolean) {
    this.start();
    canvas.addEventListener("webglcontextlost", this.lost);
    canvas.addEventListener("webglcontextrestored", this.back);
    if (typeof IntersectionObserver === "function") {
      this.watch = new IntersectionObserver(([entry]) => {
        this.seen = entry!.isIntersecting;
        if (this.seen) this.wake();
      }, { rootMargin: "80px" });
      this.watch.observe(canvas);
    }
  }

  private lost = (e: Event) => (e.preventDefault(), cancelAnimationFrame(this.frame), (this.frame = 0));
  private back = () => (this.start(), this.wake());

  end() {
    cancelAnimationFrame(this.frame);
    this.watch?.disconnect();
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.canvas.removeEventListener("webglcontextrestored", this.back);
  }

  private start() {
    const gl = this.canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) {
      this.flat = this.canvas.getContext("2d");
      return;
    }
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? "The ribbons could not be made");
    this.gl = gl;
    this.program = program;
    this.where.clear();
    const points = new Float32Array((SEGMENTS + 1) * (ACROSS + 1) * 2);
    const order = new Uint16Array(SEGMENTS * ACROSS * 6);
    for (let i = 0, n = 0; i <= SEGMENTS; i++) for (let j = 0; j <= ACROSS; j++) points.set([i / SEGMENTS, (j / ACROSS) * 2 - 1], 2 * n++);
    for (let i = 0, n = 0; i < SEGMENTS; i++)
      for (let j = 0; j < ACROSS; j++, n += 6) {
        const q = i * (ACROSS + 1) + j;
        order.set([q, q + 1, q + ACROSS + 1, q + 1, q + ACROSS + 2, q + ACROSS + 1], n);
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
  }

  /** The canvas's own box. Reads nothing itself, so whoever measures the page does it once for all. */
  size(width: number, height: number) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (width === this.box.width && height === this.box.height && ratio === this.box.ratio) return;
    this.box = { width, height, ratio };
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    if (!this.lamp.set) Object.assign(this.lamp, { x: width * 0.46, y: height * 0.2, tx: width * 0.46, ty: height * 0.2 });
    this.wake();
  }

  /** Where the strips belong now. "unroll" is the first time, "move" goes there from wherever they are, "jump" is a resize. */
  set(strips: readonly Strip[], how: "unroll" | "move" | "jump", stagger = 36) {
    if (this.still()) how = "jump";
    const had = new Map(this.strips.map((s) => [s.key, s]));
    const next = strips.map((strip, i): Live => {
      const to = Float64Array.of(...strip.a, ...strip.b, strip.turn ?? 1, strip.pinch ?? 0.3, strip.drift ?? 0, strip.reach ?? 1, 1, 0);
      const old = had.get(strip.key);
      had.delete(strip.key);
      if (old) {
        to[V.Shade] = old.to[V.Shade]!;
        if (how === "move" && !old.gone) old.stir = Math.min(1, old.stir + 0.75);
        old.to = to;
        old.gone = false;
        old.tone = strip.tone;
        old.loose = strip.loose ?? false;
        if (how === "jump" && old.wait <= 0 && old.at[V.Reach]! > 0.98 * to[V.Reach]!) this.land(old);
        // Still unrolling: its ends follow the page at once and the rest goes on.
        else if (how === "jump") for (let k = V.A0; k <= V.Drift; k++) [old.at[k], old.speed[k]] = [to[k]!, 0];
        return old;
      }
      const at = to.slice();
      if (how !== "jump") at[V.Reach] = 0;
      return { key: strip.key, tone: strip.tone, loose: strip.loose ?? false, at, speed: new Float64Array(V.COUNT), to, gone: false, wait: how === "unroll" ? i * stagger : how === "move" ? 90 + i * 24 : 0, stir: how === "jump" ? 0 : 0.8, pulse: 9, seed: i * 1.9 + 0.6 };
    });
    // One with no place any more rolls back up.
    for (const old of had.values()) {
      if (how === "jump") continue;
      old.gone = true;
      old.to[V.Reach] = 0;
      next.push(old);
    }
    this.strips = next;
    this.wake();
  }

  private land(s: Live) {
    s.at.set(s.to);
    s.speed.fill(0);
    s.stir = 0;
  }

  /** One strip stands out and the others step back; with no key, all are equal. */
  only(key: string | undefined) {
    for (const s of this.strips) s.to[V.Shade] = key === undefined || s.key === key ? 1 : 0.16;
    this.wake();
  }

  /** A pulse of light from the start of a strip to its end: its value has changed. */
  send(key: string) {
    const s = this.strips.find((one) => one.key === key);
    if (!s || this.still()) return;
    if (s.pulse > 0.55) s.pulse = -0.1;
    s.stir = Math.min(0.5, s.stir + 0.12);
    this.wake();
  }

  /** The light follows the pointer, and strips it passes are brushed aside. */
  touch(x: number, y: number, now: number) {
    if (this.still()) return;
    const was = this.pointer;
    this.pointer = { x, y, at: now };
    Object.assign(this.lamp, { tx: x, ty: y - 60, set: true });
    if (was && now - was.at < 120) {
      const [along, across, went] = this.down ? [y, x, x - was.x] : [x, y, y - was.y];
      for (const s of this.strips) {
        const t = (along - s.at[V.A0]!) / (s.at[V.A1]! - s.at[V.A0]!);
        if (t < 0 || t > 1) continue;
        const q = t * t * t * (t * (t * 6 - 15) + 10);
        const off = (across - (s.at[V.C0]! + (s.at[V.C1]! - s.at[V.C0]!) * q)) / 46;
        const near = Math.exp(-off * off);
        if (near < 0.05) continue;
        s.speed[V.Push] = Math.max(-520, Math.min(520, s.speed[V.Push]! + went * near * 22));
        s.stir = Math.min(0.45, s.stir + Math.abs(went) * near * 0.006);
      }
    }
    this.wake();
  }

  leave() {
    this.pointer = undefined;
    Object.assign(this.lamp, { tx: this.box.width * 0.46, ty: this.box.height * 0.2 });
    this.wake();
  }

  wake() {
    if (this.frame || !this.seen || !this.box.width) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.step);
  }

  private step = (now: number) => {
    const ms = this.last ? Math.min(48, now - this.last) : 16;
    this.last = now;
    const dt = ms / 1000;
    this.time += dt;
    let moving = false;
    for (const s of this.strips) {
      const waiting = s.wait > 0;
      if (waiting) s.wait -= ms;
      for (let k = 0; k < V.COUNT; k++) {
        if (waiting && k === V.Reach) continue;
        const rate = k === V.Reach ? (s.gone ? 13 : UNROLL) : k === V.Push ? 0 : FAST;
        if (rate) {
          // The exact path of a critically damped spring, so a slow frame lands where a fast one would.
          const d = s.at[k]! - s.to[k]!;
          const c = s.speed[k]! + rate * d;
          const fall = Math.exp(-rate * dt);
          s.at[k] = s.to[k]! + (d + c * dt) * fall;
          s.speed[k] = (s.speed[k]! - rate * c * dt) * fall;
        } else {
          // A brushed strip swings back past its place, twice at most.
          s.speed[k] = (s.speed[k]! - 210 * s.at[k]! * dt) * Math.exp(-9 * dt);
          s.at[k] = s.at[k]! + s.speed[k]! * dt;
        }
        const small = k === V.Reach || k === V.Shade || k === V.Turn || k === V.Pinch ? 0.0008 : 0.05;
        if (Math.abs(s.at[k]! - s.to[k]!) > small || Math.abs(s.speed[k]!) > small * 8) moving = true;
        else [s.at[k], s.speed[k]] = [s.to[k]!, 0];
      }
      s.stir *= Math.exp(-2.7 * dt);
      if (s.stir < 0.004) s.stir = 0;
      if (s.pulse < 1.4) s.pulse += dt * 2.9;
      if (waiting || s.stir > 0 || s.pulse < 1.4) moving = true;
    }
    this.strips = this.strips.filter((s) => !s.gone || s.at[V.Reach]! > 0.004);
    const l = this.lamp;
    for (const [p, v, t] of [["x", "vx", "tx"], ["y", "vy", "ty"]] as const) {
      const d = l[p] - l[t];
      const c = l[v] + 7 * d;
      const fall = Math.exp(-7 * dt);
      l[p] = l[t] + (d + c * dt) * fall;
      l[v] = (l[v] - 7 * c * dt) * fall;
      if (Math.abs(l[p] - l[t]) > 0.6) moving = true;
    }
    this.draw();
    this.frame = moving && this.seen ? requestAnimationFrame(this.step) : 0;
  };

  private u(name: string) {
    if (!this.where.has(name)) this.where.set(name, this.gl!.getUniformLocation(this.program, name));
    return this.where.get(name)!;
  }

  private draw() {
    const gl = this.gl;
    if (!gl) return this.plain();
    const { width, height } = this.box;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(this.u("size"), width, height);
    gl.uniform1f(this.u("down"), this.down ? 1 : 0);
    gl.uniform1f(this.u("dark"), this.dark ? 1 : 0);
    gl.uniform2f(this.u("lamp"), ...((this.down ? [this.lamp.y, this.lamp.x] : [this.lamp.x, this.lamp.y]) as [number, number]));
    const along = this.pointer ? (this.down ? this.pointer.y : this.pointer.x) : undefined;
    for (const s of this.strips) {
      const v = s.at;
      if (v[V.Reach]! <= 0) continue;
      const tone = TONES[this.dark ? "dark" : "light"][s.tone].map(rgb);
      ["deep", "body", "lit", "sheen", "under"].forEach((name, i) => gl.uniform3f(this.u(name), ...(tone[i] as [number, number, number])));
      gl.uniform3f(this.u("a"), v[V.A0]!, v[V.C0]!, v[V.W0]!);
      gl.uniform3f(this.u("b"), v[V.A1]!, v[V.C1]!, v[V.W1]!);
      gl.uniform4f(this.u("form"), v[V.Turn]!, v[V.Pinch]!, v[V.Drift]!, v[V.Reach]!);
      gl.uniform4f(this.u("air"), s.stir, this.time, v[V.Push]!, along === undefined ? 0.5 : (along - v[V.A0]!) / (v[V.A1]! - v[V.A0]!));
      gl.uniform1f(this.u("seed"), s.seed);
      gl.uniform1f(this.u("shade"), v[V.Shade]!);
      gl.uniform1f(this.u("pulse"), s.pulse);
      gl.uniform1f(this.u("loose"), s.loose ? 1 : 0);
      gl.uniform1f(this.u("span"), Math.max(1, v[V.A1]! - v[V.A0]!));
      // Its shadow falls on the ones before it, then the cloth is drawn. Only its own folds hide one another.
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(this.u("thrown"), 13);
      gl.drawElements(gl.TRIANGLES, SEGMENTS * ACROSS * 6, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(this.u("thrown"), 0);
      gl.drawElements(gl.TRIANGLES, SEGMENTS * ACROSS * 6, gl.UNSIGNED_SHORT, 0);
    }
  }

  private plain() {
    const g = this.flat;
    if (!g) return;
    g.setTransform(this.box.ratio, 0, 0, this.box.ratio, 0, 0);
    g.clearRect(0, 0, this.box.width, this.box.height);
    for (const { at: v, tone } of this.strips) {
      const colors = TONES[this.dark ? "dark" : "light"][tone];
      const edges: [number, number][][] = [[], []];
      for (let i = 0; i <= 40; i++) {
        const t = (i / 40) * v[V.Reach]!;
        const q = t * t * t * (t * (t * 6 - 15) + 10);
        const env = Math.sin(Math.PI * t);
        const mid = v[V.C0]! + (v[V.C1]! - v[V.C0]!) * q + v[V.Drift]! * Math.sin(2 * Math.PI * t) * env;
        const half = ((v[V.W0]! + (v[V.W1]! - v[V.W0]!) * q) * (1 - v[V.Pinch]! * env * env)) / 2;
        const along = v[V.A0]! + (v[V.A1]! - v[V.A0]!) * t;
        for (const side of [0, 1]) edges[side]!.push(this.down ? [mid + (side ? half : -half), along] : [along, mid + (side ? half : -half)]);
      }
      g.beginPath();
      for (const [x, y] of [...edges[0]!, ...edges[1]!.reverse()]) g.lineTo(x, y);
      const [from, to] = [v[V.A0]!, v[V.A1]!];
      const fill = this.down ? g.createLinearGradient(0, from, 0, to) : g.createLinearGradient(from, 0, to, 0);
      ([[0, 1], [0.42, 2], [0.66, 0], [1, 1]] as const).forEach(([stop, i]) => fill.addColorStop(stop, colors[i]));
      g.globalAlpha = v[V.Shade]!;
      g.fillStyle = fill;
      g.fill();
    }
  }
}
