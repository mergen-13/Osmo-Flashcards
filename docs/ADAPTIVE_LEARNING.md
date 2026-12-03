# Adaptive learning in Zekimo

How a study session decides what to ask, how it asks it, and what counts as progress.

## Question types

- **Multiple choice** (most questions): pick the meaning out of 4.
- **Typed recall** (~30%): type the answer from memory. Only used for words the learner has
  already got right once, and only when the answer is short Latin-script text (Japanese answers and
  long definitions stay multiple choice). Never the same type 3 times in a row. If the learner is
  struggling with typing in this session, it is asked less often.
- **New words** are shown first with their meaning and example ("Got it"), then quizzed after a
  couple of other cards.

Typed answers are graded in `src/lib/answerCheck.ts` without AI: case, spaces and punctuation are
ignored, every listed meaning is accepted (`to eat, consume`), articles and `to` are optional.
Missing accents or one small typo is a **near miss**: accepted, the correct spelling is shown, but
it only gets recognition credit. Typing another meaning of the same word (banco → bench when the
card is "bank") is also a near miss.

## Scheduling (`src/lib/fsrs.ts`)

Every card keeps its own FSRS memory state (stability, difficulty, retrievability, lapses):

| Answer | FSRS rating | Effect |
| --- | --- | --- |
| Wrong | Again | Answer shown at once, stability drops, lapse counted, card returns once in this session (after 3 other cards) and again soon after |
| Multiple choice right, card already in review and typable | Hard | Interval grows slowly (~1.2–1.5×) |
| Typed right (or any right answer on a new/learning card) | Good | Interval grows ~2–3× |

So recognising a word never pushes it far into the future; it has to be typed eventually.

Each card also stores its history (`src/lib/mastery.ts → recordAnswerStats`): first seen, typed /
choice / wrong counts, current streak, last 12 answers, days with a correct answer, longest gap
bridged.

## Mastery stages

| Stage | Rule |
| --- | --- |
| New | never studied |
| Introduced | seen, never right yet |
| Developing | right at least once |
| Familiar | right on 2+ separate days, including a typed answer |
| Secure | right on 3+ separate days, typed, and once after a gap of 7+ days |
| Long-term | secure, and right again after 21+ days |

A wrong latest answer holds a card at Developing. Cards that can't be typed need one extra day
instead of the typed answer. Progress bars count **Secure** words only.

## Levels → chapters → sets

Each level's words are sorted by frequency (common words first) and split into sets of ~20 and
chapters of ~100, sized from the real word count (15,000 words → 750 sets, 150 chapters). Inside a
set, words from the same topic are spread apart. The next set's new words open once ~80% of the
current set is Developing or better; earlier words keep coming back for review.

## Sessions (`src/lib/sessionPlanner.ts`)

- Size = the daily goal (max 20). New words per day: 8 (goal 10), 10 (20), 15 (30), 20 (50),
  15 (unlimited). With nothing due, the session is filled with new words.
- Mix: ~55% due reviews (highest priority first), ~20% weak words, ~25% new words.
- `weakness = 0.5·recent error rate + 0.25·lapses + 0.25·difficulty`,
  `priority = 0.6·weakness + 0.4·overdue ratio`.
- Order: 2–3 easy reviews → first new words → reviews mixed with weak words (never two weak in a
  row) → more new words → the rest. Hundreds of overdue cards are worked through over several
  normal-length sessions.

## Summary screen

New words, reviewed, correct, words needing practice, words that moved up a stage, XP, questions,
missed, minutes, level progress (secure / total, newly secured), current set progress and the next
5% milestone. Typed recall earns +5 XP on top of the normal answer XP.

## Sync

Progress is still synced as one workspace document per user. When signing in, card states from
this device and the cloud are merged per card (the newer review wins), so offline study on one
device is not overwritten.
