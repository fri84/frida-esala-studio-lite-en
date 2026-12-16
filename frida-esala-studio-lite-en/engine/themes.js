// Frida Esala Studio — les formats visuels (thèmes).
// Un thème = polices + couleurs + fond animé + cartes + style de sous-titres + texture + transition.
// © Frida Esala. Tous droits réservés. Voir LICENCE.md.
import { clamp, lerp, ease, pulse, fontStr, rgba, roundRect, noise1, hash, mix } from './core.js';

// ---------- styles de sous-titres partagés ----------
function legendeMots(c, chunk, box, style) {
  const g = c.g, P = c.P;
  const f = c.font('legende');
  let size = c.W > c.H ? 64 : (style.taille || 74);
  const words = chunk.mots.map(m => ({ ...m, aff: (f.upper ? m.t.toUpperCase() : m.t) }));
  let space, ws, lines;
  for (;;) {
    g.font = fontStr(f, size);
    space = g.measureText(' ').width;
    ws = words.map(w => g.measureText(w.aff).width);
    lines = [[0, words.length]];
    const total = ws.reduce((a, b) => a + b, 0) + space * (words.length - 1);
    if (total > box.w - 56 && words.length > 1) { const h = Math.ceil(words.length / 2); lines = [[0, h], [h, words.length]]; }
    const widest = Math.max(...lines.map(([a, b]) => ws.slice(a, b).reduce((x, y) => x + y, 0) + space * (b - a - 1)));
    if (widest <= box.w - 56 || size <= 30) break;
    size -= 4;
  }
  const lh = size * 1.18;
  const k = ease.outBack(clamp((c.t - chunk.s + 0.02) / 0.16));
  const cy0 = box.y + box.h / 2 - (lines.length * lh) / 2;
  g.save();
  const scx = c.W / 2, scy = box.y + box.h / 2;
  g.translate(scx, scy); g.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k); g.translate(-scx, -scy);
  lines.forEach(([a, b], li) => {
    const lw = ws.slice(a, b).reduce((x, y) => x + y, 0) + space * (b - a - 1);
    let x = c.W / 2 - lw / 2;
    const y = cy0 + li * lh;
    if (style.fond) {
      g.fillStyle = style.fond; roundRect(g, x - 28, y - 6, lw + 56, lh + 4, style.rayon ?? 22); g.fill();
    }
    c.box(x - 28, y, lw + 56, lh, 'legende');
    for (let i = a; i < b; i++) {
      const w = words[i];
      const actif = c.t >= w.s - 0.03 && c.t < (words[i + 1] ? words[i + 1].s - 0.03 : chunk.e + 0.12);
      const dit = c.t >= w.s - 0.03;
      if (actif && style.boiteActive) {
        g.fillStyle = style.boiteActive; roundRect(g, x - 12, y + 2, ws[i] + 24, lh - 8, 14); g.fill();
      }
      g.textAlign = 'left'; g.textBaseline = 'top';
      const col = actif ? (style.actif || P.accent) : (w.emph ? (style.emph || P.accent) : (style.couleur || P.fg));
      g.save();
      if (actif) { const p = 1 + 0.08 * Math.sin(Math.PI * clamp((c.t - w.s) / 0.2)); const cx = x + ws[i] / 2, cy = y + lh / 2; g.translate(cx, cy); g.scale(p, p); g.translate(-cx, -cy); }
      g.globalAlpha = style.attenue && !dit ? 0.45 : 1;
      if (style.glow) { g.shadowColor = col; g.shadowBlur = 24; }
      if (style.contour && !(actif && style.boiteActive)) { g.lineJoin = 'round'; g.lineWidth = size * 0.13; g.strokeStyle = style.contour; g.strokeText(w.aff, x, y + size * 0.06); g.shadowColor = 'transparent'; }
      g.fillStyle = col; g.fillText(w.aff, x, y + size * 0.06);
      g.restore();
      x += ws[i] + space;
    }
  });
  g.restore();
}

function carteSimple(opt) {
  return (c, x, y, w, h, o = {}) => {
    const g = c.g, P = c.P;
    g.save();
    if (opt.ombre) { g.shadowColor = opt.ombre; g.shadowBlur = opt.ombreFlou ?? 30; g.shadowOffsetY = opt.ombreY ?? 12; g.shadowOffsetX = opt.ombreX ?? 0; }
    g.fillStyle = o.accent ? P.accent : (P.carte || rgba(P.fg, 0.08));
    roundRect(g, x, y, w, h, opt.rayon ?? 28); g.fill();
    g.shadowColor = 'transparent';
    if (opt.trait) { g.lineWidth = opt.trait; g.strokeStyle = o.accent ? P.accent : (opt.traitCouleur || P.fg); g.stroke(); }
    if (opt.glow) { g.shadowColor = o.accent ? P.accent : (P.accent2 || P.accent); g.shadowBlur = 26; g.lineWidth = 3; g.strokeStyle = o.accent ? P.accent : (P.accent2 || P.accent); g.stroke(); }
    g.restore();
  };
}
function pastilleSimple(opt = {}) {
  return (c, x, y, w, h, o = {}) => {
    const g = c.g; g.save();
    g.fillStyle = c.P.accent;
    if (opt.glow) { g.shadowColor = c.P.accent; g.shadowBlur = 30; }
    roundRect(g, x, y, w, h, o.rond ? Math.min(w, h) / 2 : (opt.rayon ?? h / 2)); g.fill();
    if (opt.trait) { g.shadowColor = 'transparent'; g.lineWidth = opt.trait; g.strokeStyle = opt.traitCouleur || '#000'; g.stroke(); }
    g.restore();
  };
}
function grain(c, a = 0.05) {
  const g = c.g, n = 260;
  g.save();
  const seed = Math.floor(c.t * 24);
  for (let i = 0; i < n; i++) {
    const x = hash(i + seed * 13.1) * c.W, y = hash(i * 1.7 + seed * 7.7) * c.H;
    g.fillStyle = hash(i + seed) > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    g.fillRect(x, y, 3, 3);
  }
  g.restore();
}
function vignette(c, a = 0.35) {
  const g = c.g;
  const r = g.createRadialGradient(c.W / 2, c.H / 2, Math.min(c.W, c.H) * 0.35, c.W / 2, c.H / 2, Math.max(c.W, c.H) * 0.75);
  r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, `rgba(0,0,0,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, c.W, c.H);
}

const F = (family, weight = 400, extra = {}) => ({ family: `"${family}"`, weight, ...extra });

// ---------------------------------------------------------------
export const THEMES = {
  // 1. LUXE ÉDITORIAL — crème, marbre, or et noir (signature Frida Esala)
  impact: {
    nom: "Impact", ideal: "Shocking facts, quick tips, bold statements, express lists, any topic without images.",
    polices: { titre: F('Anton', 400, { upper: true, lineHeight: 1.0 }), citation: F('Anton', 400, { upper: true }), texte: F('Inter', 800), legende: F('Anton', 400, { upper: true }), chiffre: F('Anton', 400) },
    palette: { bg: '#111111', fg: '#FFFFFF', accent: '#FFE14D', accent2: '#FF3B5C', muted: '#BBBBBB', surAccent: '#111111', carte: '#1E1E1E', carteFg: '#FFFFFF' },
    texte: { ombre: 'rgba(0,0,0,0.35)', ombreY: 8 },
    rayon: 18,
    transition: 'whip',
    fond(c) {
      const g = c.g;
      const sets = [['#111111', '#FFFFFF', '#FFE14D'], ['#FFE14D', '#111111', '#FF3B5C'], ['#FF3B5C', '#FFFFFF', '#111111'], ['#F2F2F2', '#111111', '#FF3B5C'], ['#2B59FF', '#FFFFFF', '#FFE14D']];
      const s = sets[c.variant % sets.length];
      c.P = { ...c.P, bg: s[0], fg: s[1], accent: s[2], surAccent: s[0], carte: rgba(s[1], 0.1), carteFg: s[1] };
      g.fillStyle = s[0]; g.fillRect(0, 0, c.W, c.H);
      // bandes diagonales qui défilent
      g.save(); g.globalAlpha = 0.07; g.fillStyle = s[1];
      const off = (c.t * 120) % 160;
      g.translate(c.W / 2, c.H / 2); g.rotate(-0.35);
      for (let x = -c.H * 1.2 + off; x < c.H * 1.2; x += 160) g.fillRect(x, -c.H, 50, c.H * 2);
      g.restore();
    },
    carte: carteSimple({ rayon: 18 }),
    pastille: pastilleSimple({ rayon: 10 }),
    legende(c, ch, box) { legendeMots(c, ch, box, { couleur: '#FFFFFF', actif: '#FFE14D', contour: '#000000', taille: 84 }); },
    texture(c) { grain(c, 0.03); },
  },

  // 3. NÉON NUIT
  carnet: {
    nom: "Notebook", ideal: "Tips, studying, lists, methods, everyday life, humour.",
    polices: { titre: F('Caveat', 700, { lineHeight: 1.0 }), citation: F('Caveat', 700), texte: F('Caveat', 600, { lineHeight: 1.05 }), legende: F('Inter', 800), chiffre: F('Caveat', 700) },
    palette: { bg: '#FBF8F0', fg: '#1F2A44', accent: '#E8453C', accent2: '#2F6FD6', muted: '#6B7280', surAccent: '#FFFFFF', carte: 'rgba(255,230,90,0.55)', carteFg: '#1F2A44', bulleMoi: '#2F6FD6', bulleEux: 'rgba(31,42,68,0.08)' },
    texte: { surligne: 'rgba(255,226,74,0.75)' },
    rayon: 4,
    transition: 'monte',
    fond(c) {
      const g = c.g, P = c.P;
      g.fillStyle = P.bg; g.fillRect(0, 0, c.W, c.H);
      g.strokeStyle = 'rgba(47,111,214,0.22)'; g.lineWidth = 2;
      for (let y = 140; y < c.H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.W, y); g.stroke(); }
      g.strokeStyle = 'rgba(232,69,60,0.45)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(c.W > c.H ? 120 : 64, 0); g.lineTo(c.W > c.H ? 120 : 64, c.H); g.stroke();
      // trous de reliure
      g.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 180; y < c.H; y += 300) { g.beginPath(); g.arc(30, y, 14, 0, Math.PI * 2); g.fill(); }
    },
    carte(c, x, y, w, h, o = {}) {
      const g = c.g; g.save();
      const rot = (hash(o.i ?? 1) - 0.5) * 0.03;
      g.translate(x + w / 2, y + h / 2); g.rotate(rot); g.translate(-(x + w / 2), -(y + h / 2));
      g.shadowColor = 'rgba(0,0,0,0.12)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
      g.fillStyle = o.accent ? 'rgba(232,69,60,0.85)' : c.P.carte; g.fillRect(x, y, w, h);
      g.restore();
    },
    pastille: pastilleSimple({ rayon: 6 }),
    legende(c, ch, box) { legendeMots(c, ch, box, { couleur: '#1F2A44', actif: '#E8453C', fond: 'rgba(255,255,255,0.92)', rayon: 10, taille: 66 }); },
    texture(c) { grain(c, 0.02); },
  },

  // 5. CHIFFRES — data, graphiques, comparatifs
  messages: {
    nom: "Messages", ideal: "Stories, drama, humour, scams, dialogues, explanations told as a chat.",
    polices: { titre: F('Inter', 800, { lineHeight: 1.1 }), citation: F('Inter', 700), texte: F('Inter', 500), legende: F('Inter', 800), chiffre: F('Inter', 800) },
    palette: { bg: '#EEF0F5', fg: '#111827', accent: '#2F7BF6', accent2: '#8B5CF6', muted: '#6B7280', surAccent: '#FFFFFF', carte: '#FFFFFF', carteFg: '#111827', bulleMoi: '#2F7BF6', bulleEux: '#FFFFFF', bulleMoiFg: '#FFFFFF' },
    texte: {},
    rayon: 34,
    transition: 'monte',
    fond(c) {
      const g = c.g, P = c.P;
      const grd = g.createLinearGradient(0, 0, 0, c.H); grd.addColorStop(0, '#F4F6FA'); grd.addColorStop(1, '#E4E8F0');
      g.fillStyle = grd; g.fillRect(0, 0, c.W, c.H);
      g.fillStyle = 'rgba(17,24,39,0.04)';
      for (let i = 0; i < 18; i++) { const x = hash(i) * c.W, y = hash(i + 50) * c.H, r = 30 + hash(i + 9) * 90; g.beginPath(); g.arc(x, y + noise1(c.t * 0.3 + i) * 20, r, 0, Math.PI * 2); g.fill(); }
      void P;
    },
    carte: carteSimple({ rayon: 34, ombre: 'rgba(17,24,39,0.08)', ombreFlou: 30 }),
    pastille: pastilleSimple(),
    legende(c, ch, box) { legendeMots(c, ch, box, { couleur: '#111827', actif: '#2F7BF6', fond: 'rgba(255,255,255,0.95)', rayon: 26, taille: 64 }); },
  },

  // 7. CRAIE — tableau noir d'école
};

export const THEME_IDS = Object.keys(THEMES);
export { mix, lerp, pulse, legendeMots, carteSimple, pastilleSimple, grain, vignette, F };
