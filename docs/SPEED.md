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

## Faster LIST and smoother scrolling (Dec 4): before and after

`npm run test:speed` now also runs `perf/scroll.spec.ts`: with all 10,000 cards showing it scrolls the grid, then the
list, at a steady 2,000 px a second for 6 seconds and times every frame (a frame over 50 ms is a visible hitch; 16.7 ms is
perfectly smooth), and times switching to LIST. What changed:

- **LIST draws only the rows near the screen** too (`useListWindow` in `rowWindow.ts`), like the grid since Dec 2. Rows
  are not all the same height (long names wrap, "in N decks" adds a line), so each drawn row is measured and remembered;
  checked by `e2e/huge-binder.spec.ts` (rows in order, no gaps, first to last, search).
- **A tile is drawn again only when something on it changed** (`GridTile` / `ListRow` in `CardsView.tsx`): before, every
  tile on screen was rebuilt each time a new row scrolled into view.
- **One price formatter** (`cad` in `lib/prices.ts`), built once instead of on every price shown. Same text.

Both columns: same day, same machine, same test; timings vary from run to run by roughly 10%. The speed test also gained one fix: it switches the new-user tour off
(it covered the page and blocked SHOW MORE).

| What you wait for | Phone before | Phone after | Desktop before | Desktop after |
| --- | --- | --- | --- | --- |
| Switch to LIST with all 10,000 showing | 39.2 s | 1.3 s | 5.6 s | 0.5 s |
| LIST scrolling: frames drawn in 6 s (more is smoother) | 2 | 93 | 10 | 358 |
| LIST scrolling: average frame | 2,225 ms | 65 ms | 615 ms | 16.7 ms |
| Grid scrolling: average frame | 97 ms | 93 ms | 27.3 ms | 26.6 ms |
| Grid scrolling: JavaScript time in 6 s | 1,255 ms | 616 ms | 1,195 ms | 491 ms |
| Memory in use after the LIST test | 174 MB | 55 MB | 220 MB | 57 MB |
| Collection: SHOW MORE until every card shows | 72 s | 55 s | 24 s | 22 s |

Desktop LIST scrolling is now perfectly smooth (60 frames a second). Grid scrolling on the slowed phone is still choppy:
its JavaScript halved, but most of each frame is the browser styling the newly drawn cards, and a browser trace shows why.
A Dynamic Island rule, `.forge-island-wrap:has(.fundo, .u-btn.primary.forge) …` (`island-forge.css`,
the os-14 part of `features/forge/forge.css`), makes the browser restyle every button on the page each time cards are added. Taking those
rules out in a single test run cut the average grid frame from 84 ms to 58 ms. Fixing it means changing how the Island marks that
state (a class set by code instead of `:has()`), so it is left for the design-system pass, which owns that CSS.
