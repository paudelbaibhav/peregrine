// The picture behind the loading text: the start line as it looked when the game last started here (this car, this picture quality). index.html shows it
// at once, so the wait is the same picture that you then drive off in. The very first time: ui/start.webp.
export const START_KEY = 'peregrine.start2';
// right after a frame was drawn, in the same turn (the browser clears the picture afterwards)
export function keepStart(canvas) {
  try {
    const w = Math.min(1280, canvas.width), c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * canvas.height / canvas.width);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    c.toBlob((b) => { if (!b) return; const r = new FileReader(); r.onload = () => { try { if (r.result.length < 7e5) localStorage.setItem(START_KEY, r.result); } catch { /* full or blocked: the ready made one */ } }; r.readAsDataURL(b); }, 'image/webp', 0.8);
  } catch { /* the ready made one, then */ }
}
export function dropStart() { try { localStorage.removeItem(START_KEY); } catch { /* blocked */ } }
// Over the garage while another car is put together (main.js takeCar): the picture that was there, and what is coming. It is the loading screen again, so it goes the same way
export function carCover(canvas, title) {
  const el = document.createElement('div'), c = document.createElement('canvas'), box = document.createElement('div'), h = document.createElement('h1'), t = document.createElement('p'); el.id = 'loading'; el.className = 'car';
  c.width = Math.min(1600, canvas.width); c.height = Math.round(c.width * canvas.height / canvas.width) || 1; try { c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); } catch { /* a plain ground, then */ }
  box.className = 'start'; h.textContent = title; t.className = 'go'; t.id = 'loadtext'; t.textContent = 'On its way'; box.append(h, t); el.append(c, box); document.body.append(el);
  return { el, shown: new Promise((yes) => requestAnimationFrame(() => setTimeout(yes, 0))) };
}
