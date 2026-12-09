/** What every shader in Clink starts with: some noise, some shapes, and what film does with light. */
export const LIGHT = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.x, p.y, p.x) * 0.1031);
  q += dot(q, q.yzx + vec3(33.33));
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float seg(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, e = b - a;
  return length(q - e * clamp(dot(q, e) / max(dot(e, e), 0.00001), 0.0, 1.0));
}
float slab(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float ink(float d, float soft) { return clamp(0.5 - d / soft, 0.0, 1.0); }
float bell(float x) { return exp(-x * x); }
/* Anything bright enough goes white. The dark is dithered, or you'd see rings in it. */
vec3 film(vec3 c, vec2 p) {
  c = vec3(1.0) - exp(-max(c, vec3(0.0)));
  c = pow(c, vec3(0.4545));
  return c + vec3((hash(p * 731.0 + vec2(u[0], -u[0])) + hash(p * 467.0 - vec2(u[0], 3.0)) - 1.0) / 300.0);
}
`;
