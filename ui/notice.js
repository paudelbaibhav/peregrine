// A small panel over the game with a few words and one or two buttons (Dec 23: "too heavy for this computer", "started lighter after a stop").
// go: with seconds, what happens by itself when they run out and nobody pressed anything
export function notice(title, words, buttons = [], { seconds = 0, go = null } = {}) {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);width:min(520px,90vw);background:#10161ef2;color:#fff;border-radius:12px;padding:18px 22px;font:14.5px/1.5 system-ui,sans-serif;z-index:21;box-sizing:border-box';
  const h = document.createElement('div'); h.style.cssText = 'font-weight:700;font-size:18px;margin-bottom:6px'; h.textContent = title;
  const w = document.createElement('div'); w.style.marginBottom = '12px'; w.textContent = words; let timer = 0; const shut = () => { clearInterval(timer); p.remove(); };
  const B = buttons.map(([label, f]) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = 'font:600 14px system-ui;padding:8px 16px;margin:0 10px 4px 0;border:0;border-radius:8px;cursor:pointer'; b.onclick = (e) => { e.stopPropagation(); shut(); if (f) f(); }; return b; });
  for (const t of ['pointerdown', 'click', 'mousemove']) p.addEventListener(t, (e) => e.stopPropagation());
  p.append(h, w, ...B); document.body.appendChild(p);
  if (seconds && go) { let left = seconds; const label = B[0] && B[0].textContent, tell = () => { if (B[0]) B[0].textContent = `${label} (${left})`; }; tell(); timer = setInterval(() => { if (--left <= 0) { shut(); go(); } else tell(); }, 1000); }
  return shut;
}
