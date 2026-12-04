import './TimeDifferencePage.css';
import './ZoneConversionPage.css';

import { useState, useSyncExternalStore } from 'react';
import { useParams } from 'react-router';

import Footer from '../components/Footer';
import Header from '../components/Header';
import Seo from '../components/Seo';
import { useCurrentMinuteDate } from '../hooks/useCurrentMinuteDate';
import { usePreferences } from '../hooks/usePreferences';
import { useI18n } from '../i18n';
import { getIntlLocale } from '../i18n/intlLocale';
import { getCanonicalLanguagePath } from '../i18n/languageRouting';
import { PAGES, getZoneConversionPath } from '../routes';
import { getTimezoneDifferencePeriods } from '../timeDifference';
import { formatHours, getZoneDifferenceSentence } from '../timeDifferenceTexts';
import {
  ZONES,
  getZoneAbbreviation,
  getZoneConversion,
  getZoneConversions,
  type ZoneConversion,
} from '../timeZoneConversions';
import { cx } from '../utils/classNames';
import { formatClockTime, getRelativeDayMarker, getUtcDateForZonedTime, getZonedDateParts } from '../utils/time';

import { HOURS, parseClockInput } from './hourClock';
import NotFoundPage from './NotFoundPage';
import ZoneConversionClocks from './ZoneConversionClocks';

/** The time the converter field starts with: the start of a working day. */
const INITIAL_INPUT = '09:00';

const subscribe = () => () => {};

/** True in the browser after hydration: the live clocks are not part of the server HTML. */
function useIsClient() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

/** A time of today's date in a zone. */
function getTimeToday(timezone: string, baseDate: Date, hour: number, minute = 0) {
  return getUtcDateForZonedTime(timezone, {
    ...getZonedDateParts(timezone, baseDate),
    hour,
    minute,
    second: 0,
  });
}

/**
 * A time zone conversion page: /{lang}/time-zone-converter/est-to-pst. Like the time difference
 * pages, its links are plain ones: a new page starts at the top.
 */
export default function ZoneConversionPage() {
  const { conversion: slug = '' } = useParams();
  const conversion = getZoneConversion(slug);

  if (!conversion) {
    return <NotFoundPage />;
  }

  return (
    <ZoneConversionContent
      key={conversion.slug}
      conversion={conversion}
    />
  );
}

function ZoneConversionContent({ conversion }: { conversion: ZoneConversion }) {
  const { language, t } = useI18n();
  const { timeFormat } = usePreferences();
  const now = useCurrentMinuteDate();
  const isClient = useIsClient();
  const [input, setInput] = useState(INITIAL_INPUT);
  const [fromId, toId] = conversion.zones;
  const from = ZONES[fromId];
  const to = ZONES[toId];
  const names = { from: from.standard, to: to.standard, cityA: from.standard, cityB: to.standard };
  const year = now.getUTCFullYear();
  const periods = getTimezoneDifferencePeriods([from.timezone, to.timezone], year);
  const differences = periods.map(({ minutes }) => Math.abs(minutes));
  const minDifference = Math.min(...differences);
  const maxDifference = Math.max(...differences);
  const inputTime = parseClockInput(input);
  const converted = inputTime && getTimeToday(from.timezone, now, inputTime.hour, inputTime.minute);
  const otherConversions = getZoneConversions().filter((other) => other.slug !== conversion.slug);

  const formatDay = (date: Date, timezone: string) => (
    new Intl.DateTimeFormat(getIntlLocale(language), { day: 'numeric', month: 'long', timeZone: timezone }).format(date)
  );

  const getDayLabel = (date: Date) => {
    const dayMarker = getRelativeDayMarker(to.timezone, from.timezone, date);

    if (!dayMarker) {
      return null;
    }

    return (
      <span className="timeDifferenceTable-day">
        {t(dayMarker === 'tomorrow' ? 'cities.tomorrow' : 'cities.yesterday')}
      </span>
    );
  };

  return (
    <>
      <Seo />

      <Header />

      <main className="timeDifferencePage zoneConversionPage">
        <section className="section timeDifferenceHero">
          <div className="container timeDifferenceHero-container">
            <h1 className="timeDifferenceHero-title">{t('zoneConversion.title', names)}</h1>
            <p className="timeDifferenceHero-statement">{getZoneDifferenceSentence(t, language, conversion.zones, now)}</p>

            <ZoneConversionClocks
              conversion={conversion}
              now={now}
              showTime={isClient}
              timeFormat={timeFormat}
            />

            {/* A time in the first zone, and the same moment in the second. */}
            <div className="zoneConversionField">
              <label className="zoneConversionField-from">
                <input
                  className="input zoneConversionField-input"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={t('zoneConversion.inputLabel', names)}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                />
                <span className="zoneConversionField-zone">{getZoneAbbreviation(fromId, converted ?? now)}</span>
              </label>
              <span
                className="zoneConversionField-equals"
                aria-hidden="true"
              >
                =
              </span>
              <output
                className="zoneConversionField-result"
                aria-live="polite"
              >
                {converted && (
                  <>
                    {`${formatClockTime(converted, to.timezone, timeFormat)} ${getZoneAbbreviation(toId, converted)}`}
                    {getDayLabel(converted)}
                  </>
                )}
                {!converted && t('hourClock.inputInvalid')}
              </output>
            </div>
          </div>
        </section>

        <section className="section timeDifferenceChanges">
          <div className="container timeDifferenceChanges-container">
            <h2 className="section-title timeDifferenceSection-title">{t('zoneConversion.tableTitle', names)}</h2>

            <table className="timeDifferenceTable">
              <thead>
                <tr>
                  <th scope="col">{from.standard}</th>
                  <th scope="col">{to.standard}</th>
                </tr>
              </thead>
              <tbody>
                {HOURS.map((hour) => {
                  const date = getTimeToday(from.timezone, now, hour);

                  return (
                    <tr key={hour}>
                      <th scope="row">{formatClockTime(date, from.timezone, timeFormat)}</th>
                      <td>
                        {formatClockTime(date, to.timezone, timeFormat)}
                        {getDayLabel(date)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section timeDifferenceChanges">
          <div className="container timeDifferenceChanges-container">
            <h2 className="section-title timeDifferenceSection-title">{t('timeDifference.changesTitle', { ...names, year })}</h2>
            <p className="timeDifferenceSection-lead">
              {minDifference === maxDifference
                ? t('timeDifference.changesNone', { difference: formatHours(language, minDifference) })
                : t('timeDifference.changesRange', { min: formatHours(language, minDifference), max: formatHours(language, maxDifference) })}
              {' '}
              {periods.length > 1 && t('zoneConversion.changesWhy', names)}
            </p>

            {periods.length > 1 && (
              <table className="timeDifferenceTable">
                <thead>
                  <tr>
                    <th scope="col">{t('timeDifference.columnPeriod', names)}</th>
                    <th scope="col">{t('timeDifference.columnDifference')}</th>
                  </tr>
                </thead>
                <tbody>
                  {periods.map((period, index) => {
                    const isCurrent = now >= period.start && now < period.end;
                    // The year's first and last day in UTC; the changes in the first zone's dates.
                    const startZone = index === 0 ? 'UTC' : from.timezone;
                    const endZone = index === periods.length - 1 ? 'UTC' : from.timezone;
                    const end = index === periods.length - 1 ? new Date(period.end.getTime() - 1) : period.end;
                    const ahead = period.minutes > 0 ? to.standard : from.standard;

                    return (
                      <tr
                        className={cx(isCurrent && 'isCurrent')}
                        key={period.start.getTime()}
                      >
                        <td>{t('timeDifference.periodRange', { start: formatDay(period.start, startZone), end: formatDay(end, endZone) })}</td>
                        <td>
                          {period.minutes === 0 && t('timeDifference.periodSame')}
                          {period.minutes !== 0 && t('timeDifference.periodDifference', { ahead, difference: formatHours(language, period.minutes) })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="section timeDifferenceLinks">
          <div className="container timeDifferenceLinks-container">
            <h2 className="section-title">{t('zoneConversion.otherTitle')}</h2>
            <ul className="timeDifferenceLinks-list">
              {otherConversions.map((other) => (
                <li key={other.slug}>
                  <a
                    className="timeDifferenceLinks-link"
                    href={getCanonicalLanguagePath(language, getZoneConversionPath(other.slug))}
                  >
                    {t('zoneConversion.link', { from: ZONES[other.zones[0]].standard, to: ZONES[other.zones[1]].standard })}
                  </a>
                </li>
              ))}
              <li>
                <a
                  className="timeDifferenceLinks-link"
                  href={getCanonicalLanguagePath(language, PAGES.timeZoneConverter.path)}
                >
                  {t('common.timeZoneConverterLabel')}
                </a>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
