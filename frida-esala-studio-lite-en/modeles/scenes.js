// Video scenes: one entry per beat (= one paragraph of script.txt).
// Types: titre, mots, chiffre, liste, comparaison, barres, citation, chat, etapes,
//        question, choix, image, jauge, emoji, cta — or custom(c) to draw it yourself.
// Text: *word* = stressed word (accent colour + pulse).
// Elements appear on the stressed words of the script: never hard-code seconds.
export default [
  { beat: 1, type: 'titre', sur: 'Did you know?', texte: 'Your *hook* here', emoji: '✨' },
  { beat: 2, type: 'mots' },
];
