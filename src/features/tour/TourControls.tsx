import { useState } from 'react';
import { haptic } from '../../lib/haptics';
import { setTourState, startTour, tourState } from '../../lib/tour';

/** The tour's off switch and replay button (Override OS step 10), shared by the binder menu (Options) and the island's
 *  sync menu. Off: it never starts or asks on its own. On: it is offered again the next time the app opens. */
export function TourControls({ variant, onReplay }: { variant: 'menu' | 'island'; onReplay?: () => void }) {
  const [on, setOn] = useState(() => tourState() !== 'off');
  const flip = () => {
    haptic('select');
    setTourState(on ? 'off' : 'new');
    setOn(!on);
  };
  const replay = () => {
    haptic('open');
    onReplay?.();
    startTour();
  };
  if (variant === 'menu')
    return (
      <>
        <button role="menuitemcheckbox" aria-checked={on} onClick={flip}>
          {on ? '◉' : '○'} Tour {on ? 'on' : 'off'}
        </button>
        <button role="menuitem" onClick={replay}>
          REPLAY THE TOUR <small>6 steps</small>
        </button>
      </>
    );
  return (
    <div className="id-sync-act-row id-tour-row" role="group" aria-label="Tour">
      <button type="button" className="id-btn-act" role="switch" aria-checked={on} onClick={flip}>
        TOUR {on ? 'ON' : 'OFF'}
      </button>
      <button type="button" className="id-btn-act" onClick={replay}>
        REPLAY TOUR
      </button>
    </div>
  );
}
