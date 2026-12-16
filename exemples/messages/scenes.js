export default [
  { beat: 1, type: 'titre', sur: 'Scam', texte: 'A message from her *bank*…', emoji: '📱' },
  { beat: 2, type: 'chat', titre: 'Bank', messages: [{ de: 'eux', texte: 'Your account is locked ⚠️' }, { de: 'eux', texte: 'Click here to unlock it: bit.ly/xxx' }, { de: 'moi', texte: 'Wait, what?? 😳' }] },
  { beat: 3, type: 'question', texte: 'Which *detail* gives the scam away?', choix: ['The shortened link', 'The emoji', 'The time it was sent'], bonne: 0 },
  { beat: 4, type: 'mots' },
  { beat: 5, type: 'cta', emoji: '🛡️', texte: 'Share with your *loved ones*' },
];
