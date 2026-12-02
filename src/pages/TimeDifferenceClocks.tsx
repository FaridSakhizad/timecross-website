import { ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router';

import { CITIES, type CityId } from '../cities';
import { useI18n } from '../i18n';
import { getIntlLocale } from '../i18n/intlLocale';
import { getCanonicalLanguagePath } from '../i18n/languageRouting';
import { getTimeDifferencePath } from '../routes';
import type { TimeFormat } from '../settings';
import { getPairSlugFor, type CityPair } from '../timeDifference';
import { formatClockTime } from '../utils/time';

const CITY_IDS = Object.keys(CITIES) as CityId[];

function isCityId(value: string): value is CityId {
  return value in CITIES;
}

type TimeDifferenceClocksProps = {
  pair: CityPair;
  now: Date;
  /** The live clocks are not part of the server HTML: the browser fills them in. */
  showTime: boolean;
  timeFormat: TimeFormat;
};

/**
 * The time in both cities of the pair, each city's name a choice of our cities: another one opens
 * that pair's page right away, as the fields of the 24-hour clock convert as they are typed in.
 * The pages of the pairs nobody searches for are reached from here.
 */
export default function TimeDifferenceClocks({
  pair,
  now,
  showTime,
  timeFormat,
}: TimeDifferenceClocksProps) {
  const { language, t } = useI18n();
  const navigate = useNavigate();
  const collator = new Intl.Collator(getIntlLocale(language));
  const options = CITY_IDS
    .map((cityId) => ({ cityId, name: t(`cityNames.${cityId}`) }))
    .sort((left, right) => collator.compare(left.name, right.name));

  /** The pair with the city at `index` changed; a listed pair opens at its own address. */
  const openWith = (index: 0 | 1, cityId: CityId) => {
    const cities: [CityId, CityId] = [...pair.cities];

    cities[index] = cityId;
    void navigate(getCanonicalLanguagePath(language, getTimeDifferencePath(getPairSlugFor(cities))));
  };

  const labels = [t('timeDifference.compare.first'), t('timeDifference.compare.second')] as const;

  return (
    <div
      className="timeDifferenceClocks"
      role="group"
      aria-label={t('timeDifference.compare.title')}
    >
      {([0, 1] as const).map((index) => {
        const cityId = pair.cities[index];
        // The other city is not offered: a pair is two different cities.
        const otherCityId = pair.cities[index === 0 ? 1 : 0];

        return (
          <div
            className="timeDifferenceClocks-item"
            key={index}
          >
            <label className="timeDifferenceClocks-city">
              <select
                className="timeDifferenceClocks-select"
                aria-label={labels[index]}
                value={cityId}
                onChange={(event) => {
                  if (isCityId(event.target.value)) {
                    openWith(index, event.target.value);
                  }
                }}
              >
                {options
                  .filter((option) => option.cityId !== otherCityId)
                  .map((option) => (
                    <option
                      key={option.cityId}
                      value={option.cityId}
                    >
                      {option.name}
                    </option>
                  ))}
              </select>
              <ChevronDown
                className="timeDifferenceClocks-chevron"
                size={16}
                aria-hidden="true"
              />
            </label>
            <span className="timeDifferenceClocks-time">
              {showTime ? formatClockTime(now, CITIES[cityId].timezone, timeFormat) : '\u00a0'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
