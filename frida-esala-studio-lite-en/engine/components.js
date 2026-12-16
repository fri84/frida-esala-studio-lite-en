// Frida Esala Studio — les mises en page (composants) qu'une scène peut utiliser.
// Chaque composant reçoit `c` (contexte du beat) et les propriétés de la scène.
// © Frida Esala. Tous droits réservés. Voir LICENCE.md.
import { clamp, lerp, prog, ease, pulse, parseRich, fontStr, rgba, roundRect, noise1 } from './core.js';

const fmtNombre = (v, dec, lang, groupes = true) => Number(v).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: groupes });
// a year (counter starting from `depart`, between 1000 and 2200) is never written "1,968"
const estAnnee = p => p.groupes === false || (p.depart != null && Number(p.valeur) >= 1000 && Number(p.valeur) <= 2200 && !p.decimales);

const centre = (c, h) => c.zone.y + Math.max(0, (c.zone.h - h) / 2);

function idle(c, seed = 0, amp = 6) { return { x: noise1(c.t * 0.6 + seed) * amp, y: noise1(c.t * 0.5 + seed + 40) * amp }; }

function kicker(c, text, y) {
  if (!text) return y;
  const g = c.g, f = c.font('legende');
  const k = c.entreeBack(0, 0.4);
  const size = c.W > c.H ? 40 : 42;
  g.font = fontStr({ ...f, weight: 700 }, size);
  const label = f.upper === false ? text : text.toUpperCase();
  const w = g.measureText(label).width + size * 1.4, h = size * 1.7;
  const x = c.W / 2 - w / 2;
  g.save();
  g.translate(c.W / 2, y + h / 2); g.scale(k, k); g.translate(-c.W / 2, -(y + h / 2));
  c.theme.pastille(c, x, y, w, h);
  g.fillStyle = c.P.surAccent || c.P.bg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, c.W / 2, y + h / 2 + 2);
  g.restore();
  c.box(x, y, w, h);
  return y + h + 34;
}

const o2 = (c, i, p) => ((i === 1 && p.gagnant !== 'gauche') || (i === 0 && p.gagnant === 'gauche')) ? (c.P.surAccent || c.P.bg) : (c.P.carteFg || c.P.fg);

// ---------------------------------------------------------------
export const COMPONENTS = {
  // Gros titre d'accroche, mots qui apparaissent un à un.
  titre(c, p) {
    const z = c.zone;
    let y = z.y + 20;
    y = kicker(c, p.sur, y);
    if (p.emoji) {
      const k = c.entreeBack(0.05, 0.55), i = idle(c, 1, 10);
      const es = (c.W > c.H ? 170 : 220) * k * (1 + 0.1 * pulse(c.t, c.cue(0), 0.4));
      c.emoji(p.emoji, c.W / 2 + i.x, y + 120 + i.y, es);
      y += 260;
    }
    const sousH = p.sous ? 170 : 0;
    const box = { x: z.x, y, w: z.w, h: z.y + z.h - y - sousH };
    c.rich(p.texte, box, { role: 'titre', maxSize: p.taille || 150, reveal: (i) => prog(c.t, c.s + 0.08 + i * 0.07 * c.R.vit, 0.32) });
    if (p.sous) c.rich(p.sous, { x: z.x + 40, y: z.y + z.h - sousH + 20, w: z.w - 80, h: sousH - 30 }, { role: 'texte', maxSize: 58, anim: 'monte', reveal: () => c.entree(0.45, 0.4) });
  },

  // Les mots prononcés, en gros, au moment où ils sont dits (texte cinétique).
  mots(c, p) {
    const z = c.zone;
    const words = c.mots;
    if (!words.length) return;
    const groups = [];
    let cur = [];
    for (const m of words) {
      cur.push(m);
      if (m.emph || /[.!?,;:…]$/.test(m.t) || cur.length >= (p.parBloc || 3)) { groups.push(cur); cur = []; }
    }
    if (cur.length) groups.push(cur);
    let gi = 0;
    for (let i = 0; i < groups.length; i++) if (c.t >= groups[i][0].s - 0.05) gi = i;
    const grp = groups[gi];
    const tokens = grp.map(m => ({ w: m.t, em: m.emph }));
    const k = prog(c.t, grp[0].s - 0.05, 0.16 * c.R.vit);
    const hasEm = tokens.some(t => t.em);
    const bh = Math.min(z.h, hasEm ? 760 : 620);
    const box = { x: z.x, y: z.y + (z.h - bh) / 2 + 40, w: z.w, h: bh };
    const g = c.g;
    g.save();
    const sc = 0.7 + 0.3 * ease.outBack(k);
    g.translate(c.W / 2, box.y + box.h / 2); g.scale(sc, sc); g.translate(-c.W / 2, -(box.y + box.h / 2));
    g.globalAlpha = clamp(k * 3);
    c.rich(tokens, box, { role: 'titre', maxSize: p.taille || (hasEm ? 190 : 150), reveal: (i) => (c.t >= grp[i].s - 0.06 ? 1 : 0.0), anim: 'pop' });
    g.restore();
    if (p.emoji) { const i = idle(c, 3, 12); c.emoji(p.emoji, c.W / 2 + i.x, z.y + 90 + i.y, 160 * c.entreeBack(0, 0.5)); }
  },

  // Un chiffre qui défile jusqu'à sa valeur.
  chiffre(c, p) {
    const z = c.zone;
    let y = centre(c, (p.sur ? 110 : 0) + (p.emoji ? 210 : 0) + 380 + (p.label ? 200 : 0));
    y = kicker(c, p.sur, y);
    const t0 = c.cue(0) - 0.15, kd = Math.max(0.35, Math.min(1.0 * c.R.vit, (c.e - t0) * 0.6)), k = ease.outExpo(prog(c.t, t0, kd));
    const v = lerp(p.depart ?? 0, Number(p.valeur), k);
    const txt = `${p.prefixe || ''}${fmtNombre(v, p.decimales ?? 0, c.lang, !estAnnee(p))}${p.suffixe || ''}`;
    const land = pulse(c.t, t0 + kd, 0.45);
    const g = c.g;
    if (p.emoji) { const i = idle(c, 5, 8); c.emoji(p.emoji, c.W / 2 + i.x, y + 100 + i.y, 170 * c.entreeBack(0, 0.5)); y += 210; }
    const h = 380;
    g.save();
    const cy = y + h / 2;
    g.translate(c.W / 2, cy); g.scale(1 + 0.12 * land, 1 + 0.12 * land); g.translate(-c.W / 2, -cy);
    c.rich([{ w: txt, em: true }], { x: z.x, y, w: z.w, h }, { role: 'chiffre', maxSize: 300, minSize: 80, reveal: () => c.entree(0, 0.25), anim: 'fade', emphPulse: false });
    g.restore();
    if (p.label) c.rich(p.label, { x: z.x + 30, y: y + h + 10, w: z.w - 60, h: Math.min(220, Math.max(120, z.y + z.h - (y + h + 10))) }, { role: 'texte', maxSize: 78, valign: 'top', anim: 'monte', reveal: () => c.entree(0.35, 0.4) });
  },

  // Liste à puces / classement : chaque élément arrive sur un mot accentué.
  liste(c, p) {
    const z = c.zone, items = p.items || [];
    const n = items.length, gap = 28;
    const ihMax = n <= 3 ? 220 : n <= 5 ? 170 : 125;
    const th = p.titre ? 170 : 0;
    let y = centre(c, th + n * ihMax + gap * (n - 1));
    if (p.titre) { const r = c.rich(p.titre, { x: z.x, y, w: z.w, h: 150 }, { role: 'titre', maxSize: 104, valign: 'top', reveal: () => c.entree(0, 0.35), anim: 'monte' }); y += (r ? r.h : 120) + 40; }
    const ih = Math.min(ihMax, (z.y + z.h - y - gap * (n - 1)) / n);
    items.forEach((it, i) => {
      const t0 = c.etape(i, n) - 0.1;
      const k = ease.outBack(prog(c.t, t0, 0.42 * c.R.vit));
      if (k <= 0) return;
      const iy = y + i * (ih + gap);
      const dx = (1 - k) * (i % 2 ? 1 : -1) * 260;
      const g = c.g; g.save(); g.globalAlpha = clamp(k * 1.5); g.translate(dx, 0);
      c.carte(z.x, iy, z.w, ih, { i });
      const badge = p.numerote === false ? (p.puce || '✓') : String(p.inverse ? n - i : i + 1);
      const bs = ih * 0.62;
      c.theme.pastille(c, z.x + 24, iy + (ih - bs) / 2, bs, bs, { rond: true });
      g.font = fontStr({ ...c.font('titre'), weight: 800 }, bs * 0.55); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = c.P.surAccent || c.P.bg; g.fillText(badge, z.x + 24 + bs / 2, iy + ih / 2 + 2);
      c.rich(it, { x: z.x + 50 + bs, y: iy + 12, w: z.w - bs - 90, h: ih - 24 }, { role: 'texte', maxSize: 76, align: 'left', color: c.P.carteFg || c.P.fg, emphPulse: false });
      g.restore();
    });
  },

  // Deux colonnes face à face.
  comparaison(c, p) {
    const z = c.zone, g = c.g;
    const chMax = c.W > c.H ? 520 : 600;
    let y = centre(c, (p.titre ? 220 : 0) + chMax);
    if (p.titre) { const r = c.rich(p.titre, { x: z.x, y, w: z.w, h: 190 }, { role: 'titre', maxSize: 100, valign: 'top', reveal: () => c.entree(0, 0.35), anim: 'monte' }); y += (r ? r.h : 100) + 44; }
    const sides = [p.gauche || {}, p.droite || {}];
    const horiz = true;
    const gap = 40, cw = (z.w - gap) / 2, ch = Math.min(chMax, z.y + z.h - y);
    sides.forEach((sd, i) => {
      const k = ease.outBack(prog(c.t, c.etape(i, 2) - 0.1, 0.45 * c.R.vit));
      if (k <= 0) return;
      const x = z.x + i * (cw + gap);
      g.save(); g.globalAlpha = clamp(k * 1.5);
      g.translate(x + cw / 2, y + ch / 2); g.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); g.translate(-(x + cw / 2), -(y + ch / 2));
      c.carte(x, y, cw, ch, { i, accent: (i === 1 && p.gagnant !== 'gauche') || (i === 0 && p.gagnant === 'gauche') });
      let yy = y + 40;
      const surAcc = (i === 1 && p.gagnant !== 'gauche') || (i === 0 && p.gagnant === 'gauche');
      const acc = surAcc ? (c.P.surAccent || c.P.bg) : c.P.accent;
      const seul = !sd.emoji && sd.valeur == null;
      if (sd.emoji) { c.emoji(sd.emoji, x + cw / 2, yy + 80, 140); yy += 180; }
      if (sd.titre && seul) { c.rich(sd.titre, { x: x + 24, y: y + 30, w: cw - 48, h: ch - 60 }, { role: 'titre', maxSize: 96, color: o2(c, i, p), accent: acc, emphPulse: false }); }
      else if (sd.titre) { const r = c.rich(sd.titre, { x: x + 24, y: yy, w: cw - 48, h: sd.valeur == null ? y + ch - yy - 30 : 130 }, { role: 'texte', maxSize: sd.valeur == null ? 76 : 62, valign: 'top', color: o2(c, i, p), accent: acc, emphPulse: false }); yy += (r ? r.h : 60) + 24; }
      if (sd.valeur != null) { c.rich([{ w: String(sd.valeur), em: true }], { x: x + 20, y: yy, w: cw - 40, h: Math.min(220, y + ch - yy - 20) }, { role: 'chiffre', maxSize: 150, valign: 'top', emphPulse: false, accent: acc }); }
      g.restore();
    });
    if (horiz) {
      const k = ease.outBack(prog(c.t, c.etape(1, 2) + 0.1, 0.4));
      if (k > 0) {
        const r = 58 * k, cx = c.W / 2, cy = y + ch - 70;
        g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = c.P.accent; g.fill();
        g.lineWidth = 6; g.strokeStyle = c.P.bg; g.stroke();
        g.font = fontStr({ ...c.font('titre'), weight: 800 }, 44 * k); g.fillStyle = c.P.surAccent || c.P.bg; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(p.vs || 'VS', cx, cy + 3); g.restore();
      }
    }
  },

  // Barres horizontales qui poussent.
  barres(c, p) {
    const z = c.zone, g = c.g, d = p.donnees || [];
    const n = d.length, gap = 34;
    let y = centre(c, (p.titre ? 200 : 0) + n * 190 + gap * (n - 1));
    if (p.titre) { const r = c.rich(p.titre, { x: z.x, y, w: z.w, h: 180 }, { role: 'titre', maxSize: 96, valign: 'top', reveal: () => c.entree(0, 0.35), anim: 'monte' }); y += (r ? r.h : 100) + 50; }
    const max = Math.max(...d.map(x => Number(x.valeur)), 1);
    const rowH = Math.min(190, (z.y + z.h - y - gap * (n - 1)) / n);
    d.forEach((row, i) => {
      const t0 = c.etape(i, n) - 0.1;
      const k = ease.outCubic(prog(c.t, t0, 0.8 * c.R.vit));
      const ry = y + i * (rowH + gap);
      const a = clamp(prog(c.t, t0 - 0.1, 0.2));
      if (a <= 0) return;
      g.save(); g.globalAlpha = a;
      c.rich(row.label, { x: z.x, y: ry, w: z.w, h: rowH * 0.42 }, { role: 'texte', maxSize: 52, align: 'left', emphPulse: false });
      const by = ry + rowH * 0.48, bh = rowH * 0.48;
      const bw = (z.w - 300) * (Number(row.valeur) / max) * k;
      g.fillStyle = rgba(c.P.fg, 0.12); roundRect(g, z.x, by, z.w - 300, bh, bh / 2); g.fill();
      g.fillStyle = row.couleur || (i === (p.surligne ?? -1) ? c.P.accent2 || c.P.accent : c.P.accent);
      roundRect(g, z.x, by, Math.max(bh, bw), bh, bh / 2); g.fill();
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = c.P.fg;
      const val = fmtNombre(Number(row.valeur) * k, row.decimales ?? 0, c.lang) + (p.unite || '');
      let fsz = bh * 0.8; g.font = fontStr(c.font('chiffre'), fsz);
      const room = z.x + z.w - (z.x + Math.max(bh, bw) + 18);
      while (g.measureText(fmtNombre(Number(row.valeur), row.decimales ?? 0, c.lang) + (p.unite || '')).width > room && fsz > 20) { fsz -= 2; g.font = fontStr(c.font('chiffre'), fsz); }
      g.fillText(val, z.x + Math.max(bh, bw) + 18, by + bh / 2 + 2);
      c.box(z.x, by, Math.max(bh, bw) + 30 + g.measureText(val).width, bh);
      g.restore();
    });
  },

  // Citation.
  citation(c, p) {
    const z = c.zone, g = c.g;
    const k = c.entreeBack(0, 0.5);
    g.save(); g.globalAlpha = clamp(k); g.font = fontStr({ family: c.font('titre').family, weight: 700 }, 360);
    g.fillStyle = rgba(c.P.guillemet || c.P.accent, 0.9); g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText('“', z.x, z.y - 60); g.restore();
    const r = c.rich(p.texte, { x: z.x + 20, y: z.y + 170, w: z.w - 40, h: z.h - 340 }, { role: 'citation', maxSize: 104, reveal: (i, n) => prog(c.t, c.s + 0.1 + (i / n) * Math.min(1.6, c.dur * 0.6), 0.25), anim: 'monte' });
    if (p.auteur) c.rich('— ' + p.auteur, { x: z.x, y: (r ? r.y + r.h : z.y + z.h - 160) + 40, w: z.w, h: 90 }, { role: 'texte', maxSize: 50, valign: 'top', color: c.P.muted, reveal: () => c.entree(0.6, 0.4), anim: 'monte' });
  },

  // Conversation façon messagerie.
  chat(c, p) {
    const z = c.zone, g = c.g, msgs = p.messages || [];
    let y = z.y;
    if (p.titre) {
      const k = c.entree(0, 0.3);
      g.save(); g.globalAlpha = k;
      const f = c.font('texte');
      g.font = fontStr({ ...f, weight: 700 }, 46); g.fillStyle = c.P.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.beginPath(); g.arc(c.W / 2, y + 50, 46, 0, Math.PI * 2); g.fillStyle = c.P.accent2 || c.P.accent; g.fill();
      g.fillStyle = '#fff'; g.font = fontStr({ ...f, weight: 700 }, 44); g.fillText(p.titre.trim()[0].toUpperCase(), c.W / 2, y + 52);
      g.fillStyle = c.P.fg; g.font = fontStr({ ...f, weight: 700 }, 40); g.fillText(p.titre, c.W / 2, y + 135);
      g.restore(); y += 190;
    }
    const n = msgs.length;
    const shown = msgs.map((m, i) => ({ m, t0: c.etape(i, n) })).filter(o => c.t >= o.t0 - 0.35);
    // les messages poussent les anciens vers le haut
    const f = c.font('texte'), size = c.W > c.H ? 46 : 56, pad = 28, maxBW = z.w * 0.78;
    g.font = fontStr(f, size);
    const laid = shown.map(o => {
      const r = (function wrap(txt) {
        const words = txt.split(' '); const lines = []; let line = '';
        for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > maxBW - pad * 2 && line) { lines.push(line); line = w; } else line = test; }
        if (line) lines.push(line); return lines;
      })(o.m.texte.replace(/\*/g, ''));
      const bw = Math.min(maxBW, Math.max(...r.map(l => g.measureText(l).width)) + pad * 2);
      return { ...o, lines: r, bw, bh: r.length * size * 1.25 + pad * 1.4 };
    });
    const total = laid.reduce((a, o) => a + o.bh + 22, 0);
    const avail = z.y + z.h - y;
    let yy = y + Math.min(0, avail - total);
    for (const o of laid) {
      const typing = o.m.de !== 'moi' && c.t < o.t0;
      const k = ease.outBack(prog(c.t, typing ? o.t0 - 0.35 : o.t0, 0.3));
      const mine = o.m.de === 'moi';
      const bw = typing ? 150 : o.bw, bh = typing ? 90 : o.bh;
      const x = mine ? z.x + z.w - bw : z.x;
      if (yy + bh > y - 5) {
        g.save();
        g.translate(mine ? x + bw : x, yy + bh); g.scale(k, k); g.translate(-(mine ? x + bw : x), -(yy + bh));
        g.fillStyle = mine ? c.P.bulleMoi || c.P.accent : c.P.bulleEux || rgba(c.P.fg, 0.1);
        roundRect(g, x, yy, bw, bh, 38); g.fill();
        if (typing) {
          for (let d = 0; d < 3; d++) { g.beginPath(); g.arc(x + 45 + d * 30, yy + 45 - 8 * Math.max(0, Math.sin(c.t * 9 - d)), 9, 0, Math.PI * 2); g.fillStyle = rgba(c.P.fg, 0.5); g.fill(); }
        } else {
          g.font = fontStr(f, size); g.textAlign = 'left'; g.textBaseline = 'top';
          g.fillStyle = mine ? (c.P.bulleMoiFg || '#fff') : c.P.fg;
          o.lines.forEach((l, li) => g.fillText(l, x + pad, yy + pad * 0.7 + li * size * 1.25));
        }
        g.restore();
        c.box(x, yy, bw, bh);
      }
      yy += bh + 22;
    }
  },

  // Étapes reliées par une ligne.
  etapes(c, p) {
    const z = c.zone, g = c.g, st = p.etapes || [];
    const n = st.length;
    let y = centre(c, (p.titre ? 200 : 0) + n * Math.min(200, (z.h - 200) / n));
    if (p.titre) { const r = c.rich(p.titre, { x: z.x, y, w: z.w, h: 170 }, { role: 'titre', maxSize: 96, valign: 'top', reveal: () => c.entree(0, 0.35), anim: 'monte' }); y += (r ? r.h : 100) + 50; }
    const rowH = Math.min(200, (z.y + z.h - y) / n), lx = z.x + 60;
    const last = c.etape(n - 1, n);
    const kLine = prog(c.t, c.etape(0, n), Math.max(0.3, last - c.etape(0, n)) + 0.2);
    g.save(); g.strokeStyle = rgba(c.P.fg, 0.25); g.lineWidth = 8; g.beginPath(); g.moveTo(lx, y + rowH / 2); g.lineTo(lx, y + rowH * (n - 0.5)); g.stroke();
    g.strokeStyle = c.P.accent; g.beginPath(); g.moveTo(lx, y + rowH / 2); g.lineTo(lx, y + rowH / 2 + rowH * (n - 1) * kLine); g.stroke(); g.restore();
    st.forEach((s, i) => {
      const k = ease.outBack(prog(c.t, c.etape(i, n) - 0.08, 0.4 * c.R.vit));
      const cy = y + rowH * (i + 0.5);
      g.save(); g.beginPath(); g.arc(lx, cy, 34 * Math.max(0.35, k), 0, Math.PI * 2); g.fillStyle = k > 0.05 ? c.P.accent : rgba(c.P.fg, 0.3); g.fill();
      if (k > 0.3) { g.font = fontStr({ ...c.font('titre'), weight: 800 }, 34); g.fillStyle = c.P.surAccent || c.P.bg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), lx, cy + 2); }
      g.restore();
      if (k > 0) { g.save(); g.globalAlpha = clamp(k * 1.4); g.translate((1 - k) * 80, 0); c.rich(s, { x: lx + 70, y: cy - rowH * 0.42, w: z.x + z.w - lx - 70, h: rowH * 0.84 }, { role: 'texte', maxSize: 74, align: 'left', emphPulse: false }); g.restore(); }
    });
  },

  // Quiz : la bonne réponse s'allume à la fin.
  question(c, p) {
    const z = c.zone, g = c.g, ch = p.choix || [];
    let y = centre(c, 260 + ch.length * 176);
    const r = c.rich(p.texte, { x: z.x, y, w: z.w, h: 260 }, { role: 'titre', maxSize: 100, valign: 'top', reveal: (i) => prog(c.t, c.s + 0.05 + i * 0.05, 0.3) });
    y += (r ? r.h : 200) + 50;
    const n = ch.length, gap = 26, ih = Math.min(150, (z.y + z.h - y - gap * (n - 1)) / n);
    const tReveal = p.revele != null ? c.s + p.revele : c.e - Math.min(0.9, c.dur * 0.3);
    const lettres = 'ABCD';
    ch.forEach((txt, i) => {
      const k = ease.outBack(prog(c.t, c.etape(i, n + 1) - 0.1, 0.38));
      if (k <= 0) return;
      const iy = y + i * (ih + gap), good = i === p.bonne && c.t >= tReveal;
      const bad = p.bonne != null && i !== p.bonne && c.t >= tReveal;
      g.save(); g.globalAlpha = clamp(k * 1.5) * (bad ? 0.45 : 1); g.translate((1 - k) * 200, 0);
      const pz = good ? 1 + 0.06 * pulse(c.t, tReveal, 0.4) : 1;
      g.translate(z.x + z.w / 2, iy + ih / 2); g.scale(pz, pz); g.translate(-(z.x + z.w / 2), -(iy + ih / 2));
      c.carte(z.x, iy, z.w, ih, { i, accent: good });
      g.font = fontStr({ ...c.font('titre'), weight: 800 }, ih * 0.42); g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = good ? (c.P.surAccent || c.P.bg) : c.P.accent; g.fillText(lettres[i] || '•', z.x + 34, iy + ih / 2 + 2);
      c.rich(txt, { x: z.x + 110, y: iy + 10, w: z.w - 140, h: ih - 20 }, { role: 'texte', maxSize: 60, align: 'left', color: good ? (c.P.surAccent || c.P.bg) : (c.P.carteFg || c.P.fg), emphPulse: false });
      g.restore();
    });
  },

  // Image fournie par l'utilisatrice (dans le dossier du projet), avec effet Ken Burns.
  image(c, p) {
    const z = c.zone, g = c.g;
    const img = c.images?.[p.src];
    const k = c.entree(0, 0.45);
    const hasTxt = !!p.texte;
    const ih = hasTxt ? z.h * 0.68 : z.h;
    g.save(); g.globalAlpha = k;
    roundRect(g, z.x, z.y, z.w, ih, c.theme.rayon ?? 36); g.save(); g.clip();
    if (img) {
      const zoom = 1.05 + 0.12 * prog(c.t, c.s, c.dur);
      const sc = Math.max(z.w / img.width, ih / img.height) * zoom;
      const pan = (p.effet === 'pan' ? (prog(c.t, c.s, c.dur) - 0.5) * 80 : 0);
      g.drawImage(img, z.x + z.w / 2 - img.width * sc / 2 + pan, z.y + ih / 2 - img.height * sc / 2, img.width * sc, img.height * sc);
    } else { g.fillStyle = rgba(c.P.fg, 0.1); g.fillRect(z.x, z.y, z.w, ih); }
    g.restore();
    g.lineWidth = 6; g.strokeStyle = c.P.accent; roundRect(g, z.x, z.y, z.w, ih, c.theme.rayon ?? 36); g.stroke();
    g.restore();
    if (hasTxt) c.rich(p.texte, { x: z.x, y: z.y + ih + 30, w: z.w, h: z.h - ih - 30 }, { role: 'titre', maxSize: 96, reveal: (i) => prog(c.t, c.s + 0.2 + i * 0.06, 0.3) });
  },

  // Jauge circulaire en pourcentage.
  jauge(c, p) {
    const z = c.zone, g = c.g;
    const R0 = Math.min(z.w, z.h) * 0.3;
    let y = centre(c, (p.sur ? 110 : 0) + R0 * 2 + 60 + (p.texte ? 200 : 0));
    y = kicker(c, p.sur, y);
    const cx = c.W / 2, cy = y + R0 + 30;
    const k = ease.outCubic(prog(c.t, c.cue(0) - 0.15, Math.max(0.35, Math.min(1.1 * c.R.vit, (c.e - c.cue(0)) * 0.6))));
    const v = Number(p.valeur) * k;
    g.save(); g.lineCap = 'round'; g.lineWidth = R0 * 0.2;
    g.strokeStyle = rgba(c.P.fg, 0.14); g.beginPath(); g.arc(cx, cy, R0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = c.P.accent; g.beginPath(); g.arc(cx, cy, R0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (v / 100)); g.stroke();
    g.restore();
    c.rich([{ w: fmtNombre(v, 0, c.lang) + (c.lang === 'en' ? '%' : ' %'), em: true }], { x: cx - R0 * 0.75, y: cy - R0 * 0.45, w: R0 * 1.5, h: R0 * 0.9 }, { role: 'chiffre', maxSize: 190, emphPulse: false, anim: 'fade' });
    if (p.texte) c.rich(p.texte, { x: z.x, y: cy + R0 + 50, w: z.w, h: Math.min(220, z.y + z.h - (cy + R0 + 50)) }, { role: 'titre', maxSize: 84, valign: 'top', anim: 'monte', reveal: () => c.entree(0.4, 0.4) });
  },

  // Un gros émoji héros + une phrase.
  emoji(c, p) {
    const z = c.zone, i = idle(c, 7, 14);
    const k = c.entreeBack(0, 0.55);
    const bounce = pulse(c.t, c.cue(0), 0.45);
    c.emoji(p.emoji || '✨', c.W / 2 + i.x, z.y + z.h * 0.3 + i.y - bounce * 40, (c.W > c.H ? 300 : 380) * k, { rot: noise1(c.t * 0.7) * 0.08 });
    if (p.texte) c.rich(p.texte, { x: z.x, y: z.y + z.h * 0.58, w: z.w, h: z.h * 0.42 }, { role: 'titre', maxSize: 120, reveal: (j) => prog(c.t, c.s + 0.15 + j * 0.07, 0.3) });
  },

  // « Tu préfères ? » : choix A en haut, choix B en bas, pourcentages révélés à la fin du beat.
  choix(c, p) {
    const g = c.g, v = c.W > c.H;
    const opts = [p.a || {}, p.b || {}];
    const tRev = c.e - Math.min(0.9, c.dur * 0.3);
    opts.forEach((o, i) => {
      const k = ease.outBack(prog(c.t, c.etape(i, 2) - 0.15, 0.45 * c.R.vit));
      if (k <= 0) return;
      const box = v ? { x: i * c.W / 2 + 60, y: 120, w: c.W / 2 - 120, h: c.H - 240 } : (i ? { x: 150, y: c.H / 2 + 120, w: c.W - 300, h: 340 } : { x: 90, y: 250, w: c.W - 180, h: 560 });
      g.save(); g.globalAlpha = clamp(k * 1.4);
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      g.translate(cx, cy); g.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k); g.translate(-cx, -cy);
      const rev = o.pourcent != null && c.t >= tRev;
      if (o.emoji && !rev) c.emoji(o.emoji, cx, box.y + box.h * 0.28, Math.min(220, box.h * 0.42));
      c.rich(o.texte || '', { x: box.x, y: box.y + box.h * (o.emoji ? 0.52 : 0.1), w: box.w, h: box.h * (o.emoji ? 0.46 : 0.8) }, { role: 'titre', maxSize: 100, emphPulse: false });
      if (o.pourcent != null && c.t >= tRev) {
        const kk = ease.outCubic(prog(c.t, tRev, 0.5)); const val = Math.round(o.pourcent * kk) + (c.lang === 'en' ? '%' : ' %');
        g.textAlign = 'center'; g.textBaseline = 'middle';
        const py = box.y + box.h * 0.28; g.font = fontStr(c.font('chiffre'), Math.min(150, box.h * 0.4));
        g.lineWidth = 14; g.strokeStyle = '#111'; g.strokeText(val, cx, py); g.fillStyle = c.P.accent; g.fillText(val, cx, py);
      }
      g.restore();
    });
  },

  // Écran de fin : appel à l'action + pseudo.
  cta(c, p) {
    const z = c.zone, g = c.g;
    let y = centre(c, (p.emoji ? 260 : 0) + 330 + 260);
    if (p.emoji) { const i = idle(c, 9, 10); c.emoji(p.emoji, c.W / 2 + i.x, y + 110 + i.y, 220 * c.entreeBack(0, 0.5)); y += 260; }
    const r = c.rich(p.texte || c.marque.cta || 'Follow for more', { x: z.x, y, w: z.w, h: 330 }, { role: 'titre', maxSize: 120, reveal: (i) => prog(c.t, c.s + 0.05 + i * 0.07, 0.3) });
    y = (r ? r.y + r.h : y + 300) + 60;
    const pseudo = p.pseudo || c.marque.pseudo;
    if (pseudo) {
      const k = ease.outBack(prog(c.t, c.s + 0.5, 0.45));
      const f = c.font('legende'); const size = 56;
      g.font = fontStr({ ...f, weight: 800 }, size);
      const w = g.measureText(pseudo).width + 90, h = 110, x = c.W / 2 - w / 2;
      g.save(); g.translate(c.W / 2, y + h / 2); g.scale(k, k); g.translate(-c.W / 2, -(y + h / 2));
      c.theme.pastille(c, x, y, w, h);
      g.fillStyle = c.P.surAccent || c.P.bg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(pseudo, c.W / 2, y + h / 2 + 3);
      g.restore(); c.box(x, y, w, h);
      const ay = y + h + 40 + Math.abs(Math.sin(c.t * 5)) * 24;
      if (k > 0.5 && y + h + 140 < z.y + z.h) { g.save(); g.fillStyle = c.P.accent; g.beginPath(); g.moveTo(c.W / 2 - 34, ay); g.lineTo(c.W / 2 + 34, ay); g.lineTo(c.W / 2, ay + 44); g.closePath(); g.fill(); g.restore(); }
    }
  },
};

export const COMPONENT_NAMES = Object.keys(COMPONENTS);
export { parseRich };
