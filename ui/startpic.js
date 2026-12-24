// The picture behind the loading text: the start line as it looked when the game last started here (this car, this picture quality). index.html shows it
// at once, so the wait is the same picture that you then drive off in. The very first time: ui/start.webp.
export const START_KEY = 'peregrine.start';
// right after a frame was drawn, in the same turn (the browser clears the picture afterwards)
export function keepStart(canvas) {
  try {
    const w = Math.min(1280, canvas.width), c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * canvas.height / canvas.width);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    c.toBlob((b) => { if (!b) return; const r = new FileReader(); r.onload = () => { try { if (r.result.length < 7e5) localStorage.setItem(START_KEY, r.result); } catch { /* full or blocked: the ready made one */ } }; r.readAsDataURL(b); }, 'image/webp', 0.8);
  } catch { /* the ready made one, then */ }
}
export function dropStart() { try { localStorage.removeItem(START_KEY); } catch { /* blocked */ } }
