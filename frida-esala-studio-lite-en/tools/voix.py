#!/usr/bin/env python3
"""Frida Esala Studio — voix off et minutage mot à mot.

Fournisseurs :
  gratuit     voix neuronales gratuites (paquet edge-tts), aucune clé
  elevenlabs  voix premium, clé dans ~/.config/frida-esala-studio/elevenlabs.key
  fichier     votre propre enregistrement (--audio fichier). Minutage par faster-whisper s'il est
              installé, sinon réparti proportionnellement sur la durée réelle.
  estimation  aucun son : minutage estimé, pour les maquettes uniquement

Le script (script.txt) : un paragraphe = un beat (une scène). *mot* = mot accentué.
Les lignes qui commencent par # sont des notes, ignorées.

Sorties : audio/voix.mp3 et build/timing.json
© Frida Esala. Tous droits réservés. Voir LICENCE.md.
"""
import argparse, asyncio, base64, json, os, re, shutil, subprocess, sys, unicodedata, urllib.request, urllib.error
from pathlib import Path

CONF = Path.home() / ".config" / "frida-esala-studio"
VOIX_DEFAUT = {
    "gratuit": {"fr": "fr-FR-DeniseNeural", "en": "en-US-AvaMultilingualNeural", "es": "es-ES-ElviraNeural"},
    "elevenlabs": {"fr": "", "en": ""},
}

def lire_script(projet: Path):
    raw = (projet / "script.txt").read_text(encoding="utf-8")
    lines = [l for l in raw.splitlines() if not l.strip().startswith("#")]
    paras = [p.strip() for p in re.split(r"\n\s*\n", "\n".join(lines)) if p.strip()]
    beats, tokens, plain_parts, cursor = [], [], [], 0
    for bi, para in enumerate(paras, start=1):
        para = re.sub(r"\s+", " ", para)
        em = False
        clean_words = []
        for raw_tok in para.split(" "):
            n = raw_tok.count("*")
            t = raw_tok.replace("*", "")
            is_em = em or n > 0
            if n % 2:
                em = not em
            if t:
                clean_words.append((t, is_em))
        if cursor:
            plain_parts.append("\n\n"); cursor += 2
        start_beat = cursor
        first_tok = len(tokens)
        for wi, (w, e) in enumerate(clean_words):
            if wi:
                plain_parts.append(" "); cursor += 1
            plain_parts.append(w)
            # ponctuation isolée (« ? », « ! », « : », « ») : rattachée au mot voisin
            if re.fullmatch(r"[?!:;»…]+", w) and len(tokens) > first_tok:
                tokens[-1]["t"] += "\u00a0" + w; tokens[-1]["c1"] = cursor + len(w)
            elif len(tokens) > first_tok and tokens[-1]["t"] == "«":
                tokens[-1]["t"] = "«\u00a0" + w; tokens[-1]["c1"] = cursor + len(w); tokens[-1]["emph"] = e
            else:
                tokens.append({"t": w, "beat": bi, "emph": e, "c0": cursor, "c1": cursor + len(w)})
            cursor += len(w)
        beats.append({"i": bi, "texte": " ".join(w for w, _ in clean_words), "c0": start_beat, "c1": cursor})
        if len(tokens) == first_tok:
            beats.pop()
    return "".join(plain_parts), beats, tokens

def norm(s):
    s = unicodedata.normalize("NFKD", s.lower())
    return "".join(ch for ch in s if ch.isalnum())

def segments_vers_tokens(tokens, segs, duree):
    """segs : liste (c0, c1, s, e) en positions de caractères du texte brut."""
    for tk in tokens:
        hits = [sg for sg in segs if sg[0] < tk["c1"] and sg[1] > tk["c0"]]
        if hits:
            tk["s"] = min(h[2] for h in hits); tk["e"] = max(h[3] for h in hits)
    # trous : interpolation
    known = [i for i, t in enumerate(tokens) if "s" in t]
    if not known:
        raise SystemExit("Timing failed: no word recognised.")
    for i, tk in enumerate(tokens):
        if "s" in tk:
            continue
        prev = max([k for k in known if k < i], default=None)
        nxt = min([k for k in known if k > i], default=None)
        a = tokens[prev]["e"] if prev is not None else 0.0
        b = tokens[nxt]["s"] if nxt is not None else duree
        lo = prev if prev is not None else -1
        hi = nxt if nxt is not None else len(tokens)
        frac = (i - lo) / (hi - lo)
        frac2 = (i + 1 - lo) / (hi - lo)
        tk["s"] = a + (b - a) * frac * 0.98; tk["e"] = a + (b - a) * frac2 * 0.98
    return tokens

def estimer(tokens, vitesse=1.0, depart=0.15):
    t = depart
    for i, tk in enumerate(tokens):
        n = len(norm(tk["t"])) or 1
        d = max(0.14, 0.055 * n + 0.07) / vitesse
        tk["s"], tk["e"] = round(t, 3), round(t + d, 3)
        t += d + 0.03
        if re.search(r"[.!?…]$", tk["t"]): t += 0.38 / vitesse
        elif re.search(r"[,;:]$", tk["t"]): t += 0.2 / vitesse
        if i + 1 < len(tokens) and tokens[i + 1]["beat"] != tk["beat"]: t += 0.22 / vitesse
    return t + 0.2

def ffprobe_duree(f):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)], capture_output=True, text=True)
    return float(out.stdout.strip() or 0)

def ecrire_timing(projet, beats, tokens, duree, fournisseur, estime=False, langue="fr"):
    b_out = []
    for b in beats:
        tks = [t for t in tokens if t["beat"] == b["i"]]
        b_out.append({"i": b["i"], "texte": b["texte"], "s": round(tks[0]["s"], 3), "e": round(tks[-1]["e"], 3)})
    # un beat commence au premier mot (moins une respiration), jamais avant la fin du précédent
    for k in range(1, len(b_out)):
        b_out[k]["s"] = max(b_out[k - 1]["e"], b_out[k]["s"] - 0.06)
    b_out[0]["s"] = 0.0
    data = {"duree": round(duree, 3), "langue": langue, "fournisseur": fournisseur, "estime": estime,
            "beats": b_out,
            "mots": [{"t": t["t"], "s": round(t["s"], 3), "e": round(t["e"], 3), "beat": t["beat"], "emph": t["emph"]} for t in tokens]}
    (projet / "build").mkdir(exist_ok=True)
    (projet / "build" / "timing.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    return data

# ---------------- fournisseurs ----------------
async def _edge(text, voix, rate, sortie):
    import edge_tts
    try:
        com = edge_tts.Communicate(text, voix, rate=rate, boundary="WordBoundary")
    except TypeError:
        com = edge_tts.Communicate(text, voix, rate=rate)
    bounds = []
    with open(sortie, "wb") as f:
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                bounds.append((chunk["offset"] / 1e7, (chunk["offset"] + chunk["duration"]) / 1e7, chunk["text"]))
    return bounds

def voix_gratuite(projet, plain, tokens, voix, vitesse):
    try:
        import edge_tts  # noqa
    except ImportError:
        raise SystemExit("The free voice needs the edge-tts package: run « npm run python » in the skill folder (or pip install edge-tts).")
    rate = f"{int(round((vitesse - 1) * 100)):+d}%"
    (projet / "audio").mkdir(exist_ok=True)
    out = projet / "audio" / "voix.mp3"
    bounds = asyncio.run(_edge(plain, voix, rate, out))
    segs, cur = [], 0
    low = plain.lower()
    for s, e, txt in bounds:
        i = low.find(txt.lower(), cur)
        if i < 0:
            continue
        segs.append((i, i + len(txt), s, e)); cur = i + len(txt)
    return out, segs

def cle_elevenlabs():
    for n in ("elevenlabs.key", "elevenlabs.key.txt"):
        p = CONF / n
        if p.exists() and p.read_text().strip():
            return p.read_text().strip().splitlines()[0].strip()
    if os.environ.get("ELEVENLABS_API_KEY"):
        return os.environ["ELEVENLABS_API_KEY"]
    raise SystemExit("ElevenLabs key missing. Ask Claude: « open the key file for me ».")

def voix_elevenlabs(projet, plain, tokens, voix, vitesse, modele):
    key = cle_elevenlabs()
    if not voix:
        raise SystemExit("Choose an ElevenLabs voice: python3 tools/voix.py --liste-elevenlabs")
    body = {"text": plain, "model_id": modele, "voice_settings": {"stability": 0.45, "similarity_boost": 0.8, "style": 0.25, "speed": max(0.7, min(1.2, vitesse))}}
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voix}/with-timestamps?output_format=mp3_44100_128",
                                 data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            res = json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"ElevenLabs refused the request ({e.code}): {e.read()[:300].decode(errors='ignore')}")
    (projet / "audio").mkdir(exist_ok=True)
    out = projet / "audio" / "voix.mp3"
    out.write_bytes(base64.b64decode(res["audio_base64"]))
    al = res.get("alignment") or res.get("normalized_alignment")
    chars, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    segs = [(i, i + 1, st[i], en[i]) for i in range(min(len(chars), len(plain))) if not chars[i].isspace()]
    return out, segs

def voix_fichier(projet, plain, tokens, audio, langue):
    (projet / "audio").mkdir(exist_ok=True)
    out = projet / "audio" / "voix.mp3"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(audio), "-af", "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", "44100", "-b:a", "192k", str(out)], check=True)
    duree = ffprobe_duree(out)
    try:
        from faster_whisper import WhisperModel
        model = WhisperModel("small", compute_type="int8")
        segments, _ = model.transcribe(str(out), language=langue, word_timestamps=True)
        words = [(w.start, w.end, w.word.strip()) for sg in segments for w in sg.words]
        segs, cur = [], 0
        normplain = plain.lower()
        for s, e, txt in words:
            key = txt.lower().strip(".,!?;:«»\"'")
            i = normplain.find(key, cur) if key else -1
            if i < 0 or i - cur > 80:
                continue
            segs.append((i, i + len(key), s, e)); cur = i + len(key)
        if len(segs) >= len(tokens) * 0.5:
            return out, segs, "fichier+whisper"
    except ImportError:
        pass
    # repli : calage sur les pauses de l'enregistrement
    segs, n = caler_sur_pauses(out, tokens, duree)
    return out, segs, f"fichier+pauses({n})"

def detecter_silences(audio, min_d=0.28):
    vol = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(audio), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.search(r"mean_volume: (-?[0-9.]+)", vol)
    seuil = max(-50.0, min(-28.0, (float(m.group(1)) if m else -27.0) - 9.0))
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(audio), "-af", f"silencedetect=noise={seuil}dB:d={min_d}", "-f", "null", "-"], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: (-?[0-9.]+)", out)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", out)]
    return list(zip(starts, ends + [None] * (len(starts) - len(ends))))

def caler_sur_pauses(audio, tokens, duree):
    """Cale les mots d'un enregistrement sans transcription : les pauses détectées sont associées
    aux fins de phrases et de paragraphes du script (programmation dynamique), puis les mots sont
    répartis entre ces repères selon leur longueur."""
    sil = detecter_silences(audio)
    debut, fin = 0.0, duree
    gaps = []
    for a, b in sil:
        b = duree if b is None else b
        if a <= 0.05: debut = b; continue
        if b >= duree - 0.05: fin = a; continue
        gaps.append((a, b))
    gaps = [g for g in gaps if debut < g[0] < fin]
    n = len(tokens)
    def poids_mot(w):
        k = norm(w)
        chiffres = sum(ch.isdigit() for ch in k)
        return max(1, len(k) - chiffres) + chiffres * 5 + 1.5
    poids = [poids_mot(t["t"]) for t in tokens]
    tot = sum(poids); cum = [0.0]
    for w in poids: cum.append(cum[-1] + w)
    # temps de parole écoulé (silences exclus) avant chaque pause, en proportion
    parole = (fin - debut) - sum(b - a for a, b in gaps)
    sp, acc, last = [], 0.0, debut
    for a, b in gaps:
        acc += a - last; sp.append(acc / max(parole, 0.1)); last = b
    breaks = []
    for i in range(n - 1):
        fin_par = tokens[i + 1]["beat"] != tokens[i]["beat"]
        mot = tokens[i]["t"]
        if fin_par: cout = 3.0
        elif re.search(r"[.!?…]$", mot): cout = 0.8
        elif re.search(r"[:;,]$", mot): cout = 0.25
        else: cout = None
        if cout is not None: breaks.append((i, cum[i + 1] / tot, cout))
    G, B = len(gaps), len(breaks)
    INF = 1e18
    dp = [[INF] * (B + 1) for _ in range(G + 1)]
    mv = [[None] * (B + 1) for _ in range(G + 1)]
    dp[0][0] = 0.0
    for g in range(G + 1):
        for bb in range(B + 1):
            cur = dp[g][bb]
            if cur >= INF: continue
            if bb < B and cur + breaks[bb][2] < dp[g][bb + 1]:  # coupure sans pause
                dp[g][bb + 1] = cur + breaks[bb][2]; mv[g][bb + 1] = 'b'
            if g < G and cur + 0.9 < dp[g + 1][bb]:  # pause hors coupure (respiration)
                dp[g + 1][bb] = cur + 0.9; mv[g + 1][bb] = 'g'
            if g < G and bb < B:
                c = cur + abs(sp[g] - breaks[bb][1]) * 12.0
                if c < dp[g + 1][bb + 1]: dp[g + 1][bb + 1] = c; mv[g + 1][bb + 1] = 'm'
    anchors = {}
    g, bb = G, B
    while g > 0 or bb > 0:
        m = mv[g][bb]
        if m == 'm': anchors[breaks[bb - 1][0]] = gaps[g - 1]; g -= 1; bb -= 1
        elif m == 'b': bb -= 1
        else: g -= 1
    # répartition entre repères
    pts = [(-1, debut)] + sorted((i, gp) for i, gp in anchors.items()) + [(n - 1, (fin, fin))]
    seg_start = debut
    prev = -1
    for idx, gp in pts[1:]:
        lo, hi = prev + 1, idx
        seg_end = gp[0] if idx != n - 1 or gp[0] != fin else fin
        span = max(0.05, seg_end - seg_start)
        wsum = sum(poids[lo:hi + 1]) or 1
        t = seg_start
        for k in range(lo, hi + 1):
            d = span * poids[k] / wsum
            tokens[k]["s"], tokens[k]["e"] = t, t + d * 0.92
            t += d
        seg_start = gp[1]
        prev = idx
    return [(tk["c0"], tk["c1"], tk["s"], tk["e"]) for tk in tokens], len(anchors)

def liste_elevenlabs():
    key = cle_elevenlabs()
    req = urllib.request.Request("https://api.elevenlabs.io/v1/voices", headers={"xi-api-key": key})
    with urllib.request.urlopen(req, timeout=60) as r:
        for v in json.loads(r.read())["voices"]:
            lab = v.get("labels") or {}
            print(f'{v["voice_id"]}  {v["name"]:<22} {lab.get("gender","")} {lab.get("accent","")} {lab.get("language","")}')

def main():
    ap = argparse.ArgumentParser(description="Voix off et minutage mot à mot")
    ap.add_argument("projet", nargs="?")
    ap.add_argument("--fournisseur", choices=["gratuit", "elevenlabs", "fichier", "estimation"])
    ap.add_argument("--voix", default=None)
    ap.add_argument("--audio")
    ap.add_argument("--vitesse", type=float, default=None)
    ap.add_argument("--modele", default="eleven_multilingual_v2")
    ap.add_argument("--cout", action="store_true", help="affiche le coût ElevenLabs et s'arrête")
    ap.add_argument("--oui", action="store_true", help="confirme la dépense (ElevenLabs)")
    ap.add_argument("--liste-elevenlabs", action="store_true")
    ap.add_argument("--liste-gratuit", action="store_true")
    a = ap.parse_args()

    if a.liste_elevenlabs:
        return liste_elevenlabs()
    if a.liste_gratuit:
        print("Recommended free voices:\n  en: en-US-AvaMultilingualNeural (female), en-US-AndrewMultilingualNeural (male), en-GB-SoniaNeural (female), en-GB-RyanNeural (male)\n  fr: fr-FR-DeniseNeural (female), fr-FR-HenriNeural (male)\nFull list: edge-tts --list-voices")
        return
    if not a.projet:
        ap.error("indiquez le dossier du projet")
    projet = Path(a.projet).resolve()
    pj = json.loads((projet / "projet.json").read_text(encoding="utf-8"))
    langue = pj.get("langue", "en")
    vcfg = pj.get("voix", {})
    fournisseur = a.fournisseur or vcfg.get("fournisseur", "gratuit")
    vitesse = a.vitesse or vcfg.get("vitesse", 1.08)
    voix = a.voix or vcfg.get("id") or VOIX_DEFAUT.get(fournisseur, {}).get(langue, "")
    plain, beats, tokens = lire_script(projet)
    if not tokens:
        raise SystemExit("script.txt is empty.")

    if a.cout or (fournisseur == "elevenlabs" and not a.oui):
        n = len(plain)
        print(f"COST: {n} characters ≈ {n} ElevenLabs credits (model {a.modele}, about 1 credit per character; some models cost less). Run again with --oui to generate.")
        return

    if fournisseur == "estimation":
        duree = estimer(tokens, vitesse)
        segs = [(t["c0"], t["c1"], t["s"], t["e"]) for t in tokens]
        segments_vers_tokens(tokens, segs, duree)
        d = ecrire_timing(projet, beats, tokens, duree, "estimation", estime=True, langue=langue)
    else:
        if fournisseur == "gratuit":
            out, segs = voix_gratuite(projet, plain, tokens, voix, vitesse); label = f"gratuit:{voix}"
        elif fournisseur == "elevenlabs":
            out, segs = voix_elevenlabs(projet, plain, tokens, voix, vitesse, a.modele); label = f"elevenlabs:{voix}"
        else:
            if not a.audio:
                raise SystemExit("Give your recording: --audio path/to/file")
            out, segs, label = voix_fichier(projet, plain, tokens, Path(a.audio), langue)
        duree = ffprobe_duree(out)
        segments_vers_tokens(tokens, segs, duree)
        d = ecrire_timing(projet, beats, tokens, duree, label, langue=langue)
    # index lisible pour écrire les scènes
    lines = [f"beat {b['i']:>2}  {b['s']:6.2f}-{b['e']:6.2f}  {b['texte']}" for b in d["beats"]]
    lines += ["", "stressed words:"] + [f"  beat {m['beat']:>2}  {m['s']:6.2f}  {m['t']}" for m in d["mots"] if m["emph"]]
    (projet / "build" / "beats.txt").write_text("\n".join(lines), encoding="utf-8")
    print(f"OK: {len(d['beats'])} beats, {len(d['mots'])} words, {d['duree']:.1f} s ({d['fournisseur']}{', ESTIMATED' if d['estime'] else ''})")

if __name__ == "__main__":
    main()
