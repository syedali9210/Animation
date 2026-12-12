#ifdef GLASS
#define BOUNCES 24
#else
#define BOUNCES 8
#endif
// ---- light
float3 env(float3 d) {
#ifdef WARM
  // Food: a lower, warmer sun and deeper shade, so it looks just cooked.
  float3 f = mix(float3(0.42, 0.38, 0.38), float3(0.92, 0.90, 0.88), smoothstep(-0.3, 0.9, d.y));
  f += smoothstep(0.72, 0.92, dot(d, normalize(float3(-0.60, 0.72, 0.45)))) * float3(1.0, 0.90, 0.76) * 8.2;
  f += smoothstep(0.80, 0.95, dot(d, normalize(float3(0.95, 0.34, -0.34)))) * float3(1.0, 0.94, 0.88) * 3.4;
  f += smoothstep(0.86, 0.97, dot(d, normalize(float3(0.45, 0.30, 0.95)))) * float3(1.0, 0.96, 0.92) * 1.0;
  return f;
#endif
  float3 c = mix(float3(0.60, 0.62, 0.66), float3(0.98, 0.99, 1.0), smoothstep(-0.3, 0.9, d.y));
  c += smoothstep(0.74, 0.92, dot(d, normalize(float3(-0.55, 0.80, 0.50)))) * float3(1.0, 0.96, 0.89) * 6.0;
  c += smoothstep(0.80, 0.94, dot(d, normalize(float3(0.95, 0.32, -0.30)))) * float3(0.95, 0.98, 1.0) * 2.4;
  c += smoothstep(0.86, 0.97, dot(d, normalize(float3(0.55, 0.30, 0.95)))) * 0.8;
  return c;
}

uint pcg(thread uint &s) { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(thread uint &s) { return float(pcg(s)) * (1.0 / 4294967296.0); }
float3 cosDir(float3 n, thread uint &s) {
  float z = rnd(s) * 2.0 - 1.0, a = rnd(s) * 6.2831853, r = sqrt(max(0.0, 1.0 - z * z));
  return normalize(n + float3(r * cos(a), r * sin(a), z) * 0.9999);
}
float3 nrm(float3 p, Tex tx) {
  float2 e = float2(1, -1) * 0.0011;
  return normalize(e.xyy * map(p + e.xyy, tx).x + e.yyx * map(p + e.yyx, tx).x + e.yxy * map(p + e.yxy, tx).x + e.xxx * map(p + e.xxx, tx).x);
}
bool slab(float3 ro, float3 rd, float3 lo, float3 hi, thread float &a, thread float &b) {
  float3 t0 = (lo - ro) / rd, t1 = (hi - ro) / rd;
  float3 mn = min(t0, t1), mx = max(t0, t1);
  a = max(max(mn.x, mn.y), max(mn.z, 0.0)); b = min(mx.x, min(mx.y, mx.z));
  return b > a;
}
bool march(float3 ro, float3 rd, constant Params &P, Tex tx, thread float &t, thread float &id) {
  float a, b;
  if (!slab(ro, rd, P.lo.xyz, P.hi.xyz, a, b)) return false;
  t = a;
  for (int i = 0; i < 260; i++) {
    float2 h = map(ro + rd * t, tx);
    if (h.x < 0.0005) { id = h.y; return true; }
    t += max(h.x * STEP, 0.0003);
    if (t > b) return false;
  }
  return false;
}
#ifdef GLASS
// Every time the ray crosses the glass it may bounce off it instead.
bool glassHit(float3 ro, float3 rd, float tmax, constant Params &P, thread float &t) {
  float a, b;
  if (!slab(ro, rd, P.lo.xyz, P.hi.xyz, a, b)) return false;
  t = max(a, 0.012); b = min(b, tmax);
  for (int i = 0; i < 160; i++) {
    float h = abs(glass(ro + rd * t));
    if (h < 0.0006) return t < b;
    t += h * 0.9;
    if (t > b) return false;
  }
  return false;
}
float3 glassN(float3 p) {
  float2 e = float2(1, -1) * 0.001;
  return normalize(e.xyy * glass(p + e.xyy) + e.yyx * glass(p + e.yyx) + e.yxy * glass(p + e.yxy) + e.xxx * glass(p + e.xxx));
}
#endif

kernel void trace(device float4 *acc [[buffer(0)]], device float4 *shade [[buffer(1)]], constant Params &P [[buffer(2)]],
                  Tex tx [[texture(0)]], uint2 id [[thread_position_in_grid]]) {
  uint W = P.misc.x, H = P.misc.y;
  uint k = id.y * W + id.x;
  float4 sum = 0, sh = 0;
  for (uint n = 0; n < P.misc.w; n++) {
    uint s = (id.x * 1973u + id.y * 9277u + (P.misc.z * P.misc.w + n) * 26699u) | 1u;
    s = pcg(s) ^ (id.y * 7919u); pcg(s);
    float2 j = float2(rnd(s) + rnd(s) - 1.0, rnd(s) + rnd(s) - 1.0) * 0.6;
    float2 uv = (float2(id) + 0.5 + j) / float2(W, H) * 2.0 - 1.0;
    float3 ro = P.cam.xyz;
    float3 rd = normalize(P.fwd.xyz + P.right.xyz * uv.x * P.right.w * P.up.w - P.up.xyz * uv.y * P.up.w);
    float3 T = 1, L = 0; float A = 0; bool first = true;
    for (int bounce = 0; bounce < BOUNCES; bounce++) {
      float t = 1e9, m = 0; float tf = 1e9;
      bool hit = march(ro, rd, P, tx, t, m);
      if (!hit) t = 1e9;
      if (P.tune.z > 0.5 && rd.y < -1e-4) tf = max(0.0, -ro.y / rd.y);
#ifdef GLASS
      float tg;
      if (glassHit(ro, rd, min(t, tf), P, tg)) {
        float3 gp = ro + rd * tg, gn = glassN(gp);
        float c = abs(dot(gn, rd));
        float F = 0.07 + 0.93 * pow(1.0 - c, 5.0);
        if (rnd(s) < F) { ro = gp; if (dot(gn, rd) > 0) gn = -gn; rd = reflect(rd, gn); ro += gn * 0.004; A = 1; first = false; }
        else { ro = gp + rd * 0.016; if (first && rnd(s) < 0.05) { A = 1; L += T * 0.9; break; } }
        continue;
      }
#endif
      if (hit && t < tf) {
        float3 p = ro + rd * t, nn = nrm(p, tx);
        Mat mt = material(int(m + 0.5), p, nn, tx);
        A = 1;
        float c = saturate(-dot(nn, rd));
        float F = mt.f0 + (1.0 - mt.f0) * pow(1.0 - c, 5.0) * (1.0 - mt.rough * 0.75);
        float3 org = p + nn * 0.0025;
        if (mt.metal > 0.5 || rnd(s) < F) {
          float3 r = reflect(rd, nn);
          float3 g = cosDir(r, s);
          rd = normalize(mix(r, g, mt.rough * mt.rough * 0.9 + 0.0005));
          if (dot(rd, nn) < 0) rd = reflect(rd, nn);
          if (mt.metal > 0.5) T *= mt.alb;
        } else { T *= mt.alb; rd = cosDir(nn, s); }
        ro = org; first = false;
      } else if (tf < 1e8) {
        float3 p = float3(ro + rd * tf); p.y = 0.001;
        if (first) {
          for (int q = 0; q < 2; q++) {
            float3 d = cosDir(float3(0, 1, 0), s);
            float e = dot(env(d), float3(0.3333)); float tt, mm;
            sh.x += e; if (!march(p, d, P, tx, tt, mm)) sh.y += e;
          }
          break;
        }
        T *= 0.72; ro = p; rd = cosDir(float3(0, 1, 0), s);
      } else {
        if (!first) L += T * (P.tune.z > 0.5 || rd.y > 0 ? env(rd) : float3(0.62));
        break;
      }
      if (bounce > 3) { float q = max(T.x, max(T.y, T.z)); if (rnd(s) > q) break; T /= q; }
    }
    L = min(L, 24.0);
    sum += float4(L * A, A);
    sh.z += (first && A < 0.5) ? 1 : 0;
  }
  acc[k] += sum; shade[k] += sh;
}
