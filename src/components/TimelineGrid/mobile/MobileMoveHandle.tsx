import { Move } from 'lucide-react';
import type { RefObject } from 'react';

import { useI18n } from '../../../i18n';

type MobileMoveHandleProps = {
  handleRef: RefObject<HTMLButtonElement | null>;
};

/**
 * Drags the whole frame along the time on a phone, where the frame itself scrolls the grid. It sits
 * across the frame from the folded selection card and goes along with it (see
 * useMobileSelectionCardPosition); the grid's controller takes its drags (`data-grid-move`).
 */
export default function MobileMoveHandle({ handleRef }: MobileMoveHandleProps) {
  const { t } = useI18n();

  return (
    <button
      ref={handleRef}
      className="timelineGridMoveHandle"
      type="button"
      aria-label={t('common.moveSelection')}
      data-grid-move
    >
      <Move
        size={14}
        aria-hidden="true"
      />
    </button>
  );
}
