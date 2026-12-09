import { bent, FACES, fragment, LENSES, MODELS, painted, type Face, type Lens, type Model } from "@/clay";
import { FRAG, VERT, type ShaderId } from "./shaders";

/**
 * Browsers cap live WebGL contexts, so every shader on the page shares this one.
 * It draws off screen, then the result is copied to the card's own 2D canvas.
 */
type Uniforms = Record<string, number | readonly number[] | Float32Array>;
interface Program {
  prog: WebGLProgram;
  loc: Map<string, WebGLUniformLocation | null>;
}

let canvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;
let failed = false;
type Id = ShaderId | Model | Face | Lens;
const programs = new Map<Id, Program>();
const sourceOf = (id: Id) =>
  id in MODELS ? fragment(id as Model) : id in FACES ? painted(id as Face) : id in LENSES ? bent(id as Lens) : FRAG[id as ShaderId];
/** Pictures already on the graphics card, and which version of each. */
let pictures = new WeakMap<HTMLCanvasElement, { texture: WebGLTexture; version: string }>();

function context() {
  if (gl || failed) return gl;
  canvas = document.createElement("canvas");
  gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  failed = !gl;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    programs.clear();
    pictures = new WeakMap();
    gl = null;
  });
  return gl;
}

function program(g: WebGL2RenderingContext, id: Id) {
  const found = programs.get(id);
  if (found) return found;
  const prog = g.createProgram()!;
  for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, sourceOf(id)]] as const) {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(`${id} shader:`, g.getShaderInfoLog(s));
    g.attachShader(prog, s);
  }
  g.linkProgram(prog);
  const p = { prog, loc: new Map() };
  programs.set(id, p);
  return p;
}

/** Returns false when WebGL2 is unavailable, so the view can show its fallback. */
export function drawShader(id: Id, target: HTMLCanvasElement, time: number, uniforms: Uniforms, image?: HTMLCanvasElement) {
  const g = context();
  const out = target.getContext("2d");
  if (!g || !canvas || !out) return false;
  const w = target.width, h = target.height;
  if (!w || !h) return true;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  const p = program(g, id);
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
    const version = `${image.width} ${image.height} ${image.dataset.version}`;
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
  return true;
}
