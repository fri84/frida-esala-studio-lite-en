// Frida Esala Studio — la scène : timeline, caméra, transitions, sous-titres, zones sûres.
// © Frida Esala. Tous droits réservés. Voir LICENCE.md.
import { clamp, lerp, prog, ease, pulse, parseRich, fitText, fontStr, rgba, roundRect, noise1, EMOJI_FONT } from './core.js';
import { COMPONENTS } from './components.js';

export const FRAMES = {
  '9:16': { W: 1080, H: 1920 },
  '16:9': { W: 1920, H: 1080 },
  '1:1': { W: 1080, H: 1080 },
  '4:5': { W: 1080, H: 1350 },
};

// Zones : où poser le contenu, où poser les sous-titres, et la zone qu'aucun texte ne doit quitter
// (interface Instagram / TikTok : pseudo et légende en bas, boutons à droite).
export function zonesFor(aspect) {
  switch (aspect) {
    case '16:9': return { contenu: { x: 110, y: 90, w: 1700, h: 700 }, legendes: { x: 260, y: 850, w: 1400, h: 150 }, sure: { x0: 60, y0: 50, x1: 1860, y1: 1030 }, droite: null };
    case '1:1': return { contenu: { x: 80, y: 80, w: 920, h: 690 }, legendes: { x: 100, y: 800, w: 880, h: 170 }, sure: { x0: 50, y0: 50, x1: 1030, y1: 1030 }, droite: null };
    case '4:5': return { contenu: { x: 80, y: 100, w: 920, h: 830 }, legendes: { x: 100, y: 990, w: 880, h: 190 }, sure: { x0: 50, y0: 60, x1: 1030, y1: 1260 }, droite: null };
    default: return { contenu: { x: 80, y: 240, w: 920, h: 880 }, legendes: { x: 136, y: 1180, w: 808, h: 230 }, sure: { x0: 56, y0: 200, x1: 1024, y1: 1480 }, droite: { y: 1170, x1: 944 } };
  }
}

const RYTHMES = {
  calme: { punch: 0, trans: 0.42, vit: 1.15, derive: 0.004 },
  dynamique: { punch: 0.035, trans: 0.26, vit: 1, derive: 0.006 },
  tiktok: { punch: 0.065, trans: 0.18, vit: 0.8, derive: 0.008 },
};

export function createStage({ canvas, projet, timing, scenes, theme, marque, images, scale = 1 }) {
  const aspect = projet.aspect || '9:16';
  const { W, H } = FRAMES[aspect] || FRAMES['9:16'];
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d');
  const Z0 = zonesFor(aspect);
  const Z = theme.zones ? theme.zones(Z0, FRAMES[aspect] || FRAMES['9:16']) : Z0;
  const R = RYTHMES[projet.rythme] || RYTHMES.dynamique;
  const beats = timing.beats;
  const mots = timing.mots;
  const duree = timing.duree + (projet.queue ?? 0.6);

  // Palette = thème + couleurs de marque (si demandé)
  const P = { ...theme.palette };
  if (marque?.appliquerCouleurs && marque.couleurs) Object.assign(P, marque.couleurs);

  const sceneByBeat = new Map();
  for (const s of scenes) {
    const list = Array.isArray(s.beat) ? s.beat : [s.beat];
    for (const b of list) sceneByBeat.set(b, s);
  }

  const bufA = document.createElement('canvas'), bufB = document.createElement('canvas');
  for (const b of [bufA, bufB]) { b.width = canvas.width; b.height = canvas.height; }

  let recording = null; // boîtes de texte enregistrées pour le contrôle des zones sûres

  function beatAt(t) {
    let idx = 0;
    for (let i = 0; i < beats.length; i++) if (t >= beats[i].s - 0.001) idx = i;
    return idx;
  }

  function makeCtx(g, t, bi) {
    const beat = beats[bi];
    const next = beats[bi + 1];
    const s = beat.s, e = next ? next.s : duree;
    const wordsIn = mots.filter(m => m.beat === beat.i);
    const emph = wordsIn.filter(m => m.emph).map(m => m.s);
    const scene = sceneByBeat.get(beat.i) || { type: 'mots' };
    const c = {
      g, ctx: g, W, H, t, local: t - s, s, e, dur: e - s, beat, bi, mots: wordsIn, emph, scene,
      P, theme, marque: marque || {}, Z, zone: Z.contenu, R, projet, images, lang: projet.langue || 'en',
      variant: (scene.variante ?? bi),
      // progression d'entrée, relative au début du beat
      entree(delay = 0, d = 0.45) { return ease.outCubic(prog(t, s + delay * R.vit, d * R.vit)); },
      entreeBack(delay = 0, d = 0.5) { return ease.outBack(prog(t, s + delay * R.vit, d * R.vit)); },
      // instant de la k-ième étape sur n : sur les mots accentués s'il y en a assez, sinon réparti
      etape(k, n) {
        if (k === 0) return Math.min(emph[0] ?? Infinity, s + 0.15);
        if (emph.length >= n) return emph[k];
        const span = Math.max(0.6, (e - s) * 0.72);
        return s + 0.12 + (k * span) / Math.max(1, n);
      },
      cue(k = 0) { return emph[k] ?? (s + 0.25 + k * 0.5); },
      box(x, y, w, h, kind = 'texte') { if (recording) recording.push({ x, y, w, h, kind, beat: beat.i, t }); },
      font(role) { return theme.polices[role] || theme.polices.texte; },
    };
    c.rich = (str, box, opts = {}) => drawRich(c, str, box, opts);
    c.carte = (x, y, w, h, o = {}) => theme.carte(c, x, y, w, h, o);
    c.emoji = (ch, x, y, size, o = {}) => drawEmoji(c, ch, x, y, size, o);
    return c;
  }

  function drawScene(g, t, bi) {
    g.save();
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const c = makeCtx(g, t, bi);
    theme.fond(c);
    const comp = c.scene.custom ? null : COMPONENTS[c.scene.type] || COMPONENTS.mots;
    g.save();
    try {
      if (c.scene.custom) c.scene.custom(c);
      else comp(c, c.scene);
    } catch (err) {
      console.error('Scene error, beat ' + c.beat.i + ': ' + err.message);
      window.__erreurs = (window.__erreurs || 0) + 1;
    }
    g.restore();
    g.restore();
    return c;
  }

  // caméra : punchs sur les mots accentués + légère dérive
  function camera(t, bi) {
    const beat = beats[bi];
    const ws = mots.filter(m => m.beat === beat.i && m.emph);
    let z = 1;
    for (const w of ws) z += R.punch * pulse(t, w.s - 0.03, 0.32);
    z += R.punch * 0.8 * pulse(t, beat.s, 0.28);
    const dx = noise1(t * 0.35 + 3) * W * R.derive, dy = noise1(t * 0.3 + 9) * H * R.derive;
    const rot = R.punch > 0.05 ? noise1(t * 0.5) * 0.004 : 0;
    return { z, dx, dy, rot };
  }

  function blit(src, cam, alpha = 1, extra = {}) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const cx = canvas.width / 2, cy = canvas.height / 2;
    ctx.translate(cx + (cam.dx + (extra.x || 0)) * scale, cy + (cam.dy + (extra.y || 0)) * scale);
    ctx.rotate(cam.rot + (extra.rot || 0));
    const z = cam.z * (extra.z || 1);
    ctx.scale(z, z);
    if (extra.blur) ctx.filter = `blur(${extra.blur * scale}px)`;
    ctx.drawImage(src, -cx, -cy);
    ctx.restore();
  }

  function transition(kind, k, A, B, camA, camB) {
    const kk = ease.inOutCubic(k);
    switch (kind) {
      case 'whip': {
        const off = W * 1.05;
        blit(A, camA, 1, { x: -off * kk, blur: 26 * Math.sin(Math.PI * k) });
        blit(B, camB, 1, { x: off * (1 - kk), blur: 26 * Math.sin(Math.PI * k) });
        break;
      }
      case 'monte': {
        blit(A, camA, 1, { y: -H * kk * 0.4 });
        blit(B, camB, 1, { y: H * (1 - kk) });
        break;
      }
      case 'zoom': {
        blit(A, camA, 1 - kk, { z: 1 + kk * 0.6, blur: 14 * kk });
        blit(B, camB, kk, { z: 0.82 + 0.18 * kk });
        break;
      }
      case 'flash': {
        blit(k < 0.5 ? A : B, k < 0.5 ? camA : camB, 1, { z: 1 + 0.06 * Math.sin(Math.PI * k) });
        ctx.save(); ctx.globalAlpha = Math.sin(Math.PI * k) * 0.9; ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
        break;
      }
      case 'glitch': {
        const src = k < 0.5 ? A : B, cam = k < 0.5 ? camA : camB;
        blit(src, cam);
        const amp = Math.sin(Math.PI * k);
        const strips = 9;
        for (let i = 0; i < strips; i++) {
          const y0 = Math.floor((noise1(i * 7.3 + k * 40) * 0.5 + 0.5) * canvas.height);
          const h = Math.max(4, canvas.height * 0.03 * (0.5 + noise1(i * 3.1 + k * 23)));
          const sh = noise1(i * 11 + k * 61) * 120 * amp * scale;
          ctx.drawImage(src, 0, y0, canvas.width, h, sh, y0, canvas.width, h);
        }
        ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35 * amp;
        ctx.drawImage(src, 12 * amp * scale, 0); ctx.restore();
        break;
      }
      case 'volet': {
        blit(A, camA);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, canvas.width * kk, canvas.height); ctx.clip();
        blit(B, camB); ctx.restore();
        ctx.save(); ctx.fillStyle = P.accent; ctx.fillRect(canvas.width * kk - 14 * scale, 0, 14 * scale, canvas.height); ctx.restore();
        break;
      }
      case 'pixel': {
        const src = k < 0.5 ? A : B, cam = k < 0.5 ? camA : camB;
        const amp = Math.sin(Math.PI * k);
        const px = Math.max(1, Math.round(1 + amp * 48));
        const tmp = document.createElement('canvas');
        tmp.width = Math.max(1, Math.round(canvas.width / px)); tmp.height = Math.max(1, Math.round(canvas.height / px));
        tmp.getContext('2d').drawImage(src, 0, 0, tmp.width, tmp.height);
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height); ctx.restore();
        void cam;
        break;
      }
      default: { // fondu
        blit(A, camA);
        blit(B, camB, kk, { z: 1.04 - 0.04 * kk });
      }
    }
  }

  // ---------- sous-titres ----------
  const chunks = buildChunks(mots, projet.legendeMots || 3);
  function drawCaptions(t, bi) {
    if (projet.legendes === false || (theme.sansLegendes && !projet.legendesForcees)) return;
    const sc = sceneByBeat.get(beats[bi].i) || { type: 'mots' };
    if (sc.legendes === false || (sc.type === 'mots' && sc.legendes !== true) || (!sc.type && !sc.custom)) return;
    const ch = chunks.find(cc => t >= cc.s - 0.02 && t < cc.e + 0.12);
    if (!ch) return;
    ctx.save(); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const c = makeCtx(ctx, t, bi);
    theme.legende(c, ch, Z.legendes);
    ctx.restore();
  }

  function overlays(t) {
    ctx.save(); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const c = makeCtx(ctx, t, beatAt(Math.min(t, timing.duree - 0.01)));
    if (theme.texture) theme.texture(c);
    if (projet.barreProgression) {
      const k = clamp(t / duree);
      ctx.fillStyle = rgba(P.fg, 0.18); ctx.fillRect(0, 0, W, 10);
      ctx.fillStyle = P.accent; ctx.fillRect(0, 0, W * k, 10);
    }
    if (marque?.pseudo && marque.filigrane !== false) {
      const f = theme.polices.legende || theme.polices.texte;
      ctx.font = fontStr({ ...f, weight: 600 }, aspect === '16:9' ? 30 : 32);
      ctx.fillStyle = rgba(P.fg, 0.55);
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(marque.pseudo, Z.sure.x0 + 16, Z.sure.y0 + 14);
    }
    // free version: permanent mention
    { const f = theme.polices.legende || theme.polices.texte; ctx.save(); ctx.font = fontStr({ ...f, weight: 700, upper: false }, aspect === '16:9' ? 26 : 28); ctx.fillStyle = rgba(P.fg, 0.6); ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('Made with Frida Esala Studio Lite', Z.sure.x1 - 16, Z.sure.y0 + 14); ctx.restore(); }
    // ouverture et fermeture en fondu
    const fin = clamp((t - (duree - 0.35)) / 0.35);
    const debut = 1 - clamp(t / 0.12);
    const a = Math.max(fin, debut);
    if (a > 0) { ctx.fillStyle = rgba('#000000', a); ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  function render(t) {
    const bi = beatAt(t);
    const transKind = (sceneByBeat.get(beats[bi].i) || {}).transition || projet.transition || theme.transition || 'fondu';
    const td = R.trans;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
    const into = t - beats[bi].s;
    if (bi > 0 && into < td && transKind !== 'coupe') {
      const gA = bufA.getContext('2d'), gB = bufB.getContext('2d');
      gA.setTransform(1, 0, 0, 1, 0, 0); gA.clearRect(0, 0, bufA.width, bufA.height);
      gB.setTransform(1, 0, 0, 1, 0, 0); gB.clearRect(0, 0, bufB.width, bufB.height);
      drawScene(gA, t, bi - 1);
      drawScene(gB, t, bi);
      transition(transKind, into / td, bufA, bufB, camera(t, bi - 1), camera(t, bi));
    } else {
      const gA = bufA.getContext('2d');
      gA.setTransform(1, 0, 0, 1, 0, 0); gA.clearRect(0, 0, bufA.width, bufA.height);
      drawScene(gA, t, bi);
      blit(bufA, camera(t, bi));
    }
    drawCaptions(t, bi);
    overlays(t);
  }

  function boxesAt(t) {
    recording = [];
    render(t);
    const out = recording; recording = null;
    return out;
  }

  return { render, boxesAt, duree, W, H, Z, beats, chunks };
}

// Regroupe les mots prononcés en petits blocs de sous-titres (coupés à la ponctuation).
export function buildChunks(mots, max = 3) {
  const out = [];
  let cur = [];
  const flush = () => { if (cur.length) { out.push({ mots: cur, s: cur[0].s, e: cur[cur.length - 1].e }); cur = []; } };
  for (let i = 0; i < mots.length; i++) {
    const m = mots[i];
    if (cur.length && cur[0].beat !== m.beat) flush();
    cur.push(m);
    const chars = cur.reduce((a, x) => a + x.t.length + 1, 0);
    if (/[.!?…,;:]$/.test(m.t) || cur.length >= max || chars > 20) flush();
  }
  flush();
  for (let i = 0; i < out.length - 1; i++) out[i].e = Math.min(Math.max(out[i].e, out[i + 1].s - 0.12), out[i + 1].s);
  return out;
}

// ---------- texte riche dans une boîte ----------
export function drawRich(c, str, box, o = {}) {
  const g = c.g;
  const f = { ...c.font(o.role || 'titre'), ...(o.font || {}) };
  const tokens = typeof str === 'string' ? parseRich(str) : str;
  if (!tokens.length) return null;
  const fit = fitText(g, tokens, f, box, o.maxSize || 140, o.minSize || 30);
  const { size, lines, space, lh } = fit;
  const totalH = lines.length * size * lh;
  const align = o.align || 'center';
  let y0 = box.y + (o.valign === 'top' ? 0 : o.valign === 'bottom' ? box.h - totalH : (box.h - totalH) / 2);
  g.font = fontStr(f, size);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  const fx = c.theme.texte || {};
  let idx = 0;
  let minX = Infinity, maxX = -Infinity;
  lines.forEach((ln, li) => {
    let x = align === 'left' ? box.x : align === 'right' ? box.x + box.w - ln.w : box.x + (box.w - ln.w) / 2;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x + ln.w);
    const baseY = y0 + li * size * lh + size * 0.86;
    for (const tk of ln.tokens) {
      const k = o.reveal ? o.reveal(idx, tokens.length) : 1;
      if (k > 0.001) {
        const word = f.upper ? tk.w.toUpperCase() : tk.w;
        const col = tk.em ? (o.accent || c.P.accent) : (o.color || c.P.fg);
        g.save();
        const cx = x + tk._w / 2, cy = baseY - size * 0.35;
        const anim = o.anim || 'pop';
        let sc = 1, dy = 0, alpha = 1;
        if (anim === 'pop') { sc = 0.4 + 0.6 * ease.outBack(k); alpha = clamp(k * 2); }
        else if (anim === 'monte') { dy = (1 - ease.outCubic(k)) * size * 0.6; alpha = k; }
        else alpha = k;
        if (tk.em && o.emphPulse !== false) sc *= 1 + 0.12 * (c.emph.reduce((a, s) => a + pulse(c.t, s - 0.02, 0.3), 0));
        g.globalAlpha *= alpha;
        g.translate(cx, cy + dy); g.scale(sc, sc); g.translate(-cx, -cy);
        if (tk.em && fx.surligne) {
          g.fillStyle = fx.surligne; const pad = size * 0.08;
          g.fillRect(x - pad, baseY - size * 0.78, tk._w + pad * 2, size * 0.92);
        }
        if (fx.glow) { g.shadowColor = tk.em ? col : fx.glow; g.shadowBlur = size * 0.35; }
        else if (fx.ombre) { g.shadowColor = fx.ombre; g.shadowBlur = fx.ombreFlou ?? 0; g.shadowOffsetX = fx.ombreX ?? 0; g.shadowOffsetY = fx.ombreY ?? size * 0.06; }
        if (fx.contour) {
          g.lineJoin = 'round'; g.lineWidth = size * (fx.contourLargeur || 0.12); g.strokeStyle = fx.contour;
          g.strokeText(word, x, baseY); g.shadowColor = 'transparent';
        }
        g.fillStyle = col;
        g.fillText(word, x, baseY);
        g.restore();
      }
      x += tk._w + space;
      idx++;
    }
  });
  const r = { x: minX, y: y0, w: maxX - minX, h: totalH, size };
  c.box(r.x, r.y, r.w, r.h, o.kind || 'texte');
  return r;
}

export function drawEmoji(c, ch, x, y, size, o = {}) {
  const g = c.g;
  g.save();
  g.font = `${Math.round(size)}px ${EMOJI_FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#000000'; // les émojis couleur héritent de l'alpha du fillStyle
  if (o.rot) { g.translate(x, y); g.rotate(o.rot); g.translate(-x, -y); }
  if (o.alpha != null) g.globalAlpha *= o.alpha;
  if (o.ombre !== false) { g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = size * 0.12; g.shadowOffsetY = size * 0.05; }
  g.fillText(ch, x, y);
  g.restore();
}

export { roundRect, rgba, lerp, clamp, ease, prog, pulse, fontStr };
