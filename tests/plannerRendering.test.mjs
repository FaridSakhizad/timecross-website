import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';

import { registerSourceLoader } from './support/sourceLoader.mjs';

// Load the real TSX components without a browser; assets are irrelevant here.
//
// These tests check what a person gets from the planner (its buttons, labels, selected hours, links),
// not how it is laid out: class names, wrappers and the order of elements are free to change.
const hooks = registerSourceLoader();

after(() => hooks.deregister());

const { I18nProvider } = await import('../src/i18n/I18nProvider.tsx');
const { default: Desktop } = await import('../src/components/TimelineGrid/desktop/DesktopGrid.tsx');
const { default: Mobile } = await import('../src/components/TimelineGrid/mobile/MobileGrid.tsx');
const { default: TimelineGridSession } = await import('../src/components/TimelineGrid/shared/TimelineGridSession.tsx');
const { default: TimelineGrid } = await import('../src/components/TimelineGrid/TimelineGrid.tsx');
const { getIsTouchDevice, useMobileWidgetLayout } = await import('../src/hooks/useMobileWidgetLayout.ts');
const { buildGridEventUrl } = await import('../src/components/TimelineGrid/shared/eventUrlState.ts');

const NEW_MEETING = '>Select hours for an event</button>';
// A phone's footer shares its width with the date button.
const MOBILE_NEW_MEETING = '>Event hours</button>';

const props = {
  colorMode: 'day',
  timeFormat: '24h',
  onColorModeButtonClick() {},
  onTimeFormatButtonClick() {},
};

function render(Component, presentation, url = '/en/grid', extraProps = {}) {
  const componentProps = { ...props, presentation, ...extraProps };
  const content = Component === Desktop || Component === Mobile
    ? React.createElement(TimelineGridSession, { ...componentProps, View: Component })
    : React.createElement(Component, componentProps);

  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [url] }, React.createElement(I18nProvider, { initialLanguage: 'en' }, content)));
}

/** The hours the grid shows: each hour's cells carry its start. */
function countHours(html) {
  return new Set([...html.matchAll(/data-grid-hour-start="(\d+)"/g)].map((match) => match[1])).size;
}

const count = (html, pattern) => (html.match(pattern) ?? []).length;

test('application boundary can force either view without a browser or device detection', () => {
  assert.ok(render(TimelineGrid, 'zen', '/en/grid', { layout: 'mobile' }).includes(MOBILE_NEW_MEETING));
  assert.ok(render(TimelineGrid, 'zen', '/en/grid', { layout: 'desktop' }).includes(NEW_MEETING));
});

test('the widget layout is the device the page was opened on, kept until a reload', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

  function LayoutProbe() {
    return React.createElement('span', null, useMobileWidgetLayout() ? 'mobile' : 'desktop');
  }

  try {
    let touch = true;

    globalThis.window = {
      matchMedia(query) {
        assert.equal(query, '(hover: none) and (pointer: coarse)');
        return { matches: touch };
      },
    };
    // The server (and the hydration pass) render the pointer layout.
    assert.equal(renderToStaticMarkup(React.createElement(LayoutProbe)), '<span>desktop</span>');
    // In the browser, the device is read once: a mouse plugged in or the developer tools'
    // device mode does not change it.
    assert.equal(getIsTouchDevice(), true);
    touch = false;
    assert.equal(getIsTouchDevice(), true);
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete globalThis.window;
    }
  }
});

for (const [name, Component] of [['desktop', Desktop], ['mobile', Mobile]]) {
  const newMeeting = name === 'desktop' ? NEW_MEETING : MOBILE_NEW_MEETING;

  for (const presentation of ['zen', 'embedded']) {
    test(`${name}/${presentation} offers the planner's controls and three days of hours`, () => {
      const html = render(Component, presentation);

      // One way to start a meeting, and the day as a date, never "Today".
      assert.equal(count(html, new RegExp(newMeeting.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')), 1);
      assert.match(html, /aria-label="Date: (?!Today)[^"]+"/);
      assert.doesNotMatch(html, /aria-label="Date:[^"]*"[^>]*disabled=""/);
      // Cities can be edited without a selection.
      assert.doesNotMatch(html, /aria-label="Edit"[^>]*disabled=""/);
      assert.equal(html.includes('aria-label="Pan"'), name === 'desktop');
      // The selected day and a day on each side.
      assert.equal(countHours(html), 72);

      if (presentation === 'zen') {
        // The way home is in the menu, not a button of its own.
        assert.ok(!html.includes('aria-label="Home"'));
        assert.ok(html.includes('aria-label="Menu"'));
      } else {
        assert.ok(html.includes('aria-label="Open planner"'));
        assert.ok(!html.includes('aria-label="Menu"'));
      }
    });
  }

  test(`${name} shows a shared event as it came, with identical selected hours and calendar dates`, async () => {
    const start = Date.UTC(2026, 9, 26, 12);
    const city = {
      id: 'ny',
      city: 'New York',
      timezone: 'America/New_York',
      customName: '',
    };
    const { slotsOf } = await import('./support/gridSlots.mjs');
    const hours = slotsOf([0, 1, 2].map((offset) => ({ rowId: city.id, start: start + offset * 3600000 })));
    const url = buildGridEventUrl('https://timecross.app/en/grid', [city], hours);

    assert.ok(url);
    const html = render(Component, 'zen', url.replace('https://timecross.app', ''));

    // Three hours in the city's row, and the same three in the user's hours above it.
    assert.equal(count(html, /\bisSelected\b/g), 6);
    // A shared meeting keeps its own day.
    assert.match(html, /aria-label="Date:[^"]*"[^>]*disabled=""/);
    // Cities cannot be edited under a selection.
    assert.match(html, /aria-label="Edit"[^>]*disabled=""[^>]*title="Clear the selection to edit the cities"/);
    // Shown as it came: a frame that neither resizes nor moves until the meeting is taken into editing.
    assert.ok(html.includes('data-grid-selection-frame'));
    assert.equal(count(html, /data-grid-resize=/g), 0);
    assert.ok(!html.includes('data-grid-move'));
    // Editing in place of clearing; no new meeting while this one is shown.
    assert.ok(html.includes('aria-label="Edit event"'));
    assert.ok(!html.includes('aria-label="Clear selection"'));
    assert.ok(!html.includes(newMeeting));
    // Its card opens also on a phone, with its title and its hours as they came.
    assert.match(html, />TimeCross Event</);
    // Whoever got the link learns where it was made, and can plan their own.
    assert.match(html, /Made with <strong>TimeCross<\/strong> · <a [^>]*href="\/en\/grid"[^>]*>Plan your own →<\/a>/);
    assert.match(html, />New York<[\s\S]*?>08:00 – 11:00/);

    if (name === 'mobile') {
      // Already made, the meeting is saved rather than created, in a dialog.
      assert.match(html, /aria-haspopup="dialog"[^>]*>[\s\S]*?Save event…/);
    }

    if (name === 'desktop') {
      // The card's actions: the calendars with the meeting's hours, and the file.
      assert.ok(html.includes('20261026T120000Z%2F20261026T150000Z'));
      assert.ok(html.includes('aria-label="Add to Outlook"'));
      assert.ok(html.includes('aria-label="Download event (.ics)"'));
    }
  });
}

test('translations other than English load on demand and fall back to English until then', async () => {
  const { isDictionaryLoaded, loadDictionary, translate } = await import('../src/i18n/dictionaries.ts');

  assert.equal(isDictionaryLoaded('en'), true);
  assert.equal(isDictionaryLoaded('de'), false);
  assert.equal(translate('de', 'contactForm.send'), 'Send');
  const [first, second] = await Promise.all([loadDictionary('de'), loadDictionary('de')]);

  assert.equal(first, second);
  assert.equal(translate('de', 'contactForm.send'), 'Senden');
  assert.equal(translate('de', 'no.such.key'), 'no.such.key');
});
