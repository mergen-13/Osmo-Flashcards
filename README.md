# Zekimo

Zekimo is a flashcard app with ready-made decks: multiple-choice cards, FSRS spaced repetition (`ts-fsrs`), daily goals and streaks, leagues, and decks you can make, share and publish. It has courses for Spanish, French, Japanese and English ↔ Turkish, an English/Turkish interface, and light and dark modes.

**Levels follow each language's real scale:** CEFR A1–C2 for European languages, JLPT N5–N1 for Japanese, TOPIK 1–6 for Korean and HSK 1–6 for Chinese (see `src/lib/levels.ts`).

**Accounts are optional.** Guests keep everything in the browser. To switch on accounts, cloud sync and community publishing, follow [docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md).

---

## 1. Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4 (`npm run build` outputs pure static files in `dist/`).
- **Persistence:** Runs 100% locally in your browser using `localStorage` and `IndexedDB`, plus pre-split static JSON shards in `/public/data/spanish/`.
- **Server-Side Dataset Fetch:** Node/Express server (`server.ts`) + CLI script (`scripts/fetch_github_spanish.ts`) fetch public GitHub Spanish vocabulary datasets via standard server-side `fetch()`, preserve the raw original files under `data/github/`, and prepare normalized JSON corpora under `data/processed/`.
- **No environment variables required:** Zekimo builds and runs with no keys at all. Optional extras (donation link, Supabase accounts) are configured in `.env`. See `.env.example`.

---

## 2. Public Spanish Vocabulary Datasets (GitHub Server-Side Fetch)

Original dataset files are downloaded directly from GitHub via server-side `fetch()`, preserved verbatim in `data/github/`, and processed into normalized Zekimo entries in `data/processed/`:

- **`doozan/spanish_data`** (`CC-BY-SA-3.0` / `CC-BY-SA-4.0`, derived from Wiktionary + HermitDave `FrequencyWords`)
  - Preserved originals: `data/github/doozan-spanish-data/{README.md, LICENSE, frequency.csv, es_merged_50k.txt, es-en.data}`
  - Prepared output: `data/processed/doozan_spanish_prepared.json`
- **`GreenAnts/Spanish-Vocabulary`** (`Word_Lists/*.JSON`)
  - Preserved originals: `data/github/greenants-spanish-vocabulary/{README.md, Word_Lists/*.JSON}`
  - Prepared output: `data/processed/greenants_spanish_prepared.json`

To refresh or re-download from GitHub via CLI:
```bash
npm run fetch:spanish
```
Or via the running server (`POST /api/datasets/github-spanish/sync`, `GET /api/datasets/github-spanish`).

---

## 3. Vocabulary Dataset Format & Level Splitting

Zekimo ships with `data/vocab_starter.json` (`CC0-1.0` starter corpus covering `A1`–`C2` for `es↔en` and `en↔tr`), templates in `data/vocab_template.csv` and `data/vocab_template.json`, and pre-split Spanish `A1`–`C2` JSON shards in `public/data/spanish/`.

**CSV Columns:**
```csv
language,canonical_word,part_of_speech,gender,article,cefr_level,semantic_domain,sense_index,definition_note,example_sentence,target_language,translation_text,example_translation
```

**Splitting a Spanish Frequency CSV (`A1`–`C2`):**
- In-app: Open the **Languages → Spanish** tab and upload any CSV with columns `Level,Spanish,English,Type,Frequency rank,Source` (stored locally in `IndexedDB`).
- Static shards (CLI):
  ```bash
  npm run split:spanish -- path/to/spanish-15k.csv
  ```
  Generates `public/data/spanish/manifest.json` and `a1.json`–`c2.json` (then run `scripts/fill_frequency_ranks.py` so every word has a frequency rank). Legacy `A0`/`C3` rows are folded into `A1`/`C2`.

---

## 4. Local Development, Build & Tests

```bash
npm install
npm run dev           # Start Express + Vite dev server on port 3000
npm run fetch:spanish # Download & prepare public Spanish datasets from GitHub
npm run lint          # TypeScript type-check
npm test              # Run Vitest unit tests
npm run build         # Build production static bundle in dist/
npm start             # Serve production build via Node on port 3000
```

## 5. Reading courses (alphabets and other writing systems)

Kana, Russian, Greek (modern and ancient), Arabic, Hindi, Korean and Chinese each have:
letter decks with a sound hint and an example word, a look-alikes drill, a deck of words to
sound out (mostly words the learner already knows) and a first vocabulary. Lessons unlock in
that order. Letter decks also have a **Chart** button that shows the whole alphabet at once.

The lists are plain text in `scripts/script_courses/` (one card per line) and were written for
Zekimo. To change a card, edit the text file and rebuild:

```bash
python3 scripts/build_script_courses.py            # writes public/data/scripts/*.json
python3 scripts/build_script_courses.py --check    # also spell-checks against Wiktionary word lists
python3 scripts/add_kana_strokes.py                # kana stroke order (needs a KanjiVG checkout)
```

Card ids are made from the card's front text, so editing a meaning or note keeps learners'
progress; changing the front text makes it a new card.

## 6. Testing a change before it goes live

Pushing to `main` or `osmo-redesign` publishes the site. To try something first, push it to a
branch named `preview/<anything>`: the **Preview build** workflow builds it and puts the result
on the `preview-build` branch, which you can download and open locally. Nothing on the live
site changes until the branch is merged.
