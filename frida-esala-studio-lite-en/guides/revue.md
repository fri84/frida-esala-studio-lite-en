# Checking your work (mandatory)

1. **Mockups**: `node tools/studio.mjs maquettes <project>` (add `--zones` to see in red the areas hidden by the Instagram/TikTok interface). Read `maquettes/planche.jpg` yourself. Criteria, image by image:
   - readable in one second on a phone, no word cut off;
   - one idea on screen, matching what the voice says;
   - nothing important in the red zones; no ⚠ in the report;
   - captions do not cover scene text;
   - two consecutive scenes do not look alike.
2. **Draft**: `node tools/studio.mjs video <project> --brouillon`. Extract 4 to 6 frames around scene changes and look: no jump, no gap, no overlap. Times are in `build/beats.txt`.
3. **Listen**: the voice starts immediately, the sounds do not cover the voice (`"sons": "discrets"` or `false` in `projet.json` otherwise).
4. **Export**: once, when everything is clean.

If "error while drawing" appears: fix the faulty scene before going further.
