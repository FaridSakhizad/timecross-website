import './selectionCard.css';

import { Check, Link2, Pencil, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type Ref } from 'react';
import { Link } from 'react-router';

import { trackEvent } from '../../../analytics';
import { FEATURES, SITE_NAME } from '../../../config';
import { useI18n } from '../../../i18n';
import { getCanonicalLanguagePath } from '../../../i18n/languageRouting';
import { PAGES } from '../../../routes';
import type { StoredCity } from '../../../settings';
import { cx } from '../../../utils/classNames';
import { getZonedDateParts } from '../../../utils/time';

import EventSummaryTable, { EventSummaryDate, EventSummaryShort } from './EventSummaryTable';
import { MAX_EVENT_TITLE_LENGTH } from './eventUrlState';
import GridDatePicker from './GridDatePicker';
import { formatDateValue } from './gridDatePickerUtils';
import type { SelectedGridSlot } from './gridSelection';
import { useMeetingDraft } from './useMeetingDraft';

type SelectionCardProps = {
  cities: StoredCity[];
  hours: SelectedGridSlot[];
  browserTimezone: string;
  /** Who the meeting is for: the selected cities still checked in its list. */
  participantIds: ReadonlySet<string>;
  onParticipantChange: (cityId: string, included: boolean) => void;
  /** Its view places it: the card's position is not part of its props. */
  cardRef?: Ref<HTMLDivElement>;
  /** Folded into an icon: the title and the rest are kept for when it opens again. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Drops the selection, and the card with it. */
  onClear: () => void;
  /**
   * Set for a meeting from a link, shown as it came: its title and cities as they are, and this in
   * place of the clear button.
   */
  onEdit?: () => void;
  /** The title it starts with: a meeting from a link has its own. */
  initialTitle?: string;
  /** Moves the meeting to another day ("2026-11-20"): its date opens the calendar. None for a meeting from a link. */
  onDateSelect?: (value: string) => void;
  /** On a phone: the folded card's button takes the phone's look (see mobile/style.css). */
  mobile?: boolean;
};

/**
 * What the selected hours are, next to the selection: an optional title, the date, the start and
 * end in every selected city, then what to do with them. Nothing is created until one of the
 * actions is chosen.
 */
export default function SelectionCard({
  cities,
  hours,
  browserTimezone,
  participantIds,
  onParticipantChange,
  cardRef,
  collapsed,
  onCollapsedChange,
  onClear,
  onEdit,
  initialTitle,
  onDateSelect,
  mobile = false,
}: SelectionCardProps) {
  const { language, t } = useI18n();
  const meeting = useMeetingDraft({
    cities,
    hours,
    browserTimezone,
    participantIds,
    initialTitle,
    isFromLink: Boolean(onEdit),
  });
  const { span, calendarEvent } = meeting;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [isDatePickerOpen, setDatePickerOpen] = useState(false);
  const shouldFocusToggle = useRef(false);

  // The button pressed is gone with the view it was in: the focus moves to its counterpart.
  useEffect(() => {
    if (shouldFocusToggle.current) {
      shouldFocusToggle.current = false;
      toggleRef.current?.focus();
    }
  }, [collapsed]);

  if (!span) {
    return null;
  }

  const toggleCollapsed = () => {
    shouldFocusToggle.current = true;
    onCollapsedChange(!collapsed);
  };

  const className = cx(
    'selectionCard',
    collapsed && 'selectionCard_collapsed',
  );

  if (collapsed) {
    return (
      <div
        ref={cardRef}
        className={className}
        data-grid-selection-card
      >
        <button
          ref={toggleRef}
          className={cx('selectionCard-expand', mobile && 'selectionCard-expand_mobile')}
          type="button"
          aria-label={t('common.expandSelectionCard')}
          data-tooltip={t('common.expandSelectionCard')}
          onClick={toggleCollapsed}
        >
          <EventSummaryShort
            start={span.start}
            end={span.end}
            browserTimezone={browserTimezone}
          />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={className}
      data-grid-selection-card
    >
      <button
        ref={toggleRef}
        className="selectionCard-close"
        type="button"
        aria-label={t('common.collapseSelectionCard')}
        data-tooltip={t('common.collapseSelectionCard')}
        onClick={toggleCollapsed}
      >
        <i className="selectionCard-close-icon" />
      </button>

      <div className="selectionCard-header">
        {onEdit && (
          <p className="selectionCard-title">{meeting.title || t('sharedEvent.defaultTitle')}</p>
        )}

        {!onEdit && (
          <input
            className="selectionCard-title"
            value={meeting.title}
            maxLength={MAX_EVENT_TITLE_LENGTH}
            placeholder={t('sharedEvent.titleLabel')}
            aria-label={t('sharedEvent.titleLabel')}
            autoComplete="off"
            onChange={(event) => meeting.changeTitle(event.target.value)}
          />
        )}
        <EventSummaryDate
          start={span.start}
          end={span.end}
          browserTimezone={browserTimezone}
          onDateClick={onDateSelect && (() => setDatePickerOpen(true))}
        />
        {isDatePickerOpen && onDateSelect && (
          <GridDatePicker
            value={formatDateValue(getZonedDateParts(browserTimezone, new Date(span.start)))}
            onClose={() => setDatePickerOpen(false)}
            onSelect={onDateSelect}
          />
        )}
      </div>

      <div className="selectionCard-content">
        <EventSummaryTable
          start={span.start}
          end={span.end}
          cities={meeting.selectedCities}
          browserTimezone={browserTimezone}
          participantIds={participantIds}
          onParticipantChange={onEdit ? undefined : onParticipantChange}
        />
      </div>

      <div className="selectionCard-actions">
        <a
          className="selectionCard-action selectionCard-action_gCalendar"
          href={calendarEvent?.url}
          aria-disabled={!calendarEvent || undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('common.addToGoogleCalendar')}
          data-tooltip={t('common.addToGoogleCalendar')}
          onClick={() => meeting.openCalendar('googleCalendar')}
        />

        <a
          className="selectionCard-action selectionCard-action_outlook"
          href={meeting.outlookUrl}
          aria-disabled={!calendarEvent || undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('common.addToOutlook')}
          data-tooltip={t('common.addToOutlook')}
          onClick={() => meeting.openCalendar('outlook')}
        />

        <button
          className="selectionCard-action selectionCard-action_download"
          type="button"
          aria-label={t('common.downloadCalendarEvent')}
          data-tooltip={t('common.downloadCalendarEvent')}
          disabled={!calendarEvent}
          onClick={meeting.downloadEvent}
        />

        <button
          className={cx('selectionCard-action selectionCard-action_copy', meeting.isTextCopied && 'isCopied')}
          type="button"
          aria-label={meeting.textLabel}
          data-tooltip={meeting.textLabel}
          disabled={!calendarEvent}
          onClick={meeting.copyText}
        />

        {FEATURES.shareEvent && meeting.canLink && (
          <button
            className={cx('selectionCard-action selectionCard-action_link', meeting.isLinkCopied && 'isCopied')}
            type="button"
            aria-label={meeting.linkLabel}
            data-tooltip={meeting.linkLabel}
            disabled={!meeting.eventUrl}
            onClick={meeting.copyLink}
          >
            {meeting.isLinkCopied
              ? (
                  <Check
                    size={16}
                    aria-hidden="true"
                  />
                )
              : (
                  <Link2
                    size={16}
                    aria-hidden="true"
                  />
                )}
          </button>
        )}

        {onEdit && (
          <button
            className="selectionCard-action selectionCard-action_edit"
            type="button"
            aria-label={t('common.editMeeting')}
            data-tooltip={t('common.editMeeting')}
            onClick={onEdit}
          >
            <Pencil
              size={16}
              aria-hidden="true"
            />
          </button>
        )}

        {!onEdit && (
          <button
            className="selectionCard-action selectionCard-action_clear"
            type="button"
            aria-label={t('common.clearSelection')}
            data-tooltip={t('common.clearSelection')}
            onClick={onClear}
          >
            <X
              size={16}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* For whoever got the link: where it was made, and the way to a planner of their own. */}
      {onEdit && (
        <p className="selectionCard-promo">
          {/* The site's name in bold, wherever the language puts it. */}
          {t('sharedEvent.madeWith').split(SITE_NAME).map((part, index) => (
            <Fragment key={index}>
              {index > 0 && <strong>{SITE_NAME}</strong>}
              {part}
            </Fragment>
          ))}
          {' · '}
          <Link
            className="selectionCard-promoLink"
            to={getCanonicalLanguagePath(language, PAGES.grid.path)}
            onClick={() => trackEvent('shared_event_plan_own', {})}
          >
            {t('sharedEvent.planYourOwn')}
          </Link>
        </p>
      )}

      {meeting.errorKey && (
        <p
          className="selectionCard-error"
          role="alert"
        >
          {t(meeting.errorKey)}
        </p>
      )}
    </div>
  );
}
