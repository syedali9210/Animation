/**
 * The face of a card: dark foil, with a strip of reeded glass lying across it and a light moving behind.
 *
 *  0 time   1,2 tilt   3 where the light has swept to   4 width over height   5 frosted 0 to foil 1
 *  6-8 its color   9-11 the color it catches
 */
export const FOIL = `
vec3 ramp(float a, vec3 tint, vec3 catch_) {
  float most = max(tint.x, max(tint.y, tint.z));
  /* The same color, with the gray taken out of it. */
  vec3 rich = pow(tint / most, vec3(2.6)) * most;
  vec3 c = mix(rich * 0.035, rich * 0.34, smoothstep(-0.95, -0.3, a));
  c = mix(c, rich * 1.15, smoothstep(-0.36, 0.06, a));
  c = mix(c, mix(tint, vec3(1.0), 0.45), smoothstep(0.02, 0.3, a));
  c = mix(c, catch_, smoothstep(0.26, 0.42, a));
  c = mix(c, mix(catch_, vec3(1.0, 0.9, 0.8), 0.75), smoothstep(0.42, 0.56, a));
  c = mix(c, tint, smoothstep(0.58, 0.72, a));
  return mix(c, rich * 0.3, smoothstep(0.72, 1.1, a));
}
vec4 surface(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(u[4], 1.0);
  vec2 tilt = vec2(u[1], u[2]);
  vec3 tint = vec3(u[6], u[7], u[8]), catch_ = vec3(u[9], u[10], u[11]);

  /* Reeded glass: every rib is a lens, so what's behind it repeats and shears. */
  vec2 along = vec2(0.93, 0.36);
  float rib = fract(dot(p, along) * 17.0) - 0.5;
  float glass = smoothstep(-0.3, 0.1, p.x + p.y * 0.9 + 0.12 * sin(p.y * 4.0 + 1.0)) * smoothstep(1.05, 0.7, p.x + p.y * 0.4);
  vec2 q = p + tilt * vec2(0.5, 0.4) + along * rib * 0.15 * glass;

  float t = u[0] * 0.22;
  q += 0.2 * vec2(sin(q.y * 3.4 + t), cos(q.x * 2.4 - t * 0.8));
  q += 0.11 * vec2(sin(q.y * 6.1 - t * 1.3 + 1.7), cos(q.x * 5.2 + t + 0.6));
  float a = dot(q, vec2(0.72, 0.78)) - 0.1;

  /* The edges of the ribs pull the colors apart. */
  float split = 0.018 + 0.1 * glass * abs(rib);
  vec3 c = vec3(ramp(a - split, tint, catch_).x, ramp(a, tint, catch_).y, ramp(a + split, tint, catch_).z);
  c += 0.16 * glass * pow(abs(rib) * 2.0, 7.0) * (0.2 + c);
  c *= 0.93 + 0.1 * fract(sin(dot(floor(uv * 560.0), vec2(12.9, 78.2))) * 43758.5);

  /* Dark where the words are. */
  c *= mix(0.24, 1.0, smoothstep(-0.85, 0.1, p.x * 0.8 + p.y * 0.9));

  float band = p.x + p.y * 0.45 - mix(-1.7, 1.7, u[3]);
  c += vec3(1.0, 0.96, 0.92) * (exp(-band * band * 22.0) * 0.3 + exp(-band * band * 260.0) * 0.3);

  float mist = 0.8 + 0.06 * sin(p.x * 3.0 + p.y * 2.0);
  c = mix(mix(tint, vec3(1.0), 0.6) * mist, c, u[5]);
  float alpha = mix(0.62, 1.0, u[5]);
  return vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) * alpha, alpha);
}
`;
