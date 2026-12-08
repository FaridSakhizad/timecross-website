import { useSyncExternalStore } from 'react';

const TOUCH_WIDGET_QUERY = '(hover: none) and (pointer: coarse)';

// The device a page was opened on: read once and kept until the page is reloaded.
let isTouchDevice: boolean | undefined;

/** Exported for the tests. */
export function getIsTouchDevice() {
  isTouchDevice ??= window.matchMedia(TOUCH_WIDGET_QUERY).matches;

  return isTouchDevice;
}

// Nothing to listen for: the answer does not change while the page is open.
const subscribe = () => () => {};

/**
 * Whether the widgets take their touch layout: on a phone or a tablet. Decided once, when the page
 * loads, and kept: a device does not turn into another one, and a mouse plugged into a tablet or
 * the browser's developer tools switching their device mode must not rebuild the page under the
 * visitor (or under whoever inspects it). A reload decides again.
 *
 * The server and the hydration pass render the pointer layout; widgets mounted after hydration
 * (ClientOnly) get the device's at once.
 */
export function useMobileWidgetLayout() {
  return useSyncExternalStore(subscribe, getIsTouchDevice, () => false);
}
