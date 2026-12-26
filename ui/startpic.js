// The picture behind the loading text: the start line as it looked when the game last started here (this car, this picture quality). index.html shows it
// at once, so the wait is the same picture that you then drive off in. The very first time: ui/start.webp.
export const START_KEY = 'peregrine.start2';
// Right after a frame was drawn, in the same turn (the browser clears the picture afterwards). what: whose start it is (car, quality): one that is kept already is left alone.
// The picture is asked for and fetched when the graphics card has it ready. Reading it at once made the page wait until the card had caught up with the whole start,
// in the first second of the drive (Dec 26)
export function keepStart(canvas, what, gl, blit = () => {}) {
  try {
    const of = `${what} ${canvas.width}x${canvas.height} ${Math.floor(Date.now() / 6048e5)}`; if (localStorage.getItem(START_KEY + '.of') === of && localStorage.getItem(START_KEY)) return;      // (once a week afresh)
    const W = canvas.width, H = canvas.height, buf = gl.createBuffer(); blit(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); let left = 1200;
    const look = () => { try {
      if (gl.isContextLost() || !--left) return; const s = gl.getSyncParameter(fence, gl.SYNC_STATUS); if (s !== gl.SIGNALED) { setTimeout(look, 50); return; }
      let d; try { d = new ImageData(W, H); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d.data); } finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(buf); gl.deleteSync(fence); }
      createImageBitmap(d, { imageOrientation: 'flipY', resizeWidth: Math.min(1280, W), resizeHeight: Math.round(Math.min(1280, W) * H / W), premultiplyAlpha: 'none' }).then((pic) => {
        const c = document.createElement('canvas'); c.width = pic.width; c.height = pic.height; const g = c.getContext('2d', { alpha: false }); g.drawImage(pic, 0, 0);
        c.toBlob((b) => { if (!b) return; const r = new FileReader(); r.onload = () => { try { if (r.result.length < 7e5) { localStorage.setItem(START_KEY, r.result); localStorage.setItem(START_KEY + '.of', of); } } catch { /* full or blocked: the ready made one */ } }; r.readAsDataURL(b); }, 'image/webp', 0.8);
      }).catch(() => {});
    } catch { /* the ready made one, then */ } };
    setTimeout(look, 50);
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
