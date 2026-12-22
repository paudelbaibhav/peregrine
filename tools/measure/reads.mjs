// the most texture reads one pixel of a shader can cost: loops counted, every branch taken
export function reads(src) {
  const fns = {}; const re = /\b(?:void|float|int|uint|bool|vec[234]|ivec[234]|mat[234]|\w+)\s+(\w+)\s*\(([^()]*)\)\s*\{/g; let m;
  while ((m = re.exec(src))) { if (['if', 'for', 'while', 'switch', 'else'].includes(m[1])) continue; let d = 1, i = re.lastIndex; while (d && i < src.length) { if (src[i] === '{') d++; else if (src[i] === '}') d--; i++; } (fns[m[1]] ||= []).push(src.slice(re.lastIndex, i - 1)); re.lastIndex = i; }
  const memo = {};
  const cost = (n) => { if (memo[n] != null) return memo[n]; memo[n] = 0; return (memo[n] = Math.max(...fns[n].map((b) => body(b)))); };
  function body(b) {
    let t = 0, i = 0;
    while (i < b.length) {
      const f = /\bfor\s*\(/g; f.lastIndex = i; const q = f.exec(b), end = q ? q.index : b.length; t += flat(b.slice(i, end)); if (!q) break;
      let d = 1, k = f.lastIndex; while (d) { if (b[k] === '(') d++; else if (b[k] === ')') d--; k++; } const head = b.slice(f.lastIndex, k - 1), n = /<=?\s*([\w.]+)/.exec(head.split(';')[1] || ''); const N = n && !isNaN(+n[1]) ? +n[1] + (/<=/.test(head) ? 1 : 0) - (+(/=\s*(-?\d+)/.exec(head)?.[1] || 0)) : 1;
      while (/\s/.test(b[k])) k++; let e = k; if (b[k] === '{') { d = 0; do { if (b[e] === '{') d++; else if (b[e] === '}') d--; e++; } while (d); t += N * body(b.slice(k + 1, e - 1)); } else { const inner = b.slice(k).match(/^for\b/); if (inner) { d = 0; let started = false; while (e < b.length) { if (b[e] === '{') { d++; started = true; } if (b[e] === '}') { d--; if (started && !d) { e++; break; } } if (b[e] === ';' && !started && !/for\s*\([^)]*$/.test(b.slice(k, e))) { e++; break; } e++; } } else { while (b[e] !== ';') e++; e++; } t += N * body(b.slice(k, e)); }
      i = e;
    }
    return t;
  }
  function flat(s) { let t = 0; for (const m of s.matchAll(/\b(\w+)\s*\(/g)) { if (/^(texture|texture2D|textureLod|textureGrad|texelFetch|textureCube|texture2DLodEXT|textureCubeLodEXT|textureProj)$/.test(m[1])) t++; else if (fns[m[1]] && m[1] !== 'main') t += cost(m[1]); } return t; }
  return fns.main ? body(fns.main[0]) : 0;
}
