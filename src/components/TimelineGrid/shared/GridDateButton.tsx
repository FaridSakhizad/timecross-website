import { CalendarDays } from 'lucide-react';
import { useState } from 'react';

import { useI18n } from '../../../i18n';
import { getIntlLocale } from '../../../i18n/intlLocale';
import { formatInTimezone } from '../../../utils/abstractTimezone';
import { preload } from '../../../utils/preload';
import { getZonedDateParts } from '../../../utils/time';

import GridDatePicker from './GridDatePicker';
import { formatDateValue, loadDatePickerModal } from './gridDatePickerUtils';

type GridDateButtonProps = {
  /** The hour in the middle of the grid. */
  date: Date;
  timezone: string;
  disabled?: boolean;
  /** Without the weekday, "Nov 13", for narrow toolbars. */
  compact?: boolean;
  onSelect?: (value: string) => void;
};

/**
 * The day in the middle of the grid, "Fri, Nov 13", with the year only when it is not this year:
 * "Fri, Jan 8, 2027". A click picks another one.
 */
export default function GridDateButton({ date, timezone, disabled = false, compact = false, onSelect }: GridDateButtonProps) {
  const { language, t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const parts = getZonedDateParts(timezone, date);
  const isThisYear = getZonedDateParts(timezone, new Date()).year === parts.year;
  const label = formatInTimezone(date, timezone, getIntlLocale(language), {
    ...(compact ? {} : { weekday: 'short' }),
    day: 'numeric',
    month: 'short',
    ...(isThisYear ? {} : { year: 'numeric' }),
  });

  return (
    <>
      <button
        className="widgetHeaderButton widgetHeaderButton_label"
        type="button"
        aria-label={`${t('timeZoneConverter.dateLabel')}: ${label}`}
        disabled={disabled || !onSelect}
        onPointerEnter={() => preload(loadDatePickerModal)}
        onFocus={() => preload(loadDatePickerModal)}
        onClick={() => setIsOpen(true)}
      >
        <CalendarDays
          size={16}
          aria-hidden="true"
        />
        {label}
      </button>
      {isOpen && onSelect && (
        <GridDatePicker
          value={formatDateValue(parts)}
          onClose={() => setIsOpen(false)}
          onSelect={onSelect}
        />
      )}
    </>
  );
}
