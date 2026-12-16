// Frida Esala Studio — formats 31 à 52, tirés des formats faceless viraux (TikTok, 1 M+ de vues).
// © Frida Esala. Tous droits réservés. Voir LICENCE.md.
import { clamp, lerp, ease, pulse, fontStr, rgba, roundRect, noise1, hash } from './core.js';
import { legendeMots, carteSimple, pastilleSimple, grain, vignette, F } from './themes.js';

function scan(c, a = 0.07, st = 5) { const g = c.g; g.save(); g.globalAlpha = a; g.fillStyle = '#000'; for (let y = 0; y < c.H; y += st) g.fillRect(0, y, c.W, 2); g.restore(); }
function stick(g, x, y, s, t, col = '#1B1B1B', pose = 0) {
  // bonhomme bâton animé (original)
  g.save(); g.strokeStyle = col; g.lineWidth = s * 0.09; g.lineCap = 'round'; g.lineJoin = 'round';
  const sw = Math.sin(t * 6 + pose) * 0.5;
  g.beginPath(); g.arc(x, y - s * 1.55, s * 0.28, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x, y - s * 1.27); g.lineTo(x, y - s * 0.55); g.stroke();
  g.beginPath(); g.moveTo(x, y - s * 1.1); g.lineTo(x - s * 0.45, y - s * (0.75 + 0.25 * sw)); g.moveTo(x, y - s * 1.1); g.lineTo(x + s * 0.45, y - s * (0.75 - 0.25 * sw)); g.stroke();
  g.beginPath(); g.moveTo(x, y - s * 0.55); g.lineTo(x - s * 0.3 * (1 + sw * 0.4), y); g.moveTo(x, y - s * 0.55); g.lineTo(x + s * 0.3 * (1 - sw * 0.4), y); g.stroke();
  g.restore();
}
function mascotte(g, x, y, r, t, col, eyeCol = '#1B1B1B', mood = 0) {
  // petite boule-mascotte (originale) : corps, yeux qui clignent, bouche
  const bounce = Math.abs(Math.sin(t * 3)) * r * 0.08;
  g.save(); g.translate(x, y - bounce);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(0, r * 1.05 + bounce, r * 0.8, r * 0.16, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, r, r * (0.95 + 0.04 * Math.sin(t * 6)), 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.45, r * 0.25, r * 0.15, -0.5, 0, Math.PI * 2); g.fill();
  const blink = (t % 3.2) < 0.12 ? 0.1 : 1;
  g.fillStyle = '#FFFFFF'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.32, -r * 0.1, r * 0.2, r * 0.24 * blink, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = eyeCol; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.32 + r * 0.04, -r * 0.06, r * 0.1, r * 0.12 * blink, 0, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = eyeCol; g.lineWidth = r * 0.07; g.lineCap = 'round'; g.beginPath();
  const talk = Math.abs(Math.sin(t * 11)) * r * 0.1;
  if (mood > 0) { g.arc(0, r * 0.25, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  else { g.fillStyle = eyeCol; g.beginPath(); g.ellipse(0, r * 0.38, r * 0.14, r * 0.05 + talk, 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
// zones : contenu en haut, animation « satisfaisante » en bas (format viral des faits + vidéo hypnotique)
function zonesHaut(Z, FR) {
  if (FR.W > FR.H) return Z;
  const z = { ...Z };
  z.contenu = { x: Z.contenu.x, y: Z.contenu.y - 20, w: Z.contenu.w, h: Math.round(FR.H * 0.36) };
  z.legendes = { ...Z.legendes, y: Math.round(FR.H * 0.5), h: 160 };
  return z;
}

export const THEMES3 = {
  // 31. MYSTÈRE DOCUMENTAIRE — type « Le saviez-vous, sur l'Everest… » (32 M de vues)
  mystere: {
    nom: "Mystery documentary", ideal: "Unsettling places and facts, “Did you know”, unsolved cases. Viral format: 10 to 32 M views.",
    polices: { titre: F('Archivo Black', 400, { upper: true, lineHeight: 1.04 }), citation: F('DM Serif Display', 400, { style: 'italic' }), texte: F('Inter', 600), legende: F('Archivo Black', 400, { upper: true }), chiffre: F('Archivo Black', 400) },
    palette: { bg: '#07090D', fg: '#F2F2F2', accent: '#FF3B30', accent2: '#9FB4C7', muted: '#8C96A3', surAccent: '#FFFFFF', carte: 'rgba(255,255,255,0.06)', carteFg: '#F2F2F2' },
    texte: { ombre: 'rgba(0,0,0,0.9)', ombreFlou: 20, ombreY: 4 }, rayon: 6, transition: 'zoom',
    fond(c) {
      const g = c.g; const grd = g.createLinearGradient(0, 0, 0, c.H); grd.addColorStop(0, '#1A2230'); grd.addColorStop(1, '#05070A'); g.fillStyle = grd; g.fillRect(0, 0, c.W, c.H);
      // montagne enneigée stylisée qui avance lentement (effet documentaire)
      const z = 1 + c.local * 0.015; g.save(); g.translate(c.W / 2, c.H * 0.75); g.scale(z, z); g.translate(-c.W / 2, -c.H * 0.75);
      const dy = c.H * 0.24; g.translate(0, dy); g.fillStyle = '#2B3646'; g.beginPath(); g.moveTo(-100, c.H); g.lineTo(c.W * 0.25, c.H * 0.55); g.lineTo(c.W * 0.5, c.H * 0.38); g.lineTo(c.W * 0.72, c.H * 0.52); g.lineTo(c.W + 100, c.H * 0.6); g.lineTo(c.W + 100, c.H); g.closePath(); g.fill();
      g.fillStyle = '#C9D4E0'; g.beginPath(); g.moveTo(c.W * 0.5, c.H * 0.38); g.lineTo(c.W * 0.42, c.H * 0.47); g.lineTo(c.W * 0.47, c.H * 0.45); g.lineTo(c.W * 0.5, c.H * 0.49); g.lineTo(c.W * 0.55, c.H * 0.45); g.lineTo(c.W * 0.6, c.H * 0.46); g.closePath(); g.fill();
      g.restore();
      // neige / brume
      for (let i = 0; i < 140; i++) { const x = (hash(i) * c.W + c.t * 30 * (0.5 + hash(i + 3))) % c.W, y = (hash(i + 9) * c.H + c.t * 90 * (0.5 + hash(i + 5))) % c.H; g.fillStyle = `rgba(255,255,255,${0.15 + hash(i) * 0.35})`; g.fillRect(x, y, 3, 3); }
      const fog = g.createLinearGradient(0, c.H * 0.4, 0, c.H); fog.addColorStop(0, 'rgba(10,14,20,0)'); fog.addColorStop(1, 'rgba(10,14,20,0.85)'); g.fillStyle = fog; g.fillRect(0, 0, c.W, c.H);
    },
    carte: carteSimple({ rayon: 6, trait: 2, traitCouleur: 'rgba(255,255,255,0.4)' }),
    pastille: pastilleSimple({ rayon: 4 }),
    legende(c, ch, box) { legendeMots(c, ch, box, { couleur: '#FFFFFF', actif: '#FF3B30', contour: '#000000', taille: 78 }); },
    texture(c) { grain(c, 0.06); vignette(c, 0.6); },
  },

  // 32. ÉNIGME — devinette effrayante sur fond sombre (9,6 M)
  tupreferes: {
    sansLegendes: true,
    nom: "Would you rather?", ideal: "A or B choices, “this or that”, debates: people answer in the comments. Viral format: ~20 M views.",
    polices: { titre: F('Archivo Black', 400, { upper: true, lineHeight: 1.02 }), citation: F('Archivo Black', 400), texte: F('Archivo Black', 400), legende: F('Archivo Black', 400, { upper: true }), chiffre: F('Archivo Black', 400) },
    palette: { bg: '#E63946', fg: '#FFFFFF', accent: '#FFD60A', accent2: '#1D4ED8', muted: '#FFE5E7', surAccent: '#111111', carte: 'rgba(0,0,0,0.18)', carteFg: '#FFFFFF' },
    texte: { contour: '#111111', contourLargeur: 0.14 }, rayon: 24, transition: 'flash',
    fond(c) {
      const g = c.g; const v = c.W > c.H;
      g.fillStyle = '#E63946'; v ? g.fillRect(0, 0, c.W / 2, c.H) : g.fillRect(0, 0, c.W, c.H / 2);
      g.fillStyle = '#1D4ED8'; v ? g.fillRect(c.W / 2, 0, c.W / 2, c.H) : g.fillRect(0, c.H / 2, c.W, c.H / 2);
      const k = 1 + 0.08 * Math.sin(c.t * 5); const cx = c.W / 2, cy = c.H / 2;
      g.save(); g.translate(cx, cy); g.scale(k, k); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, 90, 0, Math.PI * 2); g.fill(); g.lineWidth = 10; g.strokeStyle = '#111'; g.stroke();
      g.fillStyle = '#111'; g.font = fontStr({ family: '"Archivo Black"', weight: 400 }, 64); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.lang === 'en' ? 'OR' : 'OU', 0, 4); g.restore();
    },
    carte: carteSimple({ rayon: 24 }),
    pastille: pastilleSimple({ trait: 4, traitCouleur: '#111' }),
    legende(c, ch, box) { legendeMots(c, ch, box, { couleur: '#FFFFFF', actif: '#FFD60A', contour: '#111', taille: 72 }); },
  },

  // 41. DISCIPLINE — motivation sombre et or (9 à 19 M)
};
