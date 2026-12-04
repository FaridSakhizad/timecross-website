import { FEATURES } from '../../../config.ts';
import {
  getArrowKeyStep,
  getEdgeScrollSpeed,
  getFrameSidePadding,
  getGridSelectionBounds,
  getGridStep,
  getKeyboardResizeAxis,
  getSelectedHourStarts,
  GRID_FRAME_COVERS_USER_HOURS,
  gridSlotKey,
  isGridHourSelected,
  isSameSelection,
  moveGridSelection,
  moveGridSelectionRect,
  resizeGridSelection,
  resizeGridSelectionRect,
  type GridResizeDirection,
  type SelectedGridSlot,
  type SelectionRect,
} from '../shared/gridSelection.ts';
import { createGridSelectionSnapAnimation } from '../shared/gridSelectionSnapAnimation.ts';

import {
  getMobileGridSelectionCells,
  getMobileGridVisibleRect,
  MOBILE_SELECTION_HORIZONTAL_PADDING,
  MOBILE_SELECTION_TOP_PADDING,
  MOBILE_SELECTION_BOTTOM_PADDING,
} from './mobileGridSelectionGeometry.ts';

const MOBILE_EDGE_SCROLL = { edge: 24, maxSpeed: 8, slowdown: 4 };

const DIRECTIONS = new Set(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);

export function attachMobileGridSelection(
  frame: HTMLDivElement,
  initial: SelectedGridSlot[],
  onCommit: (hours: SelectedGridSlot[]) => void,
  onInteractionChange: (active: boolean) => void,
  viewport?: HTMLDivElement,
  /** The hours a handle being dragged takes in so far, each time they change: the card shows them before the release. */
  onPreview?: (hours: SelectedGridSlot[]) => void,
) {
  const root = frame.parentElement!;
  const snapAnimation = createGridSelectionSnapAnimation(frame);
  const scrollX = () => window.scrollX + (viewport?.scrollLeft ?? 0);
  const scrollY = () => window.scrollY + (viewport?.scrollTop ?? 0);
  const readCells = () => getMobileGridSelectionCells(root, viewport);
  const readVisible = () => getMobileGridVisibleRect(viewport);
  const usesTouchEvents = typeof window.TouchEvent !== 'undefined';
  let cells = readCells();
  let committed = initial;
  let preview = initial;
  let bounds = getGridSelectionBounds(cells, initial);
  let sidePadding = getFrameSidePadding(initial, MOBILE_SELECTION_HORIZONTAL_PADDING);
  let animation = 0;
  let session: {
    pointerId?: number;
    touchId?: number;
    handle: HTMLElement;
    /** An edge of the frame, or "move": the whole frame, by its handle by the card. */
    direction: GridResizeDirection | 'move';
    /** The frame's padding at the sides, kept while it moves. */
    padding: typeof sidePadding;
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    bounds: NonNullable<typeof bounds>;
    limits: SelectionRect;
  } | null = null;

  /**
   * Where the frame ends, in page coordinates: under the last selected city. A frame for the time
   * only reaches the bottom of the grid too, when the cities leave empty room below them.
   */
  const getFrameBottom = (rowsBottom: number) => {
    const bottom = rowsBottom + MOBILE_SELECTION_BOTTOM_PADDING;

    return FEATURES.timeOnlyFrame ? Math.max(bottom, root.getBoundingClientRect().top + scrollY() + root.clientHeight) : bottom;
  };

  const position = () => {
    if (!bounds) {
      frame.hidden = true;
      return;
    }

    const origin = root.getBoundingClientRect();
    // From the user's hours at the top of the content, or from the first selected city.
    const top = GRID_FRAME_COVERS_USER_HOURS ? origin.top + scrollY() : bounds.top;

    frame.hidden = false;
    frame.style.left = `${bounds.left - origin.left - scrollX() - sidePadding.left}px`;
    frame.style.top = `${top - origin.top - scrollY() - MOBILE_SELECTION_TOP_PADDING}px`;
    frame.style.width = `${bounds.right - bounds.left + sidePadding.left + sidePadding.right}px`;
    frame.style.height = `${getFrameBottom(bounds.bottom) - top + MOBILE_SELECTION_TOP_PADDING}px`;
  };

  const paint = (hours: SelectedGridSlot[], visualBounds?: SelectionRect) => {
    const keys = new Set(hours.map(gridSlotKey));

    for (const element of root.querySelectorAll<HTMLElement>('.timelineGrid-row_mobile [data-grid-hour-start]')) {
      element.classList.toggle('isSelected', isGridHourSelected(keys, element.dataset.gridSelectionRow!, Number(element.dataset.gridHourStart)));
    }

    // The user's hours above the cities show the hours the selection touches.
    const hourStarts = getSelectedHourStarts(hours);

    for (const hour of root.querySelectorAll<HTMLElement>('.timelineGrid-userHours [data-grid-hour-start]')) {
      hour.classList.toggle('isSelected', hourStarts.has(Number(hour.dataset.gridHourStart)));
    }

    bounds = visualBounds ?? getGridSelectionBounds(cells, hours);
    const moving = visualBounds ? session?.direction : undefined;

    sidePadding = moving === 'move'
      ? session?.padding ?? sidePadding
      : getFrameSidePadding(hours, MOBILE_SELECTION_HORIZONTAL_PADDING, moving);
    position();
  };

  const finish = (commit: boolean) => {
    const previous = session;

    if (!previous) {
      return;
    }

    session = null;
    cancelAnimationFrame(animation);
    animation = 0;

    if (commit) {
      committed = preview;
      snapAnimation.snap(() => paint(committed));
      onCommit(committed);
    } else {
      preview = committed;
      paint(committed);
    }

    onInteractionChange(false);

    if (previous.pointerId !== undefined && previous.handle.hasPointerCapture(previous.pointerId)) {
      previous.handle.releasePointerCapture(previous.pointerId);
    }
  };

  const draw = (autoScroll = true) => {
    const current = session;

    if (!current) {
      return;
    }

    const visible = readVisible();
    const edgeSpeed = (value: number, min: number, max: number) => getEdgeScrollSpeed(value, min, max, MOBILE_EDGE_SCROLL);
    const oldX = scrollX();
    const oldY = scrollY();
    const isMove = current.direction === 'move';
    const horizontal = isMove || /[ew]/.test(current.direction);
    const vertical = !isMove && /[ns]/.test(current.direction);

    if (autoScroll) {
      (viewport ?? window).scrollBy({
        left: horizontal ? edgeSpeed(current.clientX, visible.left - oldX, visible.right - oldX) : 0,
        top: vertical ? edgeSpeed(current.clientY, visible.top - oldY, visible.bottom - oldY) : 0,
        behavior: 'instant',
      });
    }

    if (current.direction === 'move') {
      const dx = current.clientX + scrollX() - current.x;
      const previous = preview;

      preview = moveGridSelection(cells, committed, dx);

      if (!isSameSelection(previous, preview)) {
        onPreview?.(preview);
      }

      paint(preview, moveGridSelectionRect(current.bounds, current.limits, dx));

      if (oldX !== scrollX() || oldY !== scrollY()) {
        schedule();
      }

      return;
    }

    const edgeX = current.direction.includes('w') ? current.bounds.left : current.bounds.right;
    const edgeY = current.direction.includes('n') ? current.bounds.top : current.bounds.bottom;
    const targetX = edgeX + current.clientX + scrollX() - current.x;
    const targetY = edgeY + current.clientY + scrollY() - current.y;

    const previous = preview;

    preview = resizeGridSelection(cells, committed, current.direction, targetX, targetY);

    if (!isSameSelection(previous, preview)) {
      onPreview?.(preview);
    }

    paint(preview, resizeGridSelectionRect(current.bounds, current.limits, current.direction, targetX, targetY));

    if (oldX !== scrollX() || oldY !== scrollY()) {
      schedule();
    }
  };

  const schedule = () => {
    if (!animation) {
      animation = requestAnimationFrame(() => {
        animation = 0;
        draw();
      });
    }
  };

  const begin = (target: EventTarget | null, clientX: number, clientY: number, identity: { pointerId: number } | { touchId: number }) => {
    if (session || !(target instanceof Element)) {
      return false;
    }

    const handle = target.closest<HTMLElement>('[data-grid-resize], [data-grid-move]');
    const direction = handle?.dataset.gridMove !== undefined ? 'move' : handle?.dataset.gridResize as GridResizeDirection;

    if (!handle || (direction !== 'move' && !DIRECTIONS.has(direction)) || !committed.length) {
      return false;
    }

    snapAnimation.cancel();
    window.scrollTo({ left: window.scrollX, top: window.scrollY, behavior: 'instant' });
    viewport?.scrollTo({ left: viewport.scrollLeft, top: viewport.scrollTop, behavior: 'instant' });
    cells = readCells();
    const initialBounds = getGridSelectionBounds(cells, committed);

    if (!initialBounds) {
      return false;
    }

    session = {
      ...identity,
      handle,
      direction,
      padding: sidePadding,
      bounds: initialBounds,
      limits: getGridSelectionBounds(cells, cells.map((cell) => cell.slot))!,
      x: clientX + scrollX(),
      y: clientY + scrollY(),
      clientX,
      clientY,
    };
    preview = committed;

    if ('pointerId' in identity) {
      handle.setPointerCapture(identity.pointerId);
    }

    onInteractionChange(true);
    return true;
  };

  const start = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || (usesTouchEvents && event.pointerType === 'touch')) {
      return;
    }

    if (!begin(event.target, event.clientX, event.clientY, { pointerId: event.pointerId })) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
  };

  const move = (event: PointerEvent) => {
    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
      if (event.buttons === 0) {
        session.clientX = event.clientX;
        session.clientY = event.clientY;
        draw(false);
        finish(true);
      } else {
        finish(false);
      }

      return;
    }

    session.clientX = event.clientX;
    session.clientY = event.clientY;
    schedule();
    event.preventDefault();
  };

  const up = (event: PointerEvent) => {
    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    session.clientX = event.clientX;
    session.clientY = event.clientY;
    cancelAnimationFrame(animation);
    animation = 0;
    draw(false);
    finish(true);
    event.preventDefault();
  };

  const lost = (event: PointerEvent) => {
    if (session?.pointerId !== event.pointerId) {
      return;
    }

    if (event.type === 'lostpointercapture' && event.buttons === 0 && frame.isConnected) {
      draw(false);
      finish(true);
    } else {
      finish(false);
    }
  };

  const cancel = () => {
    snapAnimation.cancel();
    finish(false);
  };

  const multiTouch = (event: PointerEvent) => {
    if (session && !event.isPrimary && event.pointerId !== session.pointerId) {
      cancel();
    }
  };

  // On iOS, cancel native scrolling at the touch-event level from the first contact.
  // Pointer events remain the mouse/pen path; do not process both streams for one finger.
  const touchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) {
      cancel();
      return;
    }

    const touch = event.changedTouches[0];

    if (!touch || !begin(event.target, touch.clientX, touch.clientY, { touchId: touch.identifier })) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
  };

  const touchMove = (event: TouchEvent) => {
    if (session?.touchId === undefined) {
      return;
    }

    if (event.touches.length !== 1) {
      cancel();
      return;
    }

    const touch = Array.from(event.changedTouches).find((touch) => touch.identifier === session?.touchId);

    if (!touch) {
      return;
    }

    session.clientX = touch.clientX;
    session.clientY = touch.clientY;
    schedule();
    event.preventDefault();
  };

  const touchEnd = (event: TouchEvent) => {
    if (session?.touchId === undefined) {
      return;
    }

    const touch = Array.from(event.changedTouches).find((touch) => touch.identifier === session?.touchId);

    if (!touch) {
      return;
    }

    session.clientX = touch.clientX;
    session.clientY = touch.clientY;
    cancelAnimationFrame(animation);
    animation = 0;
    draw(false);
    finish(true);
    event.preventDefault();
  };

  const touchCancel = (event: TouchEvent) => {
    if (
      session?.touchId !== undefined
      && Array.from(event.changedTouches).some((touch) => touch.identifier === session?.touchId)
    ) {
      cancel();
    }
  };

  const multipleTouches = (event: TouchEvent) => {
    if (event.touches.length > 1) {
      cancel();
    }
  };

  const visibility = () => {
    if (document.visibilityState === 'hidden') {
      cancel();
    }
  };

  const resize = () => {
    cancel();
    cells = readCells();
    bounds = getGridSelectionBounds(cells, committed);
    position();
  };

  let viewportWidth = document.documentElement.clientWidth;

  const viewportResize = () => {
    const width = document.documentElement.clientWidth;

    // Safari changes viewport height while its toolbars expand/collapse during scrolling.
    if (width === viewportWidth) {
      return;
    }

    viewportWidth = width;
    resize();
  };

  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && session) {
      cancel();
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    if (session || !(event.target instanceof Element)) {
      return;
    }

    const direction = event.target.closest<HTMLElement>('[data-grid-resize]')?.dataset.gridResize as GridResizeDirection;

    if (!DIRECTIONS.has(direction) || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      return;
    }

    snapAnimation.cancel();
    cells = readCells();
    const currentBounds = getGridSelectionBounds(cells, committed);

    if (!currentBounds) {
      return;
    }

    const dx = /[ew]/.test(direction) ? getArrowKeyStep(event.key, 'ArrowLeft', 'ArrowRight') : 0;
    const dy = /[ns]/.test(direction) ? getArrowKeyStep(event.key, 'ArrowUp', 'ArrowDown') : 0;

    if (!dx && !dy) {
      return;
    }

    const columns = [...new Set(cells.map((cell) => cell.rect.left))].sort((a, b) => a - b);
    const rows = [...new Set(cells.map((cell) => cell.rowTop))].sort((a, b) => a - b);
    const x = (direction.includes('w') ? currentBounds.left : currentBounds.right) + dx * getGridStep(columns);
    const y = (direction.includes('n') ? currentBounds.top : currentBounds.bottom) + dy * getGridStep(rows);
    const axis = getKeyboardResizeAxis(direction, Boolean(dx));

    committed = resizeGridSelection(cells, committed, axis, x, y);
    preview = committed;
    paint(committed);
    onCommit(committed);
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const click = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('[data-grid-resize]')) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const interactionScroll = () => {
    if (session) {
      schedule();
    }
  };

  const contentObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);

  contentObserver?.observe(root);
  frame.addEventListener('pointerdown', start);
  frame.addEventListener('lostpointercapture', lost);
  frame.addEventListener('click', click);

  // The move handle is by the card, outside the frame: its events reach the content around both.
  const fromMoveHandle = <E extends Event>(listener: (event: E) => void) => (event: E) => {
    if (event.target instanceof Element && event.target.closest('[data-grid-move]')) {
      listener(event);
    }
  };

  const moveStart = fromMoveHandle(start);
  const moveLost = fromMoveHandle(lost);
  const moveTouchStart = fromMoveHandle(touchStart);
  const moveTouchMove = fromMoveHandle(touchMove);
  const moveTouchEnd = fromMoveHandle(touchEnd);
  const moveTouchCancel = fromMoveHandle(touchCancel);

  root.addEventListener('pointerdown', moveStart);
  root.addEventListener('lostpointercapture', moveLost);

  if (usesTouchEvents) {
    root.addEventListener('touchstart', moveTouchStart, { passive: false });
    root.addEventListener('touchmove', moveTouchMove, { passive: false });
    root.addEventListener('touchend', moveTouchEnd, { passive: false });
    root.addEventListener('touchcancel', moveTouchCancel);
  }

  if (usesTouchEvents) {
    frame.addEventListener('touchstart', touchStart, { passive: false });
    window.addEventListener('touchstart', multipleTouches, { capture: true, passive: true });
    frame.addEventListener('touchmove', touchMove, { passive: false });
    frame.addEventListener('touchend', touchEnd, { passive: false });
    frame.addEventListener('touchcancel', touchCancel);
  }

  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', lost);
  window.addEventListener('pointerdown', multiTouch, true);
  window.addEventListener('scroll', interactionScroll, { passive: true });
  viewport?.addEventListener('scroll', interactionScroll, { passive: true });
  window.addEventListener('resize', viewportResize);
  window.visualViewport?.addEventListener('resize', viewportResize);
  window.addEventListener('blur', cancel);
  window.addEventListener('keydown', keydown, true);
  document.addEventListener('visibilitychange', visibility);
  paint(committed);
  return {
    setSelection(hours: SelectedGridSlot[]) {
      if (hours === committed) {
        return;
      }

      cancel();
      committed = preview = hours;
      paint(committed);
    },
    destroy() {
      cancel();
      cancelAnimationFrame(animation);
      frame.hidden = true;
      contentObserver?.disconnect();
      frame.removeEventListener('pointerdown', start);
      frame.removeEventListener('lostpointercapture', lost);
      frame.removeEventListener('click', click);
      root.removeEventListener('pointerdown', moveStart);
      root.removeEventListener('lostpointercapture', moveLost);
      root.removeEventListener('touchstart', moveTouchStart);
      root.removeEventListener('touchmove', moveTouchMove);
      root.removeEventListener('touchend', moveTouchEnd);
      root.removeEventListener('touchcancel', moveTouchCancel);

      if (usesTouchEvents) {
        frame.removeEventListener('touchstart', touchStart);
        window.removeEventListener('touchstart', multipleTouches, true);
        frame.removeEventListener('touchmove', touchMove);
        frame.removeEventListener('touchend', touchEnd);
        frame.removeEventListener('touchcancel', touchCancel);
      }

      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', lost);
      window.removeEventListener('pointerdown', multiTouch, true);
      window.removeEventListener('scroll', interactionScroll);
      viewport?.removeEventListener('scroll', interactionScroll);
      window.removeEventListener('resize', viewportResize);
      window.visualViewport?.removeEventListener('resize', viewportResize);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('keydown', keydown, true);
      document.removeEventListener('visibilitychange', visibility);
    },
  };
}
