import { useLayoutEffect, type RefObject } from 'react';

import {
  applyCardPlacement,
  getCardPlacement,
  readFrameBox,
  type CardBox,
  type CardSide,
} from '../shared/selectionCardPlacement';

import { getMobileGridVisibleRect } from './mobileGridSelectionGeometry';

/**
 * How far the frame's side handles reach out of it (half their 44px target, see style.css): the
 * move handle's own target starts beyond them, so a finger on it never catches a side instead.
 */
const SIDE_HANDLE_REACH = 8;
const MOVE_HANDLE_GAP = 4;
/** From the bottom of the frame, or of the visible grid when the frame goes on below it, to the move handle's target. */
const MOVE_HANDLE_BOTTOM_OFFSET = 16;

/**
 * Keeps the selection card over the grid on a phone. Open, it is in the middle of the screen across
 * (a phone has no room beside the frame); folded into its icon, beside the frame as on a desktop.
 * Down, in both, it is held under the hour labels while the frame is in the view (see
 * getCardPlacement). The card is in the grid's content, so it is placed again on every scroll of
 * the page or of the widget's own scroller.
 */
export function useMobileSelectionCardPosition(
  frameRef: RefObject<HTMLDivElement | null>,
  cardRef: RefObject<HTMLDivElement | null>,
  /** The widget's own scroller in a page; none when the page scrolls. */
  viewportRef: RefObject<HTMLDivElement | null> | undefined,
  /** Changes whenever the selection settles somewhere else, or the card opens or folds; empty without a card. */
  selectionKey: string,
  collapsed: boolean,
  /** The handle that moves the frame: placed under the folded card, and shown with it. */
  moveHandleRef?: RefObject<HTMLElement | null>,
) {
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const card = cardRef.current;
    const content = card?.offsetParent;
    const viewport = viewportRef?.current ?? undefined;

    if (!selectionKey || !frame || !card || !(content instanceof HTMLElement)) {
      return undefined;
    }

    // The visible part of the grid, in the content's coordinates.
    const readView = (): CardBox => {
      const visible = getMobileGridVisibleRect(viewport);
      const rect = content.getBoundingClientRect();
      const left = rect.left + window.scrollX + (viewport?.scrollLeft ?? 0);
      const top = rect.top + window.scrollY + (viewport?.scrollTop ?? 0);

      return {
        left: visible.left - left,
        right: visible.right - left,
        top: visible.top - top,
        bottom: visible.bottom - top,
      };
    };

    // Folded, always on the right: the move handle is on the left of the frame.
    const side: CardSide = collapsed ? 'right' : 'center';
    let frameRequest = 0;

    const place = () => {
      frameRequest = 0;

      // The frame waits for its first place until its controller is attached.
      if (frame.hidden) {
        card.style.visibility = 'hidden';

        if (moveHandleRef?.current) {
          moveHandleRef.current.style.visibility = 'hidden';
        }

        return;
      }

      const placement = getCardPlacement(readFrameBox(frame), readView(), card.offsetWidth, card.offsetHeight, side);

      applyCardPlacement(card, placement);
      placeMoveHandle(readFrameBox(frame), readView());
    };

    /**
     * On the right of the frame, clear of its side handle, and at the bottom: of the frame, or of the
     * visible grid when the frame goes on below it. Across, it keeps by the frame when the grid
     * scrolls, also out of the view; down, it is kept in the view. Hidden with the card.
     */
    const placeMoveHandle = (frameBox: CardBox, view: CardBox) => {
      const handle = moveHandleRef?.current;

      if (!handle) {
        return;
      }

      const half = handle.offsetWidth / 2;
      const centerX = frameBox.right + SIDE_HANDLE_REACH + MOVE_HANDLE_GAP + half;
      const centerY = Math.min(frameBox.bottom, view.bottom) - MOVE_HANDLE_BOTTOM_OFFSET - half;

      handle.style.left = `${centerX}px`;
      handle.style.top = `${Math.max(view.top + half, centerY)}px`;
      handle.style.visibility = card.style.visibility;
    };

    const schedule = () => {
      frameRequest ||= requestAnimationFrame(place);
    };

    place();

    const frameObserver = new MutationObserver(place);

    // In a page, both the page and the widget's scroller move the visible part.
    frameObserver.observe(frame, { attributes: true, attributeFilter: ['style', 'hidden'] });
    window.addEventListener('scroll', place, { passive: true });
    viewport?.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', schedule);

    // The card's text changes while an edge is dragged (its times, its length), and its size with it.
    const cardObserver = new ResizeObserver(schedule);

    cardObserver.observe(card);

    return () => {
      cancelAnimationFrame(frameRequest);
      frameObserver.disconnect();
      cardObserver.disconnect();
      window.removeEventListener('scroll', place);
      viewport?.removeEventListener('scroll', place);
      window.removeEventListener('resize', schedule);
    };
  }, [cardRef, collapsed, frameRef, moveHandleRef, selectionKey, viewportRef]);
}
