// The pictures. One ITEM_ is compiled at a time. y = 0 is the ground.

#if defined(ITEM_biscuit)
// A glucose biscuit: 1.36 x 0.92, the pattern pressed in from the picture.
float bis(float3 p, Tex tx) {
  float2 q = abs(p.xy) - float2(0.64, 0.42);
  float sc = 0.022 * (abs(sin(p.x * 12.2)) * step(q.x, q.y) + abs(sin(p.y * 12.2 + 1.57)) * step(q.y, q.x));
  float d2 = sdBox2(p.xy, float2(0.64, 0.42), 0.07) - sc;
  float d = ext(d2, p.z, 0.085, 0.035);
  if (p.z > 0.03 && d < 0.05) d += 0.026 * tx.sample(ls, float2(p.x / 1.36 + 0.5, 0.5 - p.y / 0.92), level(0)).r;
  return d * 0.8;
}
Mat bisMat(float3 p, float3 n, Tex tx) {
  float e = sdBox2(p.xy, float2(0.64, 0.42), 0.07);
  float3 c = mix(hex(0xE9B566), hex(0xC98A3A), smoothstep(-0.20, 0.02, e));
  c *= 0.90 + 0.18 * fbm(p * 24.0);
  if (p.z > 0.0) c *= 1.0 - 0.22 * tx.sample(ls, float2(p.x / 1.36 + 0.5, 0.5 - p.y / 0.92), level(0)).r;
  return M(c, 0.7);
}
float2 map(float3 p, Tex tx) { return float2(bis(p, tx), 1); }
Mat material(int id, float3 p, float3 n, Tex tx) { return bisMat(p, n, tx); }
#endif

#if defined(ITEM_scooter)
float2 map(float3 p, Tex tx) {
  float3 w1 = p - float3(0.66, 0.24, 0), w2 = p - float3(-0.62, 0.24, 0);
  float tyre = min(length(float2(length(w1.xy) - 0.17, w1.z)) - 0.075, length(float2(length(w2.xy) - 0.17, w2.z)) - 0.085);
  float hub = min(sdCyl(w1.xzy, 0.05, 0.12, 0.02), sdCyl(w2.xzy, 0.05, 0.12, 0.02));
  float body = sdBox(p - float3(0.02, 0.32, 0), float3(0.42, 0.06, 0.17), 0.05);
  body = smin(body, sdEll(p - float3(-0.50, 0.52, 0), float3(0.42, 0.24, 0.22)), 0.10);
  float3 sh = rz(p - float3(0.50, 0.62, 0), 0.24);
  body = smin(body, sdBox(sh, float3(0.06, 0.36, 0.20), 0.05), 0.08);
  body = smin(body, sdEll(p - float3(0.62, 0.46, 0), float3(0.22, 0.12, 0.12)), 0.06);
  body = smin(body, sdEll(p - float3(0.46, 1.00, 0), float3(0.14, 0.12, 0.15)), 0.08);
  float bar = sdCapsule(p, float3(0.40, 1.06, -0.30), float3(0.40, 1.06, 0.30), 0.035);
  float seat = sdBox(p - float3(-0.40, 0.76, 0), float3(0.36, 0.06, 0.17), 0.05);
  float lamp = length(p - float3(0.60, 1.00, 0)) - 0.075;
  float box = sdBox(p - float3(-0.80, 1.10, 0), float3(0.31, 0.30, 0.31), 0.05);
  float3 az = float3(p.x, p.y, abs(p.z));
  float torso = sdTaper(p, float3(-0.28, 0.84, 0), float3(-0.16, 1.30, 0), 0.20, 0.19);
  float arm = min(sdCapsule(az, float3(-0.15, 1.36, 0.20), float3(0.10, 1.12, 0.30), 0.075), sdCapsule(az, float3(0.10, 1.12, 0.30), float3(0.36, 1.08, 0.27), 0.065));
  float leg = min(sdCapsule(az, float3(-0.28, 0.84, 0.13), float3(0.12, 0.78, 0.20), 0.10), sdCapsule(az, float3(0.12, 0.78, 0.20), float3(0.10, 0.42, 0.17), 0.08));
  float shoe = sdEll(az - float3(0.16, 0.38, 0.17), float3(0.14, 0.07, 0.07));
  float helm = length(p - float3(-0.10, 1.68, 0)) - 0.24;
  float vis = max(length(p - float3(-0.085, 1.67, 0)) - 0.245, max(0.04 - (p.x + 0.10), abs(p.y - 1.68) - 0.09));
  float hand = length(az - float3(0.38, 1.08, 0.28)) - 0.07;
  float2 r = U(float2(tyre, 1), float2(hub, 2));
  r = U(r, float2(body, 3)); r = U(r, float2(min(bar, seat), 4)); r = U(r, float2(lamp, 5)); r = U(r, float2(box, 6));
  r = U(r, float2(smin(torso, arm, 0.05), 7)); r = U(r, float2(leg, 8)); r = U(r, float2(shoe, 4)); r = U(r, float2(helm, 9)); r = U(r, float2(vis, 4)); r = U(r, float2(hand, 10));
  return r;
}
Mat material(int id, float3 p, float3 n, Tex tx) {
  if (id == 1) return M(0x22262B, 0.7);
  if (id == 2) return Metal(0xD8DCE2, 0.3);
  if (id == 3) return M(0xF4F6F8, 0.18, 0.06);
  if (id == 4) return M(0x1E2329, 0.45);
  if (id == 5) return M(0xFFF0B8, 0.15);
  if (id == 6) {
    bool side = abs(n.z) > 0.6, rear = n.x < -0.6;
    float u = side ? (p.x + 0.80) * sign(n.z) : p.z;
    if ((side || rear) && abs(u) < 0.27 && abs(p.y - 1.10) < 0.27) {
      float4 t = tx.sample(ls, float2(u, 1.10 - p.y) / 0.54 + 0.5, level(0));
      return M(mix(hex(0xE3231A), hex(0xFFFFFF), t.a), 0.45);
    }
    return M(0xE3231A, 0.45);
  }
  if (id == 7) return p.x < 0.08 && abs(p.y - 1.06) < 0.032 ? M(0xF2F4F5, 0.4) : M(0xE3231A, 0.75);
  if (id == 8) return M(0x2C3E66, 0.8);
  if (id == 9) return M(0xFFD42A, 0.16, 0.06);
  return M(0x9A5B3A, 0.6);
}
#endif
