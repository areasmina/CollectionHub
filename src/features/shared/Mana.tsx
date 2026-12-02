import { symbolInfo } from '../../lib/mana';

/** One mana symbol, Scryfall's own picture (saved in the app). Decorative when a parent already says it in words
 *  (`quiet`), otherwise it carries its meaning ("one white mana") as its alt text. Unknown symbols show as text. */
export function ManaSymbol({ sym, size = 16, quiet, className }: { sym: string; size?: number; quiet?: boolean; className?: string }) {
  const info = symbolInfo(sym);
  const label = sym.replace(/[{}]/g, '');
  if (!info) return <span className={`manasym text ${className ?? ''}`.trim()} aria-hidden={quiet || undefined}>{label}</span>;
  return (
    <img
      className={`manasym ${className ?? ''}`.trim()}
      src={info.src}
      width={size}
      height={size}
      alt={quiet ? '' : info.en}
      title={info.en}
      draggable={false}
      loading="lazy"
      decoding="async"
    />
  );
}
