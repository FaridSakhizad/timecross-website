import '../../widgetHeaderButtons.css';
import { useState } from 'react';
import { Link } from 'react-router';

import { useI18n } from '../../../i18n';
import { getCanonicalLanguagePath } from '../../../i18n/languageRouting';
import { PAGES } from '../../../routes';
import { cx } from '../../../utils/classNames';
import StandaloneMenuModal from '../../StandaloneMenuModal';
import type { GridToolbarProps } from '../shared/types';

type MobileToolbarProps = GridToolbarProps & {
  /** Under a selection the cities are not added, reordered or removed: finish with it first. */
  citiesLocked: boolean;
};

export default function MobileToolbar({
  citiesLocked,
  isEditMode,
  onAddCityClick,
  onEditModeToggle,
  onResetClick,
  presentation,
}: MobileToolbarProps) {
  const { language, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const embedded = presentation === 'embedded';

  return (
    <>
      <div className="zenPageMobile-header">
        <div className="zenPageMobile-headerStart">
          <>
            {!embedded && (
              <Link
                to={getCanonicalLanguagePath(language)}
                className="widgetHeaderButton citiesHeaderButton_home"
                aria-label={t('common.home')}
              >
                <i className="citiesHeaderButton-icon citiesHeaderButton-icon_home" />
              </Link>
            )}

            <button
              className={cx('widgetHeaderButton', isEditMode && 'isActive')}
              type="button"
              aria-label={t('common.edit')}
              aria-pressed={isEditMode}
              disabled={citiesLocked}
              title={citiesLocked ? t('common.editDisabledHint') : undefined}
              onClick={onEditModeToggle}
            >
              <i className="citiesHeaderButton-icon citiesHeaderButton-icon_edit" />
            </button>
            <button
              className="widgetHeaderButton"
              type="button"
              aria-label={t('common.addCity')}
              disabled={citiesLocked}
              title={citiesLocked ? t('common.editDisabledHint') : undefined}
              onClick={onAddCityClick}
            >
              <i className="citiesHeaderButton-icon citiesHeaderButton-icon_add" />
            </button>
          </>
        </div>

        <div className="zenPageMobile-headerMiddle">
          <button
            className="widgetHeaderButton"
            type="button"
            aria-label={t('common.reset')}
            onClick={onResetClick}
          >
            <i className="citiesHeaderButton-icon citiesHeaderButton-icon_reset" />
          </button>
        </div>
        <div className="zenPageMobile-headerEnd">
          <i className="widgetHeaderControlPlaceholder" />

          {embedded
            ? (
                <Link
                  to={getCanonicalLanguagePath(language, PAGES.grid.path)}
                  className="widgetHeaderButton"
                  aria-label={t('common.openGrid')}
                >
                  <i className="citiesHeaderButton-icon citiesHeaderButton-icon_open" />
                </Link>
              )
            : (
                <button
                  className="widgetHeaderButton citiesHeaderButton_menu"
                  type="button"
                  aria-label={t('common.menu')}
                  onClick={() => setMenuOpen(true)}
                >
                  <i className="citiesHeaderButton-icon citiesHeaderButton-icon_menu" />
                </button>
              )}
        </div>
      </div>
      {!embedded && (
        <StandaloneMenuModal
          isOpen={menuOpen}
          onClose={() => setMenuOpen(false)}
        />
      )}
    </>
  );
}
