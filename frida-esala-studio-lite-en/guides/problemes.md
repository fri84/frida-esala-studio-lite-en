# Common problems

| Message | Fix |
|---|---|
| `Cannot start the render browser` | `npm run navigateur` in the skill folder. On a company computer: `FES_CHROME=<path to Chrome>` |
| `ffmpeg not found` | Mac: `brew install ffmpeg` · Windows: `winget install Gyan.FFmpeg`, then reopen the terminal |
| `The free voice needs the edge-tts package` | `npm run python` |
| `ElevenLabs refused the request (401)` | invalid key or missing "Text to Speech" permission: create a new one |
| `(402)` or `quota` | out of ElevenLabs credits: free voice or their own voice |
| `No timing yet` | run `voix.py` (with `--fournisseur estimation` for mockups) |
| `The timing is estimated` on export | generate the real voice, or `--sans-voix` for a silent video |
| `scenes.js cannot be read` | syntax error: missing comma or brace, straight quote inside a text (use ’) |
| ⚠ `outside the safe zone` | shorten the text or switch to a lighter scene type |
| Black screen / shifted text | a non-numeric value in `chiffre`, `barres` or `jauge` |
| Emojis look different from the mockup | each computer has its own emojis (Apple, Windows, Google): this is normal |

Always: read the message, fix the cause, run `node tools/studio.mjs verifier` again if it looks like an install issue.
