# The brand kit

File: `~/.config/frida-esala-studio/marque.json` (for all their videos) or `marque.json` in a project (for one client: it takes priority).

```json
{
  "nom": "Studio Lumiere",
  "pseudo": "@studiolumiere",
  "cta": "Follow for more",
  "filigrane": true,
  "appliquerCouleurs": true,
  "couleurs": { "accent": "#C8A24A", "accent2": "#1B1B1B" }
}
```
- `pseudo`: shown discreetly at the top of each video (`filigrane`) and large on the end screen (`cta`).
- `appliquerCouleurs`: replaces the format's colours with the brand's. Possible keys: `bg`, `fg`, `accent`, `accent2`, `muted`, `carte`, `carteFg`, `surAccent` (text on the accent). Check contrast on a mockup.
- For an agency handling several clients: one folder per client, each with its `marque.json`.

Create it with them in 3 questions: their @, their closing line, their 1 or 2 colours (or a logo / screenshot to pick them from). Then make a mockup for them to approve.
