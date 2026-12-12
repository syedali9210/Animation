// A small path tracer for the app's 3D pictures. Every object is a distance
// function in items.metal; this file lights it like a product shot.
#include <metal_stdlib>
using namespace metal;

typedef texture2d<float> Tex;
constexpr sampler ls(filter::linear, address::clamp_to_edge);

struct Params {
  float4 cam;
  float4 right;   // w: aspect
  float4 up;      // w: tan(half fov)
  float4 fwd;
  float4 lo;
  float4 hi;
  float4 tune;    // exposure, shadow strength, floor on, seed
  uint4 misc;     // width, height, frame, samples per frame
};

struct Mat { float3 alb; float rough; float f0; float metal; };

float3 lin(float3 c) { return select(pow((c + 0.055) / 1.055, 2.4), c / 12.92, c <= 0.04045); }
float3 hex(uint h) { return lin(float3((h >> 16) & 255, (h >> 8) & 255, h & 255) / 255.0); }
Mat M(float3 c, float rough, float f0 = 0.04) { Mat m; m.alb = c; m.rough = rough; m.f0 = f0; m.metal = 0; return m; }
Mat M(uint c, float rough, float f0 = 0.04) { return M(hex(c), rough, f0); }
Mat Metal(uint c, float rough) { Mat m; m.alb = hex(c); m.rough = rough; m.f0 = 1; m.metal = 1; return m; }

// ---- shapes
float2 rot(float2 p, float a) { float c = cos(a), s = sin(a); return float2(c * p.x - s * p.y, s * p.x + c * p.y); }
float3 ry(float3 p, float a) { p.xz = rot(p.xz, a); return p; }
float3 rx(float3 p, float a) { p.yz = rot(p.yz, a); return p; }
float3 rz(float3 p, float a) { p.xy = rot(p.xy, a); return p; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float sdBox(float3 p, float3 b, float r) { float3 q = abs(p) - (b - r); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdBox2(float2 p, float2 b, float r) { float2 q = abs(p) - (b - r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float sdCyl(float3 p, float h, float r, float rd) { float2 d = abs(float2(length(p.xz), p.y)) - float2(r - rd, h - rd); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - rd; }
float sdCone(float3 p, float h, float r1, float r2, float rd) {
  float2 q = float2(length(p.xz), p.y);
  float2 k1 = float2(r2, h), k2 = float2(r2 - r1, 2.0 * h);
  float2 ca = float2(q.x - min(q.x, (q.y < 0.0) ? r1 : r2), abs(q.y) - h);
  float2 cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / dot(k2, k2), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s * sqrt(min(dot(ca, ca), dot(cb, cb))) - rd;
}
float sdCapsule(float3 p, float3 a, float3 b, float r) { float3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdTaper(float3 p, float3 a, float3 b, float r1, float r2) { float3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(r1, r2, h); }
float sdEll(float3 p, float3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-5); }
float sdTorus(float3 p, float R, float r) { return length(float2(length(p.xz) - R, p.y)) - r; }
float sdRoundCone(float3 p, float r1, float r2, float h) {
  float b = (r1 - r2) / h, a = sqrt(1.0 - b * b); float2 q = float2(length(p.xz), p.y);
  float k = dot(q, float2(-b, a));
  if (k < 0.0) return length(q) - r1;
  if (k > a * h) return length(q - float2(0, h)) - r2;
  return dot(q, float2(a, b)) - r1;
}
float ext(float d, float z, float h, float r) { float2 w = float2(d + r, abs(z) - h + r); return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r; }
float sector(float a, float n) { float c = 6.2831853 / n; return a - c * round(a / c); }
float2 U(float2 a, float2 b) { return a.x < b.x ? a : b; }
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h31(float3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(float3 p) {
  float3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + float3(1,0,0)), f.x), mix(h31(i + float3(0,1,0)), h31(i + float3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + float3(0,0,1)), h31(i + float3(1,0,1)), f.x), mix(h31(i + float3(0,1,1)), h31(i + float3(1,1,1)), f.x), f.y), f.z);
}
float fbm(float3 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.28 + noise(p * 4.3) * 0.17; }

#ifndef STEP
#define STEP 0.9
#endif
