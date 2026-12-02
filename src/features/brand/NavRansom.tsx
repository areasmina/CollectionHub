import { memo } from 'react';
import { NAV_FONTS, NAV_PAPERS, navTiles } from './navRansomGlyphs';

/** The active nav tab's label as cut-out ransom tiles (OVERRIDE // OS). Decorative: the tab's plain label stays in the
 *  button for screen readers and text, so the tiles are aria-hidden and draw their letter from data-l. Every tile has
 *  the same width, so the tab's width is known ahead and the island can make room smoothly. */
export const NavRansom = memo(function NavRansom({ text, seed }: { text: string; seed: number }) {
  return (
    <span className="navransom" aria-hidden="true">
      {navTiles(text, seed).map((t, i) => (
        <i
          key={i}
          data-l={t.ch}
          style={{
            background: NAV_PAPERS[t.paper][0],
            color: NAV_PAPERS[t.paper][1],
            fontFamily: NAV_FONTS[t.font],
            transform: `rotate(${t.rot}deg)`,
            animationDelay: `${t.delay}s`,
          }}
        />
      ))}
    </span>
  );
});
