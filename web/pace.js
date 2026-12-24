// How the desktop view picks its picture size from the pace of its frames.
// Menus and labels are page text, so they stay sharp at any size.
export const SLOWEST = 0.36;
const key = 'mechanic-scale';

/** The next scale, from the frames per second and the quickest frame in milliseconds. */
export function nextScale(scale, fps, quickest) {
  // Without a working GPU even the quickest frame is long, and clicks wait
  // behind the queue. Go straight to a size the machine can draw. A lone
  // hitch leaves quick frames around it and never gets here.
  if (quickest > 110) return Math.max(Math.min(scale, SLOWEST), scale * Math.sqrt(66 / quickest));
  if (fps < 34 && scale > 0.7) return Math.max(0.66, scale - 0.11);
  if (fps > 57 && scale < 0.995) return Math.min(1, scale + 0.055);
  return scale;
}
/** The size a slow machine settled on earlier in this visit, or full size. */
export function remembered() {
  try {
    return Math.min(1, Math.max(SLOWEST, Number(sessionStorage.getItem(key)) || 1));
  } catch {
    return 1;
  }
}
export function remember(scale) {
  try {
    if (scale < 0.66) sessionStorage.setItem(key, scale);
    else sessionStorage.removeItem(key);
  } catch {}
}
