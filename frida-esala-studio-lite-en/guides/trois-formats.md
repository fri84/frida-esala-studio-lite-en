# Their topic in 3 styles

Before any voice, they see their own topic. This is the moment they choose.

1. From the topic, pick **3 very different formats** (`guides/formats.md`), one line each on why. If they post with a fixed style (channel log, brand kit), say so.
2. Write the hook (one sentence, with one *stressed* word).
3. For each format, a sketch project:
   ```
   node tools/studio.mjs nouveau <videos>/<slug>/croquis/<format> --format <format>
   # write the hook in script.txt and ONE scene in scenes.js (titre or chiffre, about THEIR topic)
   python3 tools/voix.py <sketch project> --fournisseur estimation
   node tools/studio.mjs maquettes <sketch project>
   ```
4. Look at each image yourself and fix it (cut text, empty scene).
5. Show the 3 images numbered 1, 2, 3: "Tell me the number." Say they are still images.
6. Their number decides. The chosen sketch becomes the first scene of the real project.
