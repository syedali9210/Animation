#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

static float speck(float2 p) {
  p = fract(p * float2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

static float noise(float2 p) {
  float2 i = floor(p), f = fract(p);
  f = f * f * (3 - 2 * f);
  return mix(
    mix(speck(i), speck(i + float2(1, 0)), f.x),
    mix(speck(i + float2(0, 1)), speck(i + float2(1, 1)), f.x), f.y);
}

static float cloud(float2 p) {
  float sum = 0, part = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += noise(p) * part;
    p = p * 2.03 + 17.7;
    part *= 0.5;
  }
  return sum;
}

/// Steam, coming off the bottom edge.
[[ stitchable ]] half4 steam(float2 position, half4 color, float2 size, float time, float strength) {
  float2 uv = position / size;
  float up = 1 - uv.y;
  float x = (uv.x - 0.5) * size.x / size.y;
  float sway = (cloud(float2(up * 1.7 - time * 0.30, 3.1)) - 0.47) * 0.75 * up;
  float2 q = float2(x + sway, up - time * 0.24);
  float warp = cloud(q * 2.6 + float2(time * 0.06, 0));
  float n = cloud(q * float2(5.2, 2.0) + warp * 1.5);
  float wisps = smoothstep(0.40, 0.72, n);
  float half_ = 0.5 * size.x / size.y;
  float side = 1 - smoothstep(half_ * 0.30, half_ * 0.92, abs(x + sway * 0.4));
  float a = wisps * side * smoothstep(0.0, 0.14, up) * (1 - smoothstep(0.38, 0.98, up)) * strength;
  return half4(half(a));
}

static float together(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

static float strand(float2 p, float x, float top, float bottom, float r) {
  float2 a = float2(x, top), b = float2(x, bottom);
  float h = clamp((p.y - a.y) / max(b.y - a.y, 1.0), 0.0, 1.0);
  return length(p - float2(x, mix(a.y, b.y, h))) - r * mix(0.82, 1.0, h * h);
}

constant float dripAt[7] = {0.055, 0.17, 0.29, 0.44, 0.60, 0.77, 0.925};
constant float dripLong[7] = {46, 20, 66, 15, 30, 58, 24};
constant float dripWide[7] = {9, 7, 11, 6.5, 8, 10.5, 7.5};

static float syrupField(float2 p, float width, float time, float edge, float grown) {
  float d = p.y - edge - sin(p.x * 0.021 + time * 0.4) * 2.2;
  for (int i = 0; i < 7; i++) {
    float beat = time * (0.5 + 0.13 * float(i)) + float(i) * 2.1;
    float reach = dripLong[i] * grown * (0.86 + 0.14 * sin(beat));
    d = together(d, strand(p, width * dripAt[i], edge - 24, edge + reach, dripWide[i]), 20);
  }
  // Two of them let go of a drop now and then.
  for (int k = 0; k < 2; k++) {
    int i = k == 0 ? 2 : 5;
    float lap = k == 0 ? 3.4 : 4.3;
    float u = fract((time + float(k) * 1.7) / lap) * lap;
    float tip = edge + dripLong[i] * grown;
    float fall = max(u - 1.1, 0.0);
    float y = tip + 4 * smoothstep(0.0, 1.1, u) + 460 * fall * fall;
    float r = dripWide[i] * 0.62 * smoothstep(0.0, 1.0, u);
    float2 q = p - float2(width * dripAt[i], y);
    q.y /= 1 + min(fall * 1.6, 0.6);
    if (grown > 0.95) d = together(d, length(q) - r, fall > 0.1 ? 3 : 9);
  }
  return d;
}

static float swell(float d) {
  float x = 1 - clamp(-d / 12.0, 0.0, 1.0);
  return sqrt(max(1 - x * x, 0.0));
}

/// Sugar syrup running down from the top edge.
[[ stitchable ]] half4 syrup(float2 position, half4 color, float2 size, float time, float edge, float grown, half4 honey) {
  float d = syrupField(position, size.x, time, edge, grown);
  if (d > 1.0) return half4(0);
  float e = 0.8;
  float h = swell(d);
  float dx = swell(syrupField(position + float2(e, 0), size.x, time, edge, grown)) - swell(syrupField(position - float2(e, 0), size.x, time, edge, grown));
  float dy = swell(syrupField(position + float2(0, e), size.x, time, edge, grown)) - swell(syrupField(position - float2(0, e), size.x, time, edge, grown));
  float3 n = normalize(float3(-dx * 3.2, -dy * 3.2, 0.55));
  float3 l = normalize(float3(-0.5, -0.75, 0.75));
  float shine = pow(max(dot(reflect(-l, n), float3(0, 0, 1)), 0.0), 26.0);
  float low = pow(max(dot(n, normalize(float3(0.25, 0.9, 0.2))), 0.0), 2.0) * (1 - h * 0.6);
  half3 c = honey.rgb;
  c = mix(c * half3(0.80, 0.62, 0.35), c, half(smoothstep(0.0, 0.75, h)));
  c += half3(1.0, 0.86, 0.45) * half(low * 0.5);
  c += half(shine * 0.95);
  half a = half(smoothstep(0.9, -0.5, d));
  return half4(c * a, a);
}
