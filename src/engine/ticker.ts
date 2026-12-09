/** One requestAnimationFrame loop for the whole page. */
type Cb = (dt: number, now: number) => void;
const subs = new Set<Cb>();
let raf = 0;
let last = 0;

function loop(now: number) {
  const dt = last ? (now - last) / 1000 : 1 / 60;
  last = now;
  subs.forEach((cb) => cb(dt, now));
  raf = subs.size ? requestAnimationFrame(loop) : 0;
}

export function tick(cb: Cb) {
  subs.add(cb);
  if (!raf) {
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  return () => {
    subs.delete(cb);
    if (!subs.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}
