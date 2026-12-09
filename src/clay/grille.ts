import { LIGHT } from "./light.ts";

/**
 * A sheet of black steel with holes in it, like the front of a speaker, and a light behind. It's the size of the screen.
 * Whatever's heard goes out from wherever it was said, in rings, so the further off it is the longer ago that was.
 *
 *  0 time   1 one pixel   2-4 the light it was   5-7 the light it's turning   8 how far that's got   9,10 where it's coming from
 *  11 how much there is at the top   12 how far down that gets   13 how loud it all is   14 how far the last ring's got to the next
 *  15 how much room there is for it   16 and in the middle of where, across   17 and up   18 on, thirty of them: how loud it was, newest first
 */
export const GRILLE = LIGHT + `
float heard(float far) {
  float f = clamp(far / 0.21 - u[14], 0.0, 28.999);
  int i = int(f);
  f -= float(i);
  return mix(u[18 + i], u[19 + i], f * f * (3.0 - 2.0 * f));
}
/* How bright it is behind this hole. */
float lit(vec2 c) {
  float down = 3.915 - c.y, fall = smoothstep(u[12], 0.0, down), far = length(c - vec2(u[9], u[10]));
  float top = u[11] * fall * fall * (0.35 + 0.75 * noise(vec2(c.x * 0.7 + u[0] * 0.05, c.y * 0.5 - u[0] * 0.11)));
  float said = u[13] * heard(far) * (0.85 * exp(-far * 0.34) + 0.35 * exp(-far * 1.6)) * smoothstep(6.1, 4.8, far);
  float room = smoothstep(u[15] + 0.25, u[15] - 0.25, length(c - vec2(u[16], u[17])));
  return top + said * room;
}

vec4 surface(vec2 uv) {
  vec2 p = (uv - vec2(0.5)) * vec2(3.6, 7.83), s = vec2(0.1, 0.17321);
  vec2 a = (fract(p / s) - vec2(0.5)) * s, b = (fract(p / s + vec2(0.5)) - vec2(0.5)) * s, d = dot(a, a) < dot(b, b) ? a : b;
  vec3 hue = mix(vec3(u[2], u[3], u[4]), vec3(u[5], u[6], u[7]), u[8]);
  float l = lit(p - d), way = length(d), r = 0.017 + 0.0215 * smoothstep(0.0, 1.0, l), soft = u[1] * 1.1;
  /* The steel. It catches a bit of whatever's getting out. */
  vec3 c = vec3(0.0021, 0.002, 0.002) + hue * lit(p) * 0.022;
  float hole = smoothstep(0.025 + soft, 0.025 - soft, way);
  c = mix(c, vec3(0.0004), hole) + vec3(0.0075, 0.0065, 0.006) * smoothstep(0.009, 0.0, abs(way - 0.026)) * smoothstep(0.01, -0.025, d.y);
  /* And the light. */
  float on = smoothstep(r + soft, r - soft, way) * smoothstep(0.015, 0.09, l);
  c += (hue * (0.22 + 0.95 * l) * smoothstep(0.0, 0.5, l) + vec3(0.16, 0.1, 0.04) * smoothstep(0.7, 1.7, l)) * on;
  return vec4(clamp(film(c, p), 0.0, 1.0), 1.0);
}
`;
