import { lazy, Suspense } from 'react';

import { useI18n } from '../../../i18n';

import { loadDatePickerModal } from './gridDatePickerUtils';

const DatePickerModal = lazy(loadDatePickerModal);

type GridDatePickerProps = {
  /** The day it opens on: "2026-11-20". */
  value: string;
  onClose: () => void;
  onSelect: (value: string) => void;
};

/**
 * The calendar for a day of the planner, loaded on first use: from the date button under the grid
 * and from the date in the meeting's card. Shown while it is rendered.
 */
export default function GridDatePicker({ value, onClose, onSelect }: GridDatePickerProps) {
  const { language, t } = useI18n();

  return (
    <Suspense fallback={null}>
      <DatePickerModal
        dateLabel={t('timeZoneConverter.dateLabel')}
        isOpen
        language={language}
        value={value}
        onClose={onClose}
        onSelectDate={onSelect}
      />
    </Suspense>
  );
}
