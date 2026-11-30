import './HourClockPage.css';

import { useId, useState, useSyncExternalStore } from 'react';

import FAQ from '../components/FAQ';
import Footer from '../components/Footer';
import Header from '../components/Header';
import Seo from '../components/Seo';
import { useCurrentMinuteDate } from '../hooks/useCurrentMinuteDate';
import { useMobileWidgetLayout } from '../hooks/useMobileWidgetLayout';
import { useI18n } from '../i18n';
import { getCanonicalLanguagePath } from '../i18n/languageRouting';
import { PAGES } from '../routes';
import { cx } from '../utils/classNames';

import {
  HOURS,
  INITIAL_CLOCK_INPUT,
  changeClockField,
  format24h,
  get12hParts,
  getClockFieldsTime,
  parseClockInput,
  setClockFieldsTime,
  settleClockField,
  type ClockField,
  type ClockFields,
  type ClockFormats,
  type ClockTime,
  type Hour,
} from './hourClock';

const TABLE_HALVES = [HOURS.slice(0, 12), HOURS.slice(12)] as const;

const FAQ_IDS = ['midnight', 'noon', 'convert', 'military'] as const;

const subscribe = () => () => {};

/**
 * The visitor's current hour. Only the browser knows it: the server and the hydration pass render
 * the table without a highlighted row.
 */
function useCurrentHour() {
  const currentDate = useCurrentMinuteDate();
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);

  return isClient ? currentDate.getHours() : null;
}

export default function HourClockPage() {
  const { language, t } = useI18n();
  const fieldId = useId();
  const currentHour = useCurrentHour();
  // On a touch screen, a field opens the system's time picker instead of the keyboard.
  const usesTimePicker = useMobileWidgetLayout();

  // AM/PM in the language's spelling ("p. m." in Spanish): what people search for on this page.
  const format12h = (clockTime: ClockTime) => {
    const { time: clock, period } = get12hParts(clockTime);

    return `${clock} ${t(`hourClock.${period}`)}`;
  };

  const formats: ClockFormats = {
    h24: format24h,
    h12: format12h,
  };

  const [fields, setFields] = useState<ClockFields>(() => {
    const initialTime = parseClockInput(INITIAL_CLOCK_INPUT)!;

    return {
      h24: format24h(initialTime),
      h12: format12h(initialTime),
      edited: 'h24',
    };
  });

  const time = getClockFieldsTime(fields);
  const editedText = fields[fields.edited];

  const renderField = (field: ClockField, label: string, placeholder: string) => (
    <div className="hourClockConverter-field">
      <input
        id={`${fieldId}-${field}`}
        className="input hourClockConverter-input"
        aria-label={label}
        aria-hidden={usesTimePicker || undefined}
        type="text"
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        readOnly={usesTimePicker}
        tabIndex={usesTimePicker ? -1 : undefined}
        placeholder={placeholder}
        value={fields[field]}
        onChange={(event) => setFields((current) => changeClockField(current, field, event.target.value, formats))}
        onBlur={() => setFields((current) => settleClockField(current, field, formats))}
      />

      {/* Invisible over the field: the tap lands on it and opens the picker; the field shows the time. */}
      {usesTimePicker && (
        <input
          className="hourClockConverter-picker"
          type="time"
          aria-label={label}
          value={time ? format24h(time) : ''}
          onChange={(event) => {
            const picked = parseClockInput(event.target.value);

            if (picked) {
              setFields(setClockFieldsTime(picked, formats));
            }
          }}
        />
      )}
    </div>
  );

  const getSpokenHour = (hour: Hour) => t(`hourClock.spoken.${hour}`);

  return (
    <>
      <Seo />

      <Header />

      <main className="hourClockPage">
        <section className="section hourClockHero">
          <div className="container hourClockHero-container">
            <h1 className="hourClockHero-title">{t('hourClock.title')}</h1>

            {/* Two fields, either one typed in: the other follows it. */}
            <div className="hourClockConverter">
              <div className="hourClockConverter-fields">
                {renderField('h24', t('hourClock.column24h'), '16:00')}
                <span
                  className="hourClockConverter-equals"
                  aria-hidden="true"
                >
                  =
                </span>
                {renderField('h12', t('hourClock.column12h'), format12h({ hour: 16, minute: 0 }))}
              </div>
              <output
                className="hourClockConverter-result"
                htmlFor={`${fieldId}-h24 ${fieldId}-h12`}
                aria-live="polite"
              >
                {time && time.minute === 0 && (
                  <span className="hourClockConverter-spoken">{getSpokenHour(time.hour)}</span>
                )}
                {!time && (
                  <span className="hourClockConverter-error">
                    {editedText.trim() ? t('hourClock.inputInvalid') : t('hourClock.inputEmpty')}
                  </span>
                )}
              </output>
            </div>
          </div>
        </section>

        <section className="section hourClockTable">
          <div className="container hourClockTable-container">
            <h2 className="section-title hourClockTable-title">{t('hourClock.tableTitle')}</h2>

            <div className="hourClockTable-halves">
              {TABLE_HALVES.map((hours, index) => (
                <table
                  className="hourClockTable-table"
                  key={hours[0]}
                >
                  <caption className="hourClockTable-caption">
                    {t(index === 0 ? 'hourClock.firstHalf' : 'hourClock.secondHalf')}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('hourClock.column24h')}</th>
                      <th scope="col">{t('hourClock.column12h')}</th>
                      <th scope="col">{t('hourClock.columnSpoken')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hours.map((hour) => {
                      const clockTime = { hour, minute: 0 };
                      const isCurrent = hour === currentHour;

                      return (
                        <tr
                          className={cx('hourClockTable-row', isCurrent && 'isCurrent')}
                          id={String(hour).padStart(2, '0')}
                          key={hour}
                          aria-current={isCurrent ? 'time' : undefined}
                        >
                          <th scope="row">{format24h(clockTime)}</th>
                          {/* Non-breaking spaces keep "4:00 p. m." on one line. */}
                          <td>{format12h(clockTime).replaceAll(' ', '\u00a0')}</td>
                          <td>{getSpokenHour(hour)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ))}
            </div>
          </div>
        </section>

        <section className="section hourClockInfo">
          <div className="container hourClockInfo-container">
            <section className="hourClockInfo-block">
              <h2 className="hourClockInfo-title">{t('hourClock.howTitle')}</h2>
              <p className="hourClockInfo-text">{t('hourClock.howText')}</p>
            </section>

            <section className="hourClockInfo-block">
              <h2 className="hourClockInfo-title">{t('hourClock.zonesTitle')}</h2>
              <p className="hourClockInfo-text">{t('hourClock.zonesText')}</p>
              <a
                className="button hourClockInfo-link"
                href={getCanonicalLanguagePath(language, PAGES.timeZoneConverter.path)}
              >
                {t('hourClock.zonesLink')}
              </a>
            </section>
          </div>
        </section>

        <section className="section hourClockFaq">
          <div className="container hourClockFaq-container">
            <h2 className="section-title">{t('hourClock.faqTitle')}</h2>
            <FAQ items={FAQ_IDS.map((id) => ({
              id,
              title: t(`hourClock.faq.${id}.title`),
              content: <p className="accordion-para">{t(`hourClock.faq.${id}.text`)}</p>,
            }))}
            />
          </div>
        </section>

        <section className="section hourClockLinks">
          <div className="container hourClockLinks-container">
            <h2 className="section-title">{t('hourClock.nextTitle')}</h2>
            <div className="hourClockLinks-list">
              <a
                className="hourClockLinks-link"
                href={getCanonicalLanguagePath(language, PAGES.timeZoneConverter.path)}
              >
                {t('common.timeZoneConverterLabel')}
              </a>
              <a
                className="hourClockLinks-link"
                href={getCanonicalLanguagePath(language, PAGES.worldClock.path)}
              >
                {t('common.worldClockLabel')}
              </a>
              <a
                className="hourClockLinks-link"
                href={getCanonicalLanguagePath(language, PAGES.meetingTimePlanner.path)}
              >
                {t('common.meetingPlannerLabel')}
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
