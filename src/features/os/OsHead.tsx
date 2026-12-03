import { BrandMark } from '../brand/BrandMark';

/** OVERRIDE // OS screen head (the mockup's `cz-hd` + kicker): the wordmark with the real BrandMark and the volt V2
 *  stamp, a quiet telemetry line on the right (binder // cards), then the screen's numbered volt kicker
 *  ("01 // DISCOVER COMMANDERS · 14 READY") with an optional figure on the right (a value, a stamp). */
export function OsHead({ tele, kicker, aside }: { tele: string; kicker: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="os-head">
      <div className="os-hd">
        <span className="os-wm" aria-hidden="true">
          <BrandMark size={24} />
          <span>
            <span className="os-wm-light">COLLECTION</span>
            <strong className="os-wm-bold">HUB</strong>
          </span>
        </span>
        <span className="os-mono os-tele">{tele}</span>
      </div>
      <div className="os-kick">
        <span className="os-mono">{kicker}</span>
        {aside}
      </div>
    </div>
  );
}

/** "MAIN // 2,423 CARDS": the binder's name and how many cards it holds. */
export const teleLine = (binder: string, cards: number) => `${(binder || 'MAIN').toUpperCase()} // ${cards.toLocaleString('en-US')} CARDS`;
