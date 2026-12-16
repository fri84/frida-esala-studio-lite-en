// Frida Esala Studio — outils de base du moteur (maths, easing, texte riche).
// © Frida Esala. Tous droits réservés. Voir LICENCE.md.

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const prog = (t, start, dur) => (dur <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / dur));

export const ease = {
  lin: k => k,
  outCubic: k => 1 - Math.pow(1 - k, 3),
  inCubic: k => k * k * k,
  inOutCubic: k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  outBack: k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  outElastic: k => (k === 0 || k === 1 ? k : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
  outExpo: k => (k === 1 ? 1 : 1 - Math.pow(2, -10 * k)),
};

// Bruit déterministe (même image à chaque rendu d'un même instant).
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise1(x) { const i = Math.floor(x), f = x - i; const u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; }

// Une "impulsion" qui monte vite puis retombe : pour les punchs caméra et les pops.
export function pulse(t, at, dur = 0.35) {
  if (t < at || t > at + dur) return 0;
  const k = (t - at) / dur;
  return Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k);
}

// ---------- Texte riche : *mot* = mot accentué ----------
export function parseRich(str) {
  const out = [];
  const raw = String(str ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return out;
  let em = false;
  for (const tok of raw.split(' ')) {
    const stars = (tok.match(/\*/g) || []).length;
    const w = tok.replace(/\*/g, '');
    const isEm = em || stars > 0;
    if (stars % 2) em = !em;
    if (!w) continue;
    // ponctuation isolée (« ? », « ! », « : ») : collée au mot précédent pour ne jamais rester seule
    if (/^[?!:;»…]+$/.test(w) && out.length) { out[out.length - 1].w += '\u00a0' + w; continue; }
    out.push({ w, em: isEm });
  }
  for (let i = out.length - 2; i >= 0; i--) if (/^[«]$/.test(out[i].w)) { out[i + 1].w = out[i].w + '\u00a0' + out[i + 1].w; out.splice(i, 1); }
  return out;
}

export function fontStr(f, size) {
  return `${f.style || 'normal'} ${f.weight || 400} ${Math.round(size)}px ${f.family}`;
}

// Coupe des mots en lignes pour une taille donnée.
export function wrapTokens(ctx, tokens, f, size, maxW, tracking = 0) {
  ctx.font = fontStr(f, size);
  const space = ctx.measureText(' ').width + tracking;
  const lines = [];
  let line = [], lw = 0;
  for (const tk of tokens) {
    const ww = ctx.measureText(f.upper ? tk.w.toUpperCase() : tk.w).width + tracking * tk.w.length;
    const add = line.length ? space + ww : ww;
    if (line.length && lw + add > maxW) { lines.push({ tokens: line, w: lw }); line = [tk]; lw = ww; }
    else { line.push(tk); lw += add; }
    tk._w = ww;
  }
  if (line.length) lines.push({ tokens: line, w: lw });
  const widest = Math.max(0, ...tokens.map(t => t._w));
  return { lines, space, widest };
}

// Trouve la plus grande taille qui tient dans la boîte.
export function fitText(ctx, tokens, f, box, maxSize, minSize = 28) {
  const lh = f.lineHeight || 1.08;
  for (let size = maxSize; size >= minSize; size -= 2) {
    const r = wrapTokens(ctx, tokens, f, size, box.w, f.tracking ? f.tracking * size : 0);
    const h = r.lines.length * size * lh;
    if (h <= box.h && r.widest <= box.w) return { size, ...r, h, lh };
  }
  const size = minSize;
  const r = wrapTokens(ctx, tokens, f, size, box.w, f.tracking ? f.tracking * size : 0);
  return { size, ...r, h: r.lines.length * size * lh, lh, overflow: true };
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
export function mix(h1, h2, k) {
  const a = hexToRgb(h1), b = hexToRgb(h2);
  const c = a.map((v, i) => Math.round(lerp(v, b[i], k)));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
