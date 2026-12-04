import { ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router';

import { useI18n } from '../i18n';
import { getCanonicalLanguagePath } from '../i18n/languageRouting';
import { getZoneConversionPath } from '../routes';
import type { TimeFormat } from '../settings';
import {
  ZONES,
  ZONE_IDS,
  formatUtcOffset,
  getZoneAbbreviation,
  getZoneConversionSlug,
  type ZoneConversion,
  type ZoneId,
} from '../timeZoneConversions';
import { formatClockTime } from '../utils/time';

function isZoneId(value: string): value is ZoneId {
  return value in ZONES;
}

type ZoneConversionClocksProps = {
  conversion: ZoneConversion;
  now: Date;
  /** The live clocks are not part of the server HTML: the browser fills them in. */
  showTime: boolean;
  timeFormat: TimeFormat;
};

/**
 * The time in both zones, each zone a choice of our zones, as the cities of a time difference page:
 * another one opens that conversion's page right away.
 */
export default function ZoneConversionClocks({
  conversion,
  now,
  showTime,
  timeFormat,
}: ZoneConversionClocksProps) {
  const { language, t } = useI18n();
  const navigate = useNavigate();
  const labels = [t('zoneConversion.from'), t('zoneConversion.to')] as const;

  const openWith = (index: 0 | 1, zoneId: ZoneId) => {
    const zones: [ZoneId, ZoneId] = [...conversion.zones];

    zones[index] = zoneId;
    void navigate(getCanonicalLanguagePath(language, getZoneConversionPath(getZoneConversionSlug(zones))));
  };

  return (
    <div
      className="timeDifferenceClocks"
      role="group"
      aria-label={t('zoneConversion.compareTitle')}
    >
      {([0, 1] as const).map((index) => {
        const zoneId = conversion.zones[index];
        // The other zone is not offered: a conversion is between two zones.
        const otherZoneId = conversion.zones[index === 0 ? 1 : 0];

        return (
          <div
            className="timeDifferenceClocks-item"
            key={index}
          >
            <label className="timeDifferenceClocks-city">
              <select
                className="timeDifferenceClocks-select"
                aria-label={labels[index]}
                value={zoneId}
                onChange={(event) => {
                  if (isZoneId(event.target.value)) {
                    openWith(index, event.target.value);
                  }
                }}
              >
                {ZONE_IDS
                  .filter((option) => option !== otherZoneId)
                  .map((option) => (
                    <option
                      key={option}
                      value={option}
                    >
                      {`${ZONES[option].standard} (${t(`zoneNames.${option}`)})`}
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
              {showTime ? formatClockTime(now, ZONES[zoneId].timezone, timeFormat) : ' '}
            </span>
            <span className="zoneConversionClocks-offset">
              {`${getZoneAbbreviation(zoneId, now)} · ${formatUtcOffset(zoneId, now)}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
