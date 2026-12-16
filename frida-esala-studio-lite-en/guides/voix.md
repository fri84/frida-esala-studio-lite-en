# The voice

| | Free | ElevenLabs | Their own voice |
|---|---|---|---|
| Command | `--fournisseur gratuit` | `--fournisseur elevenlabs --voix <id>` | `--fournisseur fichier --audio <file>` |
| Key | none | `~/.config/frida-esala-studio/elevenlabs.key` | none |
| Cost | 0 | ≈ 1 credit / character | 0 |
| Word timing | exact | exact | exact with faster-whisper, otherwise aligned on the pauses of the recording |

- **Recommended free voices**: `python3 tools/voix.py --liste-gratuit`. English: `en-US-AvaMultilingualNeural` (female, default), `en-US-AndrewMultilingualNeural` (male), `en-GB-SoniaNeural`, `en-GB-RyanNeural`. This free service is not guaranteed for commercial use: for client videos or ads, suggest ElevenLabs (paid plan) or their own voice.
- **ElevenLabs**: `python3 tools/voix.py --liste-elevenlabs` lists their voices. Always show the `--cout` line and wait for their OK before `--oui`. Default model `eleven_multilingual_v2` (`--modele` to change). Commercial use depends on their ElevenLabs plan.
- **Their own voice**: a voice memo, MP3, M4A or WAV. The script must match what they say. Ask them to pause about one second between paragraphs: the tool aligns each scene on these pauses. For perfect timing: `pip install faster-whisper` (once). Loudness is normalised automatically.
- **Speed**: `--vitesse 1.08` by default. Saved in `projet.json` → `voix.vitesse`.
- The choice is saved in `projet.json` → `voix.fournisseur` and `voix.id`: next time, `python3 tools/voix.py <project>` is enough.
- Do not regenerate the voice if the script has not changed.
