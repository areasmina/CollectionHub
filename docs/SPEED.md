# Big-collection speed test

Tidy-up step 9 (Dec 2, 2026). `npm run test:speed` fills the app with a big binder and times what a person waits for on
the main screens (`perf/speed.spec.ts`). Scryfall and EDHREC are mocked, so network time is not counted: this is the
app's own work plus the browser drawing it. It is not part of CI, because timings depend on the machine. Run it by hand
before and after any change that could slow big binders, and compare against the table below.

- **Test binder:** 10,000 binder rows, 6,000 different cards, 150 commanders, 25 decks of 100 cards.
- **Phone:** Pixel 7 screen with the CPU slowed 4×, standing in for a mid-range Android phone.
- **Desktop:** a 1440 × 900 window at full speed.
- **Where:** Claude's cloud container. Treat the numbers as relative, not exact.

## Baseline (main after #146)

| What you wait for | Phone | Desktop |
| --- | --- | --- |
| Discover: first commander tiles | 2.2 s | 1.1 s |
| Discover, first visit: every tile has its % owned (150 EDHREC pages, paced 20 a second on purpose) | 26 s | 8 s |
| Discover, later visits (EDHREC pages saved): every % owned | 2.2 s | 2.2 s |
| Discover: search one commander | 0.4 s | 0.1 s |
| Collection: first cards | 1.9 s | 1.1 s |
| Collection: search one card (first 100 showing) | 2.3 s | 0.4 s |
| Collection: first SHOW MORE (+200 cards) | 0.9 s | 0.7 s |
| Collection: last SHOW MORE (going from 9,800 to 10,000 cards) | 12.5 s | 1.9 s |
| Collection: SHOW MORE 50 times until all 10,000 cards show | about 5 min | 62 s |
| Collection: search one card (all 10,000 showing) | 10.3 s | 1.4 s |
| My Decks: deck tiles | 1.9 s | 0.7 s |
| Deck page: the deck's cards | 1.4 s | 0.5 s |
| Memory in use at the end (all 10,000 cards drawn) | 464 MB | 414 MB |

## Faster big Collection (Dec 2): before and after

Once the Collection grid shows more than 400 cards, it draws only the rows near the screen; two empty spacers of the
right height stand in for the rest, so the page looks and scrolls the same (`src/features/collection/rowWindow.ts`,
checked by `e2e/huge-binder.spec.ts`). Both columns were run the same day, same machine, with the same test; the test now
waits for the cards-left count to drop instead of counting cards on the page, since that count no longer grows.

| What you wait for | Phone before | Phone after | Desktop before | Desktop after |
| --- | --- | --- | --- | --- |
| Collection: last SHOW MORE (9,800 to 10,000 cards) | 12.6 s | 0.8 s | 2.5 s | 0.5 s |
| Collection: SHOW MORE 50 times until all 10,000 show | 413 s | 52 s | 89 s | 26 s |
| Collection: search one card (all 10,000 showing) | 11.5 s | 0.6 s | 1.7 s | 0.1 s |
| Collection: first SHOW MORE (+200 cards) | 1.2 s | 1.2 s | 1.0 s | 0.6 s |
| Cards actually drawn with all 10,000 showing | 10,000 | 66 | 10,000 | 168 |
| Memory in use at the end | 239 MB | 62 MB | 335 MB | 51 MB |

Discover, My Decks and the deck page did not change (differences are run-to-run noise, up to about a second).

## What it shows (before the fix)

- Discover, My Decks and the deck page stay quick even with a big binder.
- The slow spot is the Collection once thousands of cards are on screen. Every SHOW MORE gets slower as the list
  grows, and a search with everything showing waits for the browser to clear thousands of cards.
- A browser profile of the search and of a SHOW MORE press shows the time going mostly to the browser itself
  (styling, laying out and drawing card tiles: about 60–70% of it), not to the app's search or sorting code.
- The search also re-sorts the whole binder on every change, because sorting and searching share one calculation in
  `CollectionView.tsx`. This is small next to the drawing cost, but free to fix.
- The first Discover visit is slow on purpose: EDHREC is asked for at most 20 pages a second. Later visits read the
  saved pages.
