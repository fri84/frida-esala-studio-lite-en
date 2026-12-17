#!/usr/bin/env node
// Frida Esala Studio — l'outil principal : projets, maquettes, rendu, export.
// © Frida Esala. All rights reserved. See LICENSE.md.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONF = path.join(os.homedir(), '.config', 'frida-esala-studio');
const PY = fs.existsSync(path.join(SKILL, '.venv', 'bin', 'python3')) ? path.join(SKILL, '.venv', 'bin', 'python3')
  : fs.existsSync(path.join(SKILL, '.venv', 'Scripts', 'python.exe')) ? path.join(SKILL, '.venv', 'Scripts', 'python.exe')
  : (process.platform === 'win32' ? 'python' : 'python3');

const args = process.argv.slice(2);
const cmd = args.shift();
const opt = (name, def) => { const i = args.indexOf('--' + name); if (i < 0) return def; if (BOOL.has('--' + name)) return true; const v = args[i + 1]; return v && !v.startsWith('--') ? v : true; };
const BOOL = new Set(['--brouillon', '--zones', '--json', '--force', '--sans-voix']);
const pos = () => { const out = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('--')) { if (!BOOL.has(a)) i++; } else out.push(a); } return out; };
const say = (...m) => console.log(...m);
const die = (m) => { console.error('✗ ' + m); process.exit(1); };

async function themes() { return (await import(pathToFileURL(path.join(SKILL, 'engine', 'formats.js')).href)).THEMES; }
const readJSON = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { if (fb !== undefined) return fb; die('cannot read file: ' + f); } };
const slugify = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video';

// ---------- serveur local ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
function serve(projet) {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let u = decodeURIComponent(req.url.split('?')[0]);
      let file;
      if (u === '/marque.json') {
        file = [path.join(projet, 'marque.json'), path.join(CONF, 'marque.json'), path.join(SKILL, 'marque.json')].find(f => fs.existsSync(f));
      } else if (u.startsWith('/p/')) file = path.join(projet, u.slice(3));
      else file = path.join(SKILL, u);
      const root = u.startsWith('/p/') ? projet : SKILL;
      if (!file || (!path.resolve(file).startsWith(path.resolve(root)) && u !== '/marque.json') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(rsp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

async function browser() {
  let pw;
  try { pw = await import(pathToFileURL(path.join(SKILL, 'node_modules', 'playwright', 'index.mjs')).href); }
  catch { die('Playwright is missing: run « npm install » in the skill folder.'); }
  const chromium = pw.chromium || pw.default.chromium;
  const tries = [{}];
  const candidates = [process.env.FES_CHROME, '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) tries.push({ executablePath: c });
  let lastErr;
  for (const t of tries) {
    try { return await chromium.launch({ ...t, args: ['--font-render-hinting=none', '--disable-gpu-vsync'] }); }
    catch (e) { lastErr = e; }
  }
  die('Cannot start the render browser. Run « npm run navigateur ». Detail: ' + String(lastErr).split('\n')[0]);
}

async function openPlayer(projet, scale = 1, timingFile) {
  const srv = await serve(projet);
  const b = await browser();
  const pj = readJSON(path.join(projet, 'projet.json'));
  const fr = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] }[pj.aspect || '9:16'];
  const page = await b.newPage({ viewport: { width: Math.round(fr[0] * scale), height: Math.round(fr[1] * scale) } });
  const logs = [];
  page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
  page.on('pageerror', e => logs.push(String(e)));
  const url = `http://127.0.0.1:${srv.address().port}/engine/player.html?scale=${scale}${timingFile ? '&timing=' + timingFile : ''}`;
  await page.goto(url);
  await page.waitForFunction(() => window.FES_PRET || window.FES_ERREUR, null, { timeout: 60000 });
  const err = await page.evaluate(() => window.FES_ERREUR);
  if (err) { await b.close(); srv.close(); die('The project does not load:\n' + err + (logs.length ? '\n' + logs.join('\n') : '')); }
  const close = async () => { await b.close(); srv.close(); };
  return { page, close, logs };
}

function needTiming(projet) {
  if (!fs.existsSync(path.join(projet, 'build', 'timing.json'))) die('No timing yet. First run: python3 tools/voix.py ' + projet + ' --fournisseur estimation   (mockups) or with the real voice.');
}

function ff(argv, input) {
  return new Promise((res, rej) => {
    const p = spawn('ffmpeg', ['-y', '-v', 'error', ...argv], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
    p.on('error', () => rej(new Error('ffmpeg not found: install it (see SKILL.md, installation).')));
    p.on('exit', code => code === 0 ? res() : rej(new Error('ffmpeg failed (code ' + code + ')')));
    if (input) input(p.stdin);
  });
}

// ---------- sons maison (générés une fois, aucun compte) ----------
const SONS = {
  whoosh: ['anoisesrc=d=0.5:c=pink:a=0.6', 'highpass=f=500,lowpass=f=5000,afade=t=in:d=0.28:curve=exp,afade=t=out:st=0.28:d=0.22,volume=0.9'],
  pop: ["aevalsrc='0.7*sin(2*PI*(500+1800*exp(-t*45))*t)*exp(-t*28)':d=0.16:s=44100", 'volume=0.9'],
  ding: ["aevalsrc='0.45*sin(2*PI*1318*t)*exp(-t*5)+0.25*sin(2*PI*1976*t)*exp(-t*7)':d=0.9:s=44100", 'volume=0.8'],
  boum: ["aevalsrc='0.95*sin(2*PI*(48+140*exp(-t*16))*t)*exp(-t*6)':d=0.7:s=44100", 'volume=1.0'],
  clic: ["aevalsrc='0.6*(random(0)*2-1)*exp(-t*180)':d=0.04:s=44100", 'highpass=f=1200'],
};
async function ensureSons() {
  const dir = path.join(SKILL, 'sons');
  await fsp.mkdir(dir, { recursive: true });
  for (const [n, [src, fx]] of Object.entries(SONS)) {
    const f = path.join(dir, n + '.wav');
    if (!fs.existsSync(f)) await ff(['-f', 'lavfi', '-i', src, '-af', fx + ',aformat=sample_rates=44100:channel_layouts=stereo', f]);
  }
  return dir;
}

function planSons(pj, timing, scenes) {
  if (pj.sons === false) return [];
  const g = pj.sons === 'discrets' ? 0.55 : 1;
  const out = [];
  out.push({ n: 'boum', t: 0.05, v: 0.55 * g });
  timing.beats.slice(1).forEach(b => out.push({ n: 'whoosh', t: Math.max(0, b.s - 0.22), v: 0.32 * g }));
  let last = -9;
  for (const m of timing.mots) if (m.emph && m.s - last > 0.9) { out.push({ n: 'pop', t: Math.max(0, m.s - 0.02), v: 0.28 * g }); last = m.s; }
  for (const s of scenes) {
    if (!['chiffre', 'jauge'].includes(s.type)) continue;
    const b = timing.beats.find(x => x.i === (Array.isArray(s.beat) ? s.beat[0] : s.beat));
    if (!b) continue;
    const em = timing.mots.find(m => m.beat === b.i && m.emph);
    const t0 = (em ? em.s : b.s + 0.25) - 0.15 + (pj.rythme === 'tiktok' ? 0.8 : 1.0);
    out.push({ n: 'ding', t: t0, v: 0.35 * g });
  }
  return out;
}

async function loadScenes(projet) {
  try {
    const mod = await import(pathToFileURL(path.join(projet, 'scenes.js')).href + '?v=' + Date.now());
    return (mod.default && mod.default.scenes) || mod.scenes || mod.default || [];
  } catch (e) { die('scenes.js cannot be read: ' + e.message); }
}

async function renderVideo(projet, { brouillon }) {
  needTiming(projet);
  const pj = readJSON(path.join(projet, 'projet.json'));
  const timing = readJSON(path.join(projet, 'build', 'timing.json'));
  const scale = brouillon ? 0.5 : 1, fps = brouillon ? 24 : 30;
  const { page, close, logs } = await openPlayer(projet, scale);
  const duree = await page.evaluate(() => window.FES.duree);
  const n = Math.ceil(duree * fps);
  await fsp.mkdir(path.join(projet, 'build'), { recursive: true });
  const muet = path.join(projet, 'build', brouillon ? 'brouillon-muet.mp4' : 'final-muet.mp4');
  say(`Rendering ${brouillon ? 'draft' : 'final'}: ${n} frames…`);
  const t0 = Date.now();
  let erreurs = 0;
  await ff(['-f', 'image2pipe', '-vcodec', 'mjpeg', '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', brouillon ? 'veryfast' : 'medium', '-crf', brouillon ? '26' : '17', '-pix_fmt', 'yuv420p', '-r', String(fps), muet], async (stdin) => {
    for (let i = 0; i < n; i++) {
      const data = await page.evaluate(([t, q]) => window.FES.image(t, q), [i / fps, brouillon ? 0.82 : 0.93]);
      const buf = Buffer.from(data.split(',')[1], 'base64');
      if (!stdin.write(buf)) await new Promise(r => stdin.once('drain', r));
      if (i % 150 === 0 && i) say(`  ${i}/${n} (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    erreurs = await page.evaluate(() => window.FES.erreurs());
    stdin.end();
  });
  await close();
  if (erreurs || logs.length) say(`⚠ error while drawing frames (${erreurs}) : ${logs.slice(0, 3).join(' | ')}`);
  // mixage
  const scenes = await loadScenes(projet);
  const sonsDir = await ensureSons();
  const voix = path.join(projet, 'audio', 'voix.mp3');
  const sortie = path.join(projet, 'build', brouillon ? 'brouillon.mp4' : 'final.mp4');
  const inputs = ['-i', muet];
  const filters = [];
  const mixIn = [];
  let idx = 1;
  if (fs.existsSync(voix) && !timing.estime) { inputs.push('-i', voix); filters.push(`[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=0|0,volume=1.0[v]`); mixIn.push('[v]'); idx++; }
  for (const s of planSons(pj, timing, scenes)) {
    inputs.push('-i', path.join(sonsDir, s.n + '.wav'));
    const ms = Math.round(s.t * 1000);
    filters.push(`[${idx}:a]adelay=${ms}|${ms},volume=${s.v.toFixed(2)}[s${idx}]`); mixIn.push(`[s${idx}]`); idx++;
  }
  if (pj.musique && fs.existsSync(path.resolve(projet, pj.musique))) {
    inputs.push('-stream_loop', '-1', '-i', path.resolve(projet, pj.musique));
    filters.push(`[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${pj.volumeMusique ?? 0.16},afade=t=out:st=${Math.max(0, duree - 1.2).toFixed(2)}:d=1.2[m]`); mixIn.push('[m]'); idx++;
  }
  if (!mixIn.length) { fs.copyFileSync(muet, sortie); }
  else {
    filters.push(`${mixIn.join('')}amix=inputs=${mixIn.length}:normalize=0:duration=longest,alimiter=limit=0.95,apad,atrim=0:${duree.toFixed(3)}[a]`);
    await ff([...inputs, '-filter_complex', filters.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', sortie]);
  }
  say(`✓ ${path.relative(process.cwd(), sortie)}  (${duree.toFixed(1)} s, ${Math.round((Date.now() - t0) / 1000)} s render)${timing.estime ? '  — ESTIMATED timing, no voice' : ''}`);
  return sortie;
}

// couverture : fin du premier beat (titre complet, compteurs terminés), hors transition
function tempsCouverture(pj, timing) {
  if (pj.couverture != null) return pj.couverture;
  const b0 = timing.beats[0], b1 = timing.beats[1];
  const fin = b1 ? b1.s : timing.duree;
  return Math.max(0.6, fin - 0.25);
}

// ---------- commandes ----------
const C = {
  async formats() {
    const T = await themes();
    const list = Object.entries(T).map(([id, t]) => ({ id, nom: t.nom, ideal: t.ideal, transition: t.transition, exemple: fs.existsSync(path.join(SKILL, '..', 'exemples', id)) ? `exemples/${id}` : null }));
    if (opt('json')) return say(JSON.stringify(list, null, 1));
    for (const f of list) say(`${f.id.padEnd(10)} ${f.nom.padEnd(18)} ${f.ideal}`);
  },

  async nouveau() {
    const [dir] = pos(); if (!dir) die('usage: studio.mjs nouveau <folder> --format <id>');
    const T = await themes();
    const format = opt('format', 'impact'); if (!T[format]) die('unknown format. Formats: ' + Object.keys(T).join(', '));
    const projet = path.resolve(dir);
    if (fs.existsSync(path.join(projet, 'projet.json')) && !opt('force')) die('this project already exists (add --force to recreate it).');
    await fsp.mkdir(path.join(projet, 'build'), { recursive: true });
    const pj = {
      titre: opt('titre', path.basename(projet)), format, langue: opt('langue', 'en'), aspect: opt('aspect', '9:16'), rythme: opt('rythme', 'dynamique'),
      voix: { fournisseur: opt('voix', 'gratuit'), vitesse: 1.08 }, legendes: true, legendeMots: 3, sons: true, barreProgression: false, transition: null,
    };
    await fsp.writeFile(path.join(projet, 'projet.json'), JSON.stringify(pj, null, 2));
    if (!fs.existsSync(path.join(projet, 'script.txt'))) await fsp.writeFile(path.join(projet, 'script.txt'), '# One paragraph = one scene. *word* = stressed word.\n\nWrite your hook here, with one strong *word*.\n\nThen the rest.\n');
    if (!fs.existsSync(path.join(projet, 'scenes.js'))) await fsp.copyFile(path.join(SKILL, 'modeles', 'scenes.js'), path.join(projet, 'scenes.js'));
    say(`✓ project created: ${projet}\n  format ${T[format].nom}, ${pj.aspect}, rhythm ${pj.rythme}, language ${pj.langue}`);
  },

  async maquettes() {
    const [dir] = pos(); if (!dir) die('usage: studio.mjs maquettes <folder> [--temps 1.2,3.4] [--zones]');
    const projet = path.resolve(dir); needTiming(projet);
    const timing = readJSON(path.join(projet, 'build', 'timing.json'));
    let temps = opt('temps') && opt('temps') !== true ? String(opt('temps')).split(',').map(Number) : null;
    if (!temps) temps = timing.beats.map((b, i) => { const e = timing.beats[i + 1] ? timing.beats[i + 1].s : timing.duree; return +(Math.max(b.s + 0.5, e - 0.3)).toFixed(2); });
    const scale = Number(opt('echelle', 0.5));
    const { page, close, logs } = await openPlayer(projet, scale);
    const out = path.join(projet, 'maquettes');
    await fsp.rm(out, { recursive: true, force: true }); await fsp.mkdir(out, { recursive: true });
    const Z = await page.evaluate(() => window.FES.zones);
    const pb = [];
    for (let i = 0; i < temps.length; i++) {
      const t = temps[i];
      const boxes = await page.evaluate(tt => window.FES.boites(tt), t);
      for (const b of boxes) {
        const S = Z.sure;
        const out1 = b.x < S.x0 - 1 || b.y < S.y0 - 1 || b.x + b.w > S.x1 + 1 || b.y + b.h > S.y1 + 1;
        const out2 = Z.droite && b.y + b.h > Z.droite.y && b.x + b.w > Z.droite.x1 + 1;
        if (out1 || out2) pb.push(`t=${t}s beat ${b.beat} : ${b.kind} outside the safe zone (${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)})`);
      }
      const leg = boxes.filter(b => b.kind === 'legende'), txt = boxes.filter(b => b.kind !== 'legende');
      for (const l of leg) for (const x of txt) {
        const ix = Math.max(0, Math.min(l.x + l.w, x.x + x.w) - Math.max(l.x, x.x)), iy = Math.max(0, Math.min(l.y + l.h, x.y + x.h) - Math.max(l.y, x.y));
        if (ix * iy > 0.15 * l.w * l.h) { pb.push(`t=${t}s beat ${l.beat} : the captions cover text in the scene`); break; }
      }
      const data = await page.evaluate(([tt, g]) => window.FES.image(tt, 0.9, g), [t, !!opt('zones')]);
      await fsp.writeFile(path.join(out, String(i + 1).padStart(2, '0') + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
    }
    const erreurs = await page.evaluate(() => window.FES.erreurs());
    await close();
    const cols = Math.min(4, temps.length), rows = Math.ceil(temps.length / cols);
    await ff(['-framerate', '1', '-i', path.join(out, '%02d.jpg'), '-vf', `scale=360:-1,tile=${cols}x${rows}:padding=12:margin=12:color=white`, '-frames:v', '1', path.join(out, 'planche.jpg')]);
    say(`✓ ${temps.length} mockups in ${path.relative(process.cwd(), out)}/ and the contact sheet: ${path.relative(process.cwd(), path.join(out, 'planche.jpg'))}`);
    if (timing.estime) say('  (estimated timing: these are still images, no voice)');
    const uniq = [...new Set(pb)];
    if (uniq.length) { say(`⚠ ${uniq.length} layout problem(s):`); uniq.slice(0, 20).forEach(p => say('  - ' + p)); }
    else say('✓ safe zones: all text is readable (clear of the Instagram/TikTok interface)');
    if (erreurs || logs.length) say(`⚠ errors while drawing: ${logs.slice(0, 5).join(' | ')}`);
  },

  async video() {
    const [dir] = pos(); if (!dir) die('usage: studio.mjs video <folder> [--brouillon]');
    await renderVideo(path.resolve(dir), { brouillon: !!opt('brouillon') });
  },

  async export() {
    const [dir] = pos(); if (!dir) die('usage: studio.mjs export <folder>');
    const projet = path.resolve(dir);
    needTiming(projet);
    const timing = readJSON(path.join(projet, 'build', 'timing.json'));
    if (timing.estime && !opt('sans-voix')) die('The timing is estimated (no voice). Generate the voice before exporting, or add --sans-voix for a silent video.');
    const pj = readJSON(path.join(projet, 'projet.json'));
    const src = await renderVideo(projet, { brouillon: false });
    const outDir = path.join(projet, 'out'); await fsp.mkdir(outDir, { recursive: true });
    const name = slugify(pj.titre || path.basename(projet)) + (pj.langue && pj.langue !== 'fr' ? '-' + pj.langue : '');
    const mp4 = path.join(outDir, name + '.mp4');
    fs.copyFileSync(src, mp4);
    // couverture + sous-titres SRT
    const { page, close } = await openPlayer(projet, 1);
    const tc = tempsCouverture(pj, timing);
    const img = await page.evaluate(t => window.FES.image(t, 0.94), tc);
    await fsp.writeFile(path.join(outDir, 'couverture.jpg'), Buffer.from(img.split(',')[1], 'base64'));
    const chunks = await page.evaluate(() => window.FES.chunks);
    await close();
    const ts = s => { const ms = Math.max(0, Math.round(s * 1000)); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
    await fsp.writeFile(path.join(outDir, 'sous-titres.srt'), chunks.map((c, i) => `${i + 1}\n${ts(c.s)} --> ${ts(c.e)}\n${c.texte}\n`).join('\n'));
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).stdout.trim().replace(/\n/g, ' | ');
    say(`✓ video: ${path.relative(process.cwd(), mp4)}  [${probe}]\n✓ cover: out/couverture.jpg\n✓ captions: out/sous-titres.srt`);
  },

  async traduire() {
    die('One-command French translation is in the full version of Frida Esala Studio.');
  },
  async _traduire() {
    const [dir] = pos(); const vers = opt('vers'); if (!dir || !vers || vers === true) die('usage: studio.mjs traduire <folder> --vers fr');
    const src = path.resolve(dir); const dst = src.replace(/[-_](fr|en|es|de|it|pt)$/, '') + '-' + vers;
    await fsp.mkdir(path.join(dst, 'build'), { recursive: true });
    const pj = readJSON(path.join(src, 'projet.json'));
    pj.langue = vers; pj.titre = (pj.titre || '') + ` (${vers})`; delete pj.voix.id;
    await fsp.writeFile(path.join(dst, 'projet.json'), JSON.stringify(pj, null, 2));
    for (const f of ['scenes.js', 'script.txt', 'marque.json']) if (fs.existsSync(path.join(src, f))) await fsp.copyFile(path.join(src, f), path.join(dst, f));
    for (const f of fs.readdirSync(src)) if (/\.(png|jpe?g|webp)$/i.test(f)) await fsp.copyFile(path.join(src, f), path.join(dst, f));
    say(`✓ copy ready for language « ${vers} »: ${dst}\n  To do: translate script.txt (same number of paragraphs, same *stressed* words) and the texts in scenes.js, then generate the voice.`);
  },

  async journal() {
    const [dir] = pos(); if (!dir) die('usage: studio.mjs journal <folder> [--accroche "..."]');
    const projet = path.resolve(dir); const pj = readJSON(path.join(projet, 'projet.json'));
    const timing = readJSON(path.join(projet, 'build', 'timing.json'), { beats: [] });
    const j = path.join(path.dirname(projet), 'journal-chaine.md');
    if (!fs.existsSync(j)) await fsp.writeFile(j, '# Channel log\n\nOne line per published video, so you never repeat yourself.\n\n| Date | Title | Format | Hook | Language |\n|---|---|---|---|---|\n');
    const acc = opt('accroche', timing.beats[0]?.texte || '');
    await fsp.appendFile(j, `| ${new Date().toISOString().slice(0, 10)} | ${pj.titre} | ${pj.format} | ${String(acc).replace(/\|/g, '/')} | ${pj.langue} |\n`);
    say('✓ added to the channel log: ' + j);
  },

  async couverture() {
    const [dir] = pos(); if (!dir) die('usage: studio.mjs couverture <folder> [--temps 1.5]');
    const projet = path.resolve(dir); needTiming(projet);
    const pj = readJSON(path.join(projet, 'projet.json')); const timing = readJSON(path.join(projet, 'build', 'timing.json'));
    const t = opt('temps') && opt('temps') !== true ? Number(opt('temps')) : tempsCouverture(pj, timing);
    const { page, close } = await openPlayer(projet, 1);
    const img = await page.evaluate(tt => window.FES.image(tt, 0.94), t); await close();
    await fsp.mkdir(path.join(projet, 'out'), { recursive: true });
    await fsp.writeFile(path.join(projet, 'out', 'couverture.jpg'), Buffer.from(img.split(',')[1], 'base64'));
    say('✓ cover: ' + path.relative(process.cwd(), path.join(projet, 'out', 'couverture.jpg')) + ` (at ${t.toFixed(2)} s)`);
  },

  async sons() { const d = await ensureSons(); say('✓ sounds ready: ' + d); },

  async verifier() {
    const ok = (b, m, fix) => say(`${b ? '✓' : '✗'} ${m}${!b && fix ? '  → ' + fix : ''}`);
    const has = c => spawnSync(c, ['-version'], { encoding: 'utf8' }).status === 0;
    ok(Number(process.versions.node.split('.')[0]) >= 18, 'Node ' + process.versions.node, 'install Node 20 or later');
    ok(has('ffmpeg'), 'ffmpeg', 'Mac : brew install ffmpeg · Windows : winget install Gyan.FFmpeg');
    const py = spawnSync(PY, ['-c', 'import sys;print(sys.version.split()[0])'], { encoding: 'utf8' });
    ok(py.status === 0, 'Python ' + (py.stdout || '').trim(), 'install Python 3.10 or later');
    ok(fs.existsSync(path.join(SKILL, 'node_modules', 'playwright')), 'modules (npm install)', 'npm install');
    const edge = spawnSync(PY, ['-c', 'import edge_tts'], { encoding: 'utf8' }).status === 0;
    ok(edge, 'free voice (edge-tts)', 'npm run python');
    const key = ['elevenlabs.key', 'elevenlabs.key.txt'].some(n => fs.existsSync(path.join(CONF, n)) && fs.readFileSync(path.join(CONF, n), 'utf8').trim());
    say(`${key ? '✓' : '○'} ElevenLabs key ${key ? 'present' : 'missing (optional: free voice or your own recording)'}`);
    const wh = spawnSync(PY, ['-c', 'import faster_whisper'], { encoding: 'utf8' }).status === 0;
    say(`${wh ? '✓' : '○'} own-voice transcription (faster-whisper) ${wh ? 'installed' : 'missing (optional: pip install faster-whisper)'}`);
    const marque = [path.join(CONF, 'marque.json')].find(f => fs.existsSync(f));
    say(`${marque ? '✓' : '○'} brand kit ${marque ? 'set up' : 'not created yet (guides/marque.md)'}`);
    try {
      const b = await browser(); await b.close(); ok(true, 'render browser');
    } catch { ok(false, 'render browser', 'npm run navigateur'); }
    try { await ensureSons(); ok(true, 'built-in sounds'); } catch (e) { ok(false, 'built-in sounds', e.message); }
  },
};

if (!cmd || !C[cmd]) {
  say(`Frida Esala Studio (English)\n\nCommands:\n  formats [--json]\n  nouveau <folder> --format <id> [--langue fr] [--aspect 9:16|16:9|1:1|4:5] [--rythme calme|dynamique|tiktok]\n  maquettes <folder> [--temps t1,t2] [--zones]\n  video <folder> [--brouillon]\n  export <folder>\n  traduire <folder> --vers fr\n  journal <folder>\n  sons\n  verifier`);
  process.exit(cmd ? 1 : 0);
}
C[cmd]().catch(e => die(e.message));
