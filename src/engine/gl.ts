import { bent, FACES, fragment, LENSES, MODELS, painted, type Face, type Lens, type Model } from "@/clay";
import { FRAG, VERT, type ShaderId } from "./shaders";

/**
 * Browsers cap live WebGL contexts, so every shader on the page shares this one.
 * It draws off screen, then the result is copied to the card's own 2D canvas.
 *
 * Compiling a shader can take seconds on Windows, where Chrome hands it to DirectX, and the page can't move while
 * it waits. So shaders compile in the background, and a card shows nothing until its shader is ready, then fades in.
 * A card is drawn again only when something it's drawn from has changed.
 */
type Uniforms = Record<string, number | readonly number[] | Float32Array>;
interface Program {
  prog: WebGLProgram;
  frag: WebGLShader;
  state: "compiling" | "ready" | "broken";
  loc: Map<string, WebGLUniformLocation | null>;
}

let canvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;
let failed = false;
/** Lets the graphics card compile while the page keeps going. Most browsers have it. */
let background: KHR_parallel_shader_compile | null = null;
let vertex: WebGLShader | null = null;
/** Without it, compiling blocks, so it's one shader a frame at most. */
let lastBlocked = 0;
type Id = ShaderId | Model | Face | Lens;
const programs = new Map<Id, Program>();
const sourceOf = (id: Id) =>
  id in MODELS ? fragment(id as Model) : id in FACES ? painted(id as Face) : id in LENSES ? bent(id as Lens) : FRAG[id as ShaderId];
/** Pictures already on the graphics card, and which version of each. */
let pictures = new WeakMap<HTMLCanvasElement, { texture: WebGLTexture; version: string }>();
/** What each card was last drawn from. */
const drawn = new WeakMap<HTMLCanvasElement, { id: Id; picture: string; values: number[] }>();
/** Cards that asked to be drawn before their shader was ready. */
const waiting = new WeakSet<HTMLCanvasElement>();

/**
 * How many pixels to the point a shader draws at. Retina screens get 1.5, not 2: the clay and the surfaces are soft
 * anyway, and it's close to half the work. Anything with words on it asks for 2.
 */
export const sharpness = (most = 1.5) => Math.min(window.devicePixelRatio || 1, most);

function context() {
  if (gl || failed) return gl;
  canvas = document.createElement("canvas");
  gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  failed = !gl;
  background = gl?.getExtension("KHR_parallel_shader_compile") ?? null;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    programs.clear();
    pictures = new WeakMap();
    vertex = null;
    gl = null;
  });
  return gl;
}

function compile(g: WebGL2RenderingContext, type: GLenum, source: string) {
  const s = g.createShader(type)!;
  g.shaderSource(s, source);
  g.compileShader(s);
  return s;
}

/** Starts compiling. Asking whether it worked before it's done would stop the page until it is, so nothing asks yet. */
function start(g: WebGL2RenderingContext, id: Id): Program {
  vertex ??= compile(g, g.VERTEX_SHADER, VERT);
  const frag = compile(g, g.FRAGMENT_SHADER, sourceOf(id));
  const prog = g.createProgram()!;
  g.attachShader(prog, vertex);
  g.attachShader(prog, frag);
  g.linkProgram(prog);
  return { prog, frag, state: "compiling", loc: new Map() };
}

/** The program, once it can draw. */
function program(g: WebGL2RenderingContext, id: Id) {
  let p = programs.get(id);
  if (!p) {
    if (!background && performance.now() - lastBlocked < 16) return null;
    programs.set(id, (p = start(g, id)));
  }
  if (p.state === "compiling" && (!background || g.getProgramParameter(p.prog, background.COMPLETION_STATUS_KHR))) {
    const linked = g.getProgramParameter(p.prog, g.LINK_STATUS);
    p.state = linked ? "ready" : "broken";
    if (!linked) console.error(`${id} shader:`, g.getShaderInfoLog(p.frag) || g.getProgramInfoLog(p.prog));
    if (!background) lastBlocked = performance.now();
  }
  return p.state === "compiling" ? null : p;
}

/** Close enough that nobody could see the difference. */
const NEAR = 1e-4;
const now: number[] = [];

/** True when the card already shows exactly this. Otherwise it's remembered as what the card is about to show. */
function unchanged(target: HTMLCanvasElement, id: Id, time: number, uniforms: Uniforms, picture: string) {
  now.length = 0;
  now.push(target.width, target.height, time);
  for (const v of Object.values(uniforms)) {
    if (typeof v === "number") now.push(v);
    else for (let i = 0; i < v.length; i++) now.push(v[i]);
  }
  const last = drawn.get(target);
  if (last && last.id === id && last.picture === picture && last.values.length === now.length && last.values.every((x, i) => Math.abs(x - now[i]) < NEAR)) return true;
  drawn.set(target, { id, picture, values: now.slice() });
  return false;
}

/**
 * Resolves once a shader can draw: true when it's ready, false when it never will be.
 * A one-off picture (a still, a filmstrip) waits on this, because drawing before then leaves it empty for good.
 */
export function shaderReady(id: Id): Promise<boolean> {
  return new Promise((done) => {
    const check = () => {
      const g = context();
      if (!g) return done(false);
      const p = program(g, id);
      if (p) return done(p.state === "ready");
      requestAnimationFrame(check);
    };
    check();
  });
}

/**
 * What a card shows when its shader can't run: a soft gradient in the card's own colors, or a quiet grey without
 * them. Better than a black box, and it says so on the canvas for anyone inspecting it.
 */
/** Sky and ground for each film scene, so a filmstrip still reads as five different shots. */
const SCENES: Record<number, [string, string]> = {
  0: ["#f2a067", "#2f5d7c"], // Coast
  1: ["#a9c98a", "#3f6b3a"], // Hills
  2: ["#7a8594", "#2b313a"], // Rain
  3: ["#d9a46a", "#4a3b33"], // Road
  4: ["#26306a", "#07081a"], // Stars
};
function fallback(target: HTMLCanvasElement, out: CanvasRenderingContext2D, uniforms: Uniforms) {
  const w = target.width, h = target.height;
  if (!w || !h) return;
  const rgb = (v: Uniforms[string] | undefined, or: string) =>
    Array.isArray(v) && v.length === 3 ? `rgb(${v.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255)).join(" ")})` : or;
  const scene = typeof uniforms.u_scene === "number" ? SCENES[Math.round(uniforms.u_scene)] : undefined;
  const fill = scene ? out.createLinearGradient(0, 0, 0, h) : out.createLinearGradient(0, 0, w, h);
  fill.addColorStop(0, scene?.[0] ?? rgb(uniforms.u_colorA, "#3a3a40"));
  fill.addColorStop(1, scene?.[1] ?? rgb(uniforms.u_colorB, "#1a1a1d"));
  out.fillStyle = fill;
  out.fillRect(0, 0, w, h);
  target.dataset.shader = "fallback";
}

/** Returns false when WebGL2 is unavailable or the shader is broken, and paints the fallback in its place. */
export function drawShader(id: Id, target: HTMLCanvasElement, time: number, uniforms: Uniforms, image?: HTMLCanvasElement) {
  const g = context();
  const out = target.getContext("2d");
  if (!out) return false;
  if (!g || !canvas) {
    fallback(target, out, uniforms);
    return false;
  }
  const w = target.width, h = target.height;
  if (!w || !h) return true;
  const p = program(g, id);
  if (!p) {
    waiting.add(target);
    return true;
  }
  if (p.state === "broken") {
    fallback(target, out, uniforms);
    return false;
  }
  const version = image ? `${image.width} ${image.height} ${image.dataset.version}` : "";
  if (unchanged(target, id, time, uniforms, version)) return true;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  const loc = (n: string) => {
    if (!p.loc.has(n)) p.loc.set(n, g.getUniformLocation(p.prog, n));
    return p.loc.get(n)!;
  };
  g.viewport(0, 0, w, h);
  g.clearColor(0, 0, 0, 0);
  g.clear(g.COLOR_BUFFER_BIT);
  g.useProgram(p.prog);
  g.uniform2f(loc("u_res"), w, h);
  g.uniform1f(loc("u_t"), time);
  for (const [k, v] of Object.entries(uniforms)) {
    if (typeof v === "number") g.uniform1f(loc(k), v);
    else if (v instanceof Float32Array) g.uniform1fv(loc(k), v);
    else if (v.length === 2) g.uniform2f(loc(k), v[0], v[1]);
    else g.uniform3f(loc(k), v[0], v[1], v[2]);
  }
  if (image) {
    const had = pictures.get(image);
    const texture = had?.texture ?? g.createTexture()!;
    g.bindTexture(g.TEXTURE_2D, texture);
    if (had?.version !== version) {
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, image);
      for (const side of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, side, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      pictures.set(image, { texture, version });
    }
  }
  g.drawArrays(g.TRIANGLES, 0, 3);
  out.clearRect(0, 0, w, h);
  out.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  // It was left empty while the shader compiled. Ease it in rather than have it pop.
  if (waiting.has(target)) {
    waiting.delete(target);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) target.animate({ opacity: [0, 1] }, { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }
  return true;
}
