import { NOISE, WAVES } from "@/engine/shaders";
import { dedent } from "./code";
import { damping, num, response } from "./helpers";
import type { Spec } from "./types";

/** The smallest component that runs a fragment shader. Printed under each shader's code. */
const RUNNER = dedent(`
  import { useEffect, useRef, useState, type ReactNode } from "react";

  const vert = \`#version 300 es
  out vec2 uv;
  void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }\`;

  function compile(gl: WebGL2RenderingContext, type: number, src: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "compile failed");
    return shader;
  }

  // No WebGL2, a shader that won't compile, or a GPU that drops the context all show the fallback, not a black box.
  export function Shader({ frag, width, height, fallback }: { frag: string; width: number; height: number; fallback?: ReactNode }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      const canvas = ref.current!;
      const gl = canvas.getContext("webgl2");
      if (!gl) return setFailed(true);
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let raf = 0, time: WebGLUniformLocation | null = null;

      const setup = () => {
        try {
          const program = gl.createProgram()!;
          gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vert));
          gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, frag));
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link failed");
          const scale = Math.min(devicePixelRatio, 2);
          canvas.width = width * scale;
          canvas.height = height * scale;
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.useProgram(program);
          gl.uniform2f(gl.getUniformLocation(program, "u_res"), canvas.width, canvas.height);
          time = gl.getUniformLocation(program, "u_t");
          setFailed(false);
          raf = requestAnimationFrame(draw);
        } catch (error) {
          console.error(error);
          setFailed(true);
        }
      };
      // Reduced Motion gets one frame, not a loop.
      const draw = (now: number) => {
        gl.uniform1f(time, still ? 0 : now / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!still) raf = requestAnimationFrame(draw);
      };
      const lost = (e: Event) => {
        e.preventDefault(); // Asks for the context back.
        cancelAnimationFrame(raf);
        setFailed(true);
      };
      canvas.addEventListener("webglcontextlost", lost);
      canvas.addEventListener("webglcontextrestored", setup);
      setup();
      return () => {
        cancelAnimationFrame(raf);
        canvas.removeEventListener("webglcontextlost", lost);
        canvas.removeEventListener("webglcontextrestored", setup);
      };
    }, [frag, width, height]);

    return (
      <div style={{ position: "relative", width, height }}>
        <canvas ref={ref} style={{ width, height, visibility: failed ? "hidden" : "visible" }} />
        {failed && <div style={{ position: "absolute", inset: 0 }}>{fallback}</div>}
      </div>
    );
  }
`);

const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 o;
uniform vec2 u_res;
uniform float u_t;`;

const f = (x: string) => x; // readability below: a live value used as a GLSL float

export const waves: Spec = {
  id: "waves",
  name: "Distortion waves",
  shelf: "Shaders",
  tagline: "Color that folds over itself like cloth",
  params: [
    num("speed", "Speed", [0, 3, 0.05], { tuned: 0.35, villain: 2.4, unit: "×", role: "speed", note: "Slow enough to sit behind a title without stealing it." }),
    num("frequency", "Frequency", [0.5, 6, 0.1], { tuned: 1.3, villain: 4.6, role: "amount", note: "Wide folds read as fabric. Tight ones read as noise." }),
    num("amplitude", "Amplitude", [0, 1.2, 0.02], { tuned: 0.56, villain: 1.1, role: "amount", note: "How far each fold pulls the next." }),
    num("grain", "Grain", [0, 0.5, 0.01], { tuned: 0.07, villain: 0.4, role: "amount", note: "Breaks up banding in the dark areas. You feel it more than see it." }),
    { key: "colorA", label: "Deep", type: "color", tuned: "#2a4dff", villain: "#00ff00", note: "The color in the folds." },
    { key: "colorB", label: "Light", type: "color", tuned: "#ffc2a3", villain: "#ff00ff", note: "The color on the crests. Warm against cool makes the depth." },
  ],
  curve: undefined,
  line: {
    react: (c) => `waves(uv, u_t * ${c.n("speed")})`,
    "react-native": (c) => `waves(uv, t * ${c.n("speed")})`,
    swiftui: (c) => `.colorEffect(ShaderLibrary.waves(…, .float(t * ${c.n("speed")})))`,
  },
  code: {
    react: (c) => `const frag = \`${HEAD}

const float u_frequency = float(${c.n("frequency")}), u_amplitude = float(${c.n("amplitude")});
const vec2 u_pointer = vec2(0.0);
const vec3 u_colorA = vec3(${c.rgb("colorA")}); // ${c.v.colorA}
const vec3 u_colorB = vec3(${c.rgb("colorB")}); // ${c.v.colorB}

${NOISE}

${WAVES}

void main() {
  vec3 c = waves(uv, u_t * float(${f(c.n("speed"))}));
  c += (hash(uv * u_res + fract(u_t)) - 0.5) * float(${c.n("grain")});
  o = vec4(c, 1.0);
}\`;

// <Shader frag={frag} width={720} height={480} />

${RUNNER}`,
    "react-native": (c) => dedent(`
      import { Canvas, Fill, Shader, Skia, useClock } from "@shopify/react-native-skia";
      import { useDerivedValue } from "react-native-reanimated";

      const source = Skia.RuntimeEffect.Make(\`
      uniform float2 res;
      uniform float t;

      const float3 A = float3(${c.rgb("colorA")});
      const float3 B = float3(${c.rgb("colorB")});

      half4 main(float2 xy) {
        float2 p = xy / res * 2.0 - 1.0;
        p.y = -p.y;
        for (float i = 1.0; i < 5.0; i++) {
          p += float(${c.n("amplitude")}) / i * sin(i * float(${c.n("frequency")}) * p.yx + t + float2(i, i * 2.4));
        }
        float band = 0.5 + 0.5 * sin(p.x * 1.6 + p.y * 2.2);
        float ridge = pow(0.5 + 0.5 * cos(p.x * 2.4 - p.y), 3.0);
        float3 c = mix(A, B, smoothstep(0.1, 0.95, band));
        c = mix(c * 0.16, c, smoothstep(0.0, 0.8, band * 0.7 + ridge * 0.5));
        c += ridge * ridge * 0.22;
        c += (fract(sin(dot(xy, float2(12.9898, 78.233))) * 43758.5453) - 0.5) * float(${c.n("grain")});
        return half4(half3(c), 1.0);
      }\`)!;

      export function Waves({ width, height }: { width: number; height: number }) {
        const clock = useClock();
        const uniforms = useDerivedValue(() => ({
          res: [width, height],
          t: (clock.value / 1000) * ${c.n("speed")},
        }));

        return (
          <Canvas style={{ width, height }}>
            <Fill>
              <Shader source={source} uniforms={uniforms} />
            </Fill>
          </Canvas>
        );
      }
    `),
    swiftui: (c) => dedent(`
      // Waves.metal
      //
      // #include <metal_stdlib>
      // using namespace metal;
      //
      // [[ stitchable ]] half4 waves(float2 xy, half4 color, float2 size, float t,
      //                              float freq, float amp, float grain, half4 a, half4 b) {
      //     float2 p = xy / size * 2.0 - 1.0;
      //     p.y = -p.y;
      //     for (float i = 1.0; i < 5.0; i++) {
      //         p += amp / i * sin(i * freq * p.yx + t + float2(i, i * 2.4));
      //     }
      //     float band = 0.5 + 0.5 * sin(p.x * 1.6 + p.y * 2.2);
      //     float ridge = pow(0.5 + 0.5 * cos(p.x * 2.4 - p.y), 3.0);
      //     half3 c = mix(a.rgb, b.rgb, half(smoothstep(0.1, 0.95, band)));
      //     c = mix(c * 0.16h, c, half(smoothstep(0.0, 0.8, band * 0.7 + ridge * 0.5)));
      //     c += half(ridge * ridge * 0.22);
      //     c += half((fract(sin(dot(xy, float2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain);
      //     return half4(c, 1.0h);
      // }

      import SwiftUI

      struct Waves: View {
          private let start = Date.now

          var body: some View {
              TimelineView(.animation) { timeline in
                  let t = timeline.date.timeIntervalSince(start) * ${c.n("speed")}
                  GeometryReader { geo in
                      Rectangle().colorEffect(
                          ShaderLibrary.waves(
                              .float2(geo.size), .float(t),
                              .float(${c.n("frequency")}), .float(${c.n("amplitude")}), .float(${c.n("grain")}),
                              .color(Color(red: ${c.rgb("colorA").replace(/, /, ", green: ").replace(/, (?!green)/, ", blue: ")})),
                              .color(Color(red: ${c.rgb("colorB").replace(/, /, ", green: ").replace(/, (?!green)/, ", blue: ")}))
                          )
                      )
                  }
              }
          }
      }
    `),
  },
  explainer: {
    what: "Two colors fold over each other like heavy cloth in slow water. Move across it and the folds lean toward you. It’s the kind of background you’d put a title on.",
    villain: "Badly tuned, it’s the same shader with every number turned up. Fast, tight, loud and grainy. Nothing you put on top of it could be read.",
    why: [
      { title: "It’s there to be covered", body: "People will put words on this. Slow and wide means the text wins." },
      { title: "Warm over cool", body: "Deep blue in the folds, peach on the crests. The temperature gap reads as light from above." },
      { title: "Grain hides the math", body: "Smooth dark gradients show banding. A trace of noise turns stripes into texture." },
    ],
    how: "Each pixel’s position gets pushed by a sine wave, then the pushed position gets pushed again, four times. That feedback is where the folds come from. A last sine turns the result into bands of color.",
    behind: "Plain sine stripes look like a screensaver. Feeding the warped position back into the next wave is one changed letter in the loop, and it’s the difference between stripes and cloth.",
  },
  rules: ["reduced"],
  checks: [
    { rule: "reduced", key: "speed", ok: (v) => v.speed <= 1, say: (v) => `At ${v.speed}× it competes with anything placed on top.` },
    { rule: "reduced", key: "grain", ok: (v) => v.grain <= 0.2, say: () => "The grain is heavy enough to read as video noise." },
    { rule: "reduced", key: "frequency", ok: (v) => v.frequency <= 3, say: (v) => `A frequency of ${v.frequency} breaks the folds into noise.` },
  ],
  tryIt: ["amplitude", "frequency"],
};

export const ring: Spec = {
  id: "ring",
  name: "Voice ring",
  shelf: "Shaders",
  tagline: "Light that bends when someone speaks",
  params: [
    num("level", "Sensitivity", [0, 1, 0.05], { tuned: 0.6, villain: 1, role: "amount", note: "How far a loud word bends the ring." }),
    num("speed", "Drift", [0, 4, 0.05], { tuned: 0.9, villain: 3.6, unit: "×", role: "speed", note: "The idle movement, when nobody is talking." }),
    num("thickness", "Thickness", [0.4, 3, 0.1], { tuned: 1.2, villain: 2.8, role: "amount", note: "A filament. Thicker and it turns into neon tube." }),
    num("glow", "Glow", [0, 1, 0.05], { tuned: 0.5, villain: 1, role: "blur", note: "Enough to light the dark around it." }),
    response({ tuned: 0.28, villain: 0.08, note: "Follows speech a beat late, the way a needle does." }),
    damping({ tuned: 0.7, villain: 0.25, note: "Falls off between words without flapping." }),
    { key: "colorA", label: "First", type: "color", tuned: "#ff6fae", villain: "#ff0000", note: "One side of the ring." },
    { key: "colorB", label: "Second", type: "color", tuned: "#4fa8ff", villain: "#ffff00", note: "The other. They mix where strands cross." },
  ],
  curve: { kind: "spring", response: "response", damping: "damping", title: "Voice spring" },
  line: { react: (c) => `useSpring(level, { stiffness: ${c.k()}, damping: ${c.c()} })` },
  code: {
    react: (c) => `const frag = \`${HEAD}

uniform float u_level; // 0 to 1, from your microphone, smoothed by the spring below
const vec3 A = vec3(${c.rgb("colorA")}); // ${c.v.colorA}
const vec3 B = vec3(${c.rgb("colorB")}); // ${c.v.colorB}

float wobble(float a, float k, float s) {
  return sin(a * 2.0 + u_t * s + k) * 0.6 + sin(a * 3.0 - u_t * s * 1.3 + k * 2.0) * 0.4;
}

void main() {
  vec2 p = (uv * 2.0 - 1.0) * vec2(u_res.x / u_res.y, 1.0);
  float a = atan(p.y, p.x), r = length(p);
  vec3 c = vec3(0.0);

  // Three strands, each bent by its own wave.
  for (int i = 0; i < 3; i++) {
    float k = float(i) * 2.1;
    float radius = 0.52 + wobble(a, k, float(${c.n("speed")})) * (0.018 + u_level * float(${c.n("level")}) * 0.085);
    float d = abs(r - radius);
    float line = float(${c.n("thickness")}) * 0.006 / (d + 0.0025);
    float halo = exp(-d * (26.0 - float(${c.n("glow")}) * 20.0)) * float(${c.n("glow")}) * 0.5;
    c += mix(A, B, 0.5 + 0.5 * sin(a + u_t * 0.5 + k)) * (pow(line, 1.5) * 0.32 + halo * 0.42);
  }
  o = vec4(1.0 - exp(-c * 1.25), 1.0);
}\`;

// Smooth the microphone level before it reaches u_level:
// const level = useSpring(mic, { stiffness: ${c.k()}, damping: ${c.c()} });

${RUNNER}`,
  },
  explainer: {
    what: "Three strands of light make a ring. In silence they drift. When someone talks they bend apart and brighten, then close up between words. Hold it down to speak for it.",
    villain: "Badly tuned, it reacts to every sample with no smoothing. It’s technically more accurate, and it looks like it’s being electrocuted.",
    why: [
      { title: "Smoothing is the craft", body: "Raw audio jumps around sixty times a second. A spring between the microphone and the light turns data into behavior." },
      { title: "Three strands, one ring", body: "In silence they overlap and look like a single line. Speech pulls them apart, so loudness becomes a shape." },
      { title: "It never stops", body: "Even in silence it drifts. A frozen ring looks like a dropped call." },
    ],
    how: "Each pixel measures its distance to a wobbling circle, three times, and adds up light that falls off with distance. The wobble is two sine waves going opposite ways, scaled by the sprung voice level.",
    behind: "Mapping volume straight to radius makes the whole ring pulse, like a speaker cone. Bending it instead keeps the size steady, so it can sit in an interface without pushing things around.",
  },
  rules: ["spring", "reduced"],
  checks: [
    { rule: "spring", key: "response", ok: (v) => v.response >= 0.16, say: (v) => `Response is ${v.response}s, so it twitches with every syllable.` },
    { rule: "reduced", key: "speed", ok: (v) => v.speed <= 2, say: (v) => `It drifts at ${v.speed}× even in silence.` },
  ],
  tryIt: ["level", "glow"],
};

export const pixels: Spec = {
  id: "pixels",
  name: "Pixel reveal",
  shelf: "Shaders",
  tagline: "A loader that turns into the picture",
  params: [
    num("cells", "Cells", [6, 60, 1], { tuned: 26, villain: 8, role: "amount", note: "Small enough to hint at the picture before it arrives." }),
    num("duration", "Reveal", [0.4, 5, 0.1], { tuned: 1.8, villain: 3.6, unit: "s", role: "duration", note: "You waited for it, so the arrival gets a moment." }),
    num("scatter", "Scatter", [0, 1, 0.05], { tuned: 0.55, villain: 0, role: "amount", note: "Half order, half chance. All order is a wipe, all chance is static." }),
    num("soft", "Softness", [0, 1, 0.05], { tuned: 0.5, villain: 0, role: "blur", note: "How long each cell takes to make up its mind." }),
    num("x1", "x1", [0, 1, 0.01], { tuned: 0.65, villain: 0, inCurve: true }),
    num("y1", "y1", [-0.5, 1.5, 0.01], { tuned: 0, villain: 0, inCurve: true }),
    num("x2", "x2", [0, 1, 0.01], { tuned: 0.35, villain: 1, inCurve: true }),
    num("y2", "y2", [-0.5, 1.5, 0.01], { tuned: 1, villain: 1, inCurve: true }),
  ],
  curve: { kind: "bezier", keys: ["x1", "y1", "x2", "y2"], duration: "duration", unit: "s", title: "Reveal curve" },
  line: {
    react: (c) => `{ duration: ${c.n("duration")}, ease: [${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}] }`,
  },
  code: {
    react: (c) => `const frag = \`${HEAD}

uniform float u_progress;       // 0 to 1
uniform sampler2D u_image;      // the finished picture

${NOISE}

void main() {
  vec2 grid = vec2(float(${c.n("cells")}), floor(float(${c.n("cells")}) * u_res.y / u_res.x + 0.5));
  vec2 cell = floor(uv * grid), mid = (cell + 0.5) / grid;

  // When does this cell's turn come? Part sweep, part luck.
  float order = mix(0.6 * (1.0 - mid.y) + 0.4 * mid.x, hash(cell), float(${c.n("scatter")}));
  float span = 0.2 + float(${c.n("soft")}) * 0.5;
  float a = u_progress * (1.0 + span * 2.0) - order;

  float n = hash(cell + 7.0);
  float sweep = 0.5 + 0.5 * sin(u_t * 2.2 - (mid.x + mid.y) * 7.0 + n * 3.0);
  vec3 waiting = vec3(0.085 + 0.13 * sweep * sweep * n);

  vec3 c = mix(waiting, texture(u_image, mid).rgb, smoothstep(0.0, span, a)); // blocky color
  c = mix(c, texture(u_image, uv).rgb, smoothstep(span, span * 2.0, a));      // then the real thing
  o = vec4(c, 1.0);
}\`;

// When the image is ready:
// animate(progress, 1, { duration: ${c.n("duration")}, ease: [${c.n("x1")}, ${c.n("y1")}, ${c.n("x2")}, ${c.n("y2")}] });

${RUNNER}`,
  },
  explainer: {
    what: "A grid of gray squares shimmers while the picture is being made. When it’s ready each square takes on its color, then dissolves into the real image. Press it to make another.",
    villain: "Badly tuned, it uses eight fat squares and wipes them diagonally, in strict order, with hard edges. It’s a slide transition from a school projector.",
    why: [
      { title: "The wait becomes the thing", body: "The loader sits exactly where the picture will be and is made of the same squares. Nothing gets swapped out." },
      { title: "Two steps, no pop", body: "First each square finds its color, then its detail. You recognize the picture a moment before you can see it." },
      { title: "Half order, half chance", body: "A pure sweep is mechanical and pure random is static. Mixing them feels like something settling." },
    ],
    how: "Every cell gets a place in line, part position and part luck. As progress passes that place, the cell goes from gray to the image’s color at its center, then to the image itself.",
    behind: "Fading the loader out and the image in is the honest default. There’s always a frame where both are half there and neither looks like anything. Passing through blocky color gives the middle something to be.",
  },
  rules: ["ease", "reduced"],
  checks: [
    { rule: "ease", key: "duration", ok: (v) => v.duration <= 2.6, say: (v) => `The reveal takes ${v.duration}s after the picture is already ready.` },
    { rule: "ease", key: "cells", ok: (v) => v.cells >= 14, say: (v) => `${v.cells} cells is too coarse to hint at the picture.` },
  ],
  tryIt: ["cells", "scatter"],
};
