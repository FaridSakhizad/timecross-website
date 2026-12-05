import './style.css';

import { Link, useLocation } from 'react-router';

import { BUY_ME_A_COFFEE_URL } from '../../config';
import { usePreferences } from '../../hooks/usePreferences';
import { useI18n } from '../../i18n';
import { getCanonicalLanguagePath, getLanguageLabelKey } from '../../i18n/languageRouting';
import { PAGES } from '../../routes';
import { cx } from '../../utils/classNames';
import LanguageMenu from '../LanguageMenu';
import Modal from '../Modal';

/** The tools on a screen of their own, without the page's texts: /cities, /grid, /convert. */
const ZEN_PAGES = [PAGES.cities, PAGES.grid, PAGES.convert];

type StandaloneMenuModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function StandaloneMenuModal({
  isOpen,
  onClose,
}: StandaloneMenuModalProps) {
  const {
    colorMode,
    timeFormat,
    toggleColorMode,
    toggleTimeFormat,
  } = usePreferences();
  const { language, t } = useI18n();
  const { pathname } = useLocation();
  const homePath = getCanonicalLanguagePath(language);
  // In a zen page, the tools open in theirs: the menu keeps one in the tool, not on a page of text.
  const isZen = ZEN_PAGES.some((page) => getCanonicalLanguagePath(language, page.path) === pathname);
  const links = [
    { key: 'common.worldClockLabel', page: isZen ? PAGES.cities : PAGES.worldClock },
    { key: 'common.meetingPlannerLabel', page: isZen ? PAGES.grid : PAGES.meetingTimePlanner },
    { key: 'common.timeZoneConverterLabel', page: isZen ? PAGES.convert : PAGES.timeZoneConverter },
    // No zen page of its own.
    { key: 'common.hourClockLabel', page: PAGES.hourClock },
  ] as const;

  return (
    <Modal
      isOpen={isOpen}
      className="standaloneMenuModal"
      label={t('common.menu')}
      onClose={onClose}
    >
      <div className="standaloneMenuModal-content">
        <a
          href={BUY_ME_A_COFFEE_URL}
          className="standaloneMenuModal-item standaloneMenuModal-item_thanks"
          target="_blank"
        >
          {t('common.sayThanks')}
        </a>

        <Link
          to={homePath}
          className={cx('standaloneMenuModal-item', homePath === pathname && 'isCurrent')}
          aria-current={homePath === pathname ? 'page' : undefined}
          onClick={onClose}
        >
          {t('common.home')}
        </Link>

        {links.map(({ key, page }) => {
          const to = getCanonicalLanguagePath(language, page.path);
          const isCurrent = to === pathname;

          return (
            <Link
              key={key}
              to={to}
              className={cx('standaloneMenuModal-item', isCurrent && 'isCurrent')}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={onClose}
            >
              {t(key)}
            </Link>
          );
        })}

        <button
          type="button"
          className="standaloneMenuModal-item"
          onClick={toggleTimeFormat}
        >
          {timeFormat === '24h' ? 'AM/PM' : '24H'}
        </button>

        <button
          type="button"
          className={cx('standaloneMenuModal-item standaloneMenuModal-item_nightMode', colorMode === 'night' && 'isActive')}
          onClick={toggleColorMode}
        >
          {t(colorMode === 'night' ? 'common.lightMode' : 'common.darkMode')}
        </button>

        <LanguageMenu
          buttonClassName="standaloneMenuModal-item standaloneMenuModal-item_langs"
          buttonLabel={t(getLanguageLabelKey(language))}
          menuClassName="standaloneMenuModal-langMenu"
          onSelect={onClose}
        />
      </div>
    </Modal>
  );
}
