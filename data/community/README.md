# Featured community decks

Decks in this folder appear under **Decks → Featured decks** on the site.

- `index.json` lists them: `id`, `file`, `title`, `description`, `direction`
  (`tr-tr` for TYT/AYT, `en-en` for SAT definitions, or a language pair such as `es-en`),
  `level` (e.g. `TYT`, `AYT`, `SAT`, `A1`), `author`, `count`, optional `cover` image file.
- Each deck file is `{ "cards": [{ "front": "...", "back": "...", "image": "optional-file.jpg" }] }`.
