import './eventSummaryTable.css';

import { usePreferences } from '../../../hooks/usePreferences';
import { useI18n } from '../../../i18n';
import { getIntlLocale } from '../../../i18n/intlLocale';
import { cx } from '../../../utils/classNames';

import { formatEventDate, formatEventDuration, getEventSummaryRow } from './eventSummary';

type EventSummaryDateProps = {
  start: number;
  end: number;
  /** The visitor's time zone: the date and the hours are in it. */
  browserTimezone: string;
};

type EventSummaryDateLineProps = EventSummaryDateProps & {
  /** With this, the date is a button: it opens the calendar to move the meeting to another day. */
  onDateClick?: () => void;
};

type EventSummaryTableProps = EventSummaryDateProps & {
  cities: {
    id: string;
    name: string;
    timezone: string;
  }[];
  /** With these, every city has a checkbox: whether the meeting is for it. */
  participantIds?: ReadonlySet<string>;
  onParticipantChange?: (cityId: string, included: boolean) => void;
};

/** How a summary writes dates and times: in the visitor's language, clock and time zone. */
function useSummaryOptions(browserTimezone: string) {
  const { language } = useI18n();
  const { timeFormat } = usePreferences();

  return { locale: getIntlLocale(language), timeFormat, referenceTimezone: browserTimezone };
}

/** A meeting on one line in the visitor's own time: "Sun, Nov 22 · 20:00 – 03:30 · 7h 30m". */
export function EventSummaryDate({ start, end, browserTimezone, onDateClick }: EventSummaryDateLineProps) {
  const { t } = useI18n();
  const options = useSummaryOptions(browserTimezone);
  const event = { start, end };
  const date = formatEventDate(event, options);

  return (
    <p className="eventSummary-date">
      {onDateClick
        ? (
            <button
              className="eventSummary-dateButton"
              type="button"
              aria-label={`${t('timeZoneConverter.dateLabel')}: ${date}`}
              onClick={onDateClick}
            >
              {date}
            </button>
          )
        : date}
      {'  ·  '}
      {getEventSummaryRow(event, '', browserTimezone, options).time}
      {'  ·  '}
      {formatEventDuration((end - start) / 60_000, t)}
    </p>
  );
}

/**
 * A meeting at its shortest, for the folded card: start, end and length in the visitor's own time,
 * the minutes always shown: "20:00 – 03:30 · 7h 30m", "09:00 – 10:00 · 1h 0m".
 */
export function EventSummaryShort({ start, end, browserTimezone }: EventSummaryDateProps) {
  const { t } = useI18n();
  const options = useSummaryOptions(browserTimezone);

  return (
    <>
      <span className="selectionCard-previewDate">{getEventSummaryRow({ start, end }, '', browserTimezone, options).time}</span>
      <span  className="selectionCard-previewDuration">{formatEventDuration((end - start) / 60_000, t, { alwaysMinutes: true })}</span>
    </>
  );
}

/** A meeting's start and end in every city: "Madrid 16:00 – 18:00". Its date line is EventSummaryDate. */
export default function EventSummaryTable({
  start,
  end,
  cities,
  browserTimezone,
  participantIds,
  onParticipantChange,
}: EventSummaryTableProps) {
  const options = useSummaryOptions(browserTimezone);
  const rows = cities.map((city) => ({ city, ...getEventSummaryRow({ start, end }, city.name, city.timezone, options) }));

  return (
    <div className="eventSummary-times">
      {rows.map(({ city, ...row }, index) => (
        <div
          className={cx('eventSummary-row', participantIds && !participantIds.has(city.id) && 'isExcluded')}
          // A list may have one city twice ("Office" and "Home"): the position tells them apart.
          key={index}
        >
          <div className="eventSummary-city">
            {participantIds && onParticipantChange
              ? (
                  <label className="eventSummary-choice">
                    <input
                      type="checkbox"
                      checked={participantIds.has(city.id)}
                      onChange={(event) => onParticipantChange(city.id, event.target.checked)}
                    />
                    {row.name}
                  </label>
                )
              : row.name}
          </div>
          <div className="eventSummary-time">
            {row.otherDay && <span className="eventSummary-day">{row.otherDay}</span>}

            {row.time}
          </div>
        </div>
      ))}
    </div>
  );
}
