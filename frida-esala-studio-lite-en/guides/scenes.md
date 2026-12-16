# Writing `scenes.js`

Read `build/beats.txt` first: it gives each beat (paragraph) and the time of each stressed word.

```js
export default [
  { beat: 1, type: 'titre', sur: 'Did you know?', texte: 'Flamingos are born *grey*', emoji: '🦩' },
  { beat: 2, type: 'comparaison', titre: 'The colour comes from the *plate*',
    gauche: { emoji: '🐣', titre: 'At birth', valeur: 'Grey' },
    droite: { emoji: '🦩', titre: 'Adult', valeur: 'Pink' } },
];
```

## Principles
- One scene per beat. A beat without a scene = `mots` (the spoken words, big).
- On-screen text is **shorter** than the voice: 3 to 8 words. The voice tells, the screen shows.
- `*word*` in a text = accent colour + pulse when the stressed words are spoken.
- Items of a list / steps / bars / bubbles appear on the beat's stressed words (the first one immediately). If there are fewer stressed words than items, they are spread over the beat.
- Common options: `legendes: false` (hides captions for this beat), `transition: 'whip'` (changes the incoming transition), `variante: 2` (another background colour in `impact`, `bd`, `brutal`).

## Types (property names stay in French)
| type | properties |
|---|---|
| `titre` (title) | `texte`, `sur` (small label), `emoji`, `sous` (subtitle), `taille` |
| `mots` (kinetic words) | `parBloc` (words per screen, 3), `emoji`, `taille` — hides captions |
| `chiffre` (number) | `valeur`, `prefixe`, `suffixe`, `decimales`, `depart`, `label`, `sur`, `emoji` — counts up to the value on the 1st stressed word |
| `liste` (list) | `titre`, `items: []` (2 to 5), `numerote` (true), `inverse` (ranking 5→1), `puce` ('✓') |
| `comparaison` | `titre`, `gauche: {emoji, titre, valeur}`, `droite: {…}`, `vs`, `gagnant: 'gauche'` |
| `barres` (bars) | `titre`, `donnees: [{label, valeur, couleur?}]`, `unite`, `surligne` (index) |
| `citation` (quote) | `texte`, `auteur` |
| `chat` | `titre` (contact name), `messages: [{de: 'eux'|'moi', texte}]` (3 to 5; `moi` = me, `eux` = them) |
| `etapes` (steps) | `titre`, `etapes: []` (2 to 5) |
| `question` (quiz) | `texte`, `choix: []` (2 to 4), `bonne` (index, lights up at the end of the beat), `revele` (seconds after beat start) |
| `choix` (would you rather) | `a: {emoji, texte, pourcent}`, `b: {…}` — A on top, B below, percentages revealed at the end of the beat |
| `image` | `src` (file in the project folder), `texte`, `effet: 'zoom'|'pan'` |
| `jauge` (gauge) | `valeur` (0-100), `texte`, `sur` |
| `emoji` | `emoji`, `texte` |
| `cta` (end screen) | `texte`, `emoji`, `pseudo` (otherwise the brand kit's) |

## Drawing it yourself: `custom(c)`
```js
{ beat: 4, custom(c) {
    const k = c.entreeBack(0, 0.5);        // 0→1 at the start of the beat
    c.emoji('🚀', c.W / 2, c.zone.y + 200 + (1 - k) * 300, 260);
    c.rich('Lift-off *now*', { x: c.zone.x, y: c.zone.y + 420, w: c.zone.w, h: 300 }, { role: 'titre' });
} }
```
Tools on `c`: `c.g` (2D canvas context), `c.W`, `c.H`, `c.zone` (safe content zone), `c.t`, `c.local` (seconds since beat start), `c.dur`, `c.P` (colours), `c.mots`, `c.emph` (times of stressed words), `c.cue(k)`, `c.etape(k, n)`, `c.entree(delay, duration)`, `c.entreeBack(…)`, `c.rich(text, box, options)`, `c.carte(x, y, w, h)`, `c.emoji(char, x, y, size)`. Never absolute seconds: start from `c.s`, `c.cue()` or `c.etape()`.

## Pitfalls
- Text overflowing: shorten it rather than shrinking it.
- Black screen or shifted text with no error: often a `NaN` (non-numeric value in `chiffre`, `barres`, `jauge`).
- Captions must not cover scene text: `maquettes` flags it.
