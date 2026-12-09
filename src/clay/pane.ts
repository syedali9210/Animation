import { LIGHT } from "./light.ts";

/**
 * Smoked glass, with a lamp on the other side of it, lying along whichever row you're on. A hundred points to the unit, from the bottom left.
 *
 *  0 time   1 one pixel   2-4 the light it was   5-7 the light it's turning   8 how far that's spread   9,10 where from
 *  11 how far up the lamp is   12 how bright   13 half how tall   14 how far the light gets past it   15 how much there is everywhere   16 where its ends are, in from the sides
 */
export const PANE = LIGHT + `
vec4 surface(vec2 uv) {
  vec2 p = uv * vec2(5.8, 4.1), o = p - vec2(2.9, u[11]);
  float t = u[0];
  vec3 hue;
  {
    vec2 to = p - vec2(u[9], u[10]);
    hue = mix(vec3(u[2], u[3], u[4]), vec3(u[5], u[6], u[7]), smoothstep(0.06, -0.06, length(to) - u[8]) * step(0.001, u[8]));
  }
  /* It hangs in pleats, like everything else here. */
  float sway = 0.06 * sin(p.y * 0.9 + t * 0.2) + 0.02 * sin(p.y * 2.3 - t * 0.3);
  float pleat = 0.62 * cos((p.x + sway) * 15.3 + 0.4) + 0.38 * cos((p.x + sway * 0.7) * 33.7 + 1.9);
  float d = slab(o, vec2(2.9 - u[16], u[13]), min(u[13], 0.17)), away = max(d, 0.0);
  float tube = smoothstep(0.035, -0.05, d), right = smoothstep(-2.9, 2.9, o.x);
  float core = tube * (0.84 + 0.3 * bell(o.y / (u[13] * 0.8)) + 0.2 * right * right + 0.05 * pleat);
  float reach = u[14] * (0.72 + 0.4 * right) * max(1.0 + 0.5 * pleat, 0.1);
  float halo = (1.0 - tube) * (0.25 * exp(-away / reach) + 0.16 * exp(-away / 0.06)) * (0.7 + 0.4 * right);
  float lit = u[12] * (core + halo) + u[15] * (0.5 + 0.2 * pleat + 0.4 * noise(p * 0.9 + vec2(0.0, -t * 0.3)));
  vec3 c = vec3(0.0024, 0.0023, 0.0024) * (1.0 + 0.5 * uv.y + 0.28 * pleat) + hue * lit;
  /* The middle of the lamp's nearly white. */
  c += vec3(1.0, 0.62, 0.22) * u[12] * tube * (0.05 + 0.1 * right * right) * bell(o.y / (u[13] * 0.55));
  return vec4(clamp(film(c, p), 0.0, 1.0), 1.0);
}
`;
