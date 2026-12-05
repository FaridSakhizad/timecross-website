import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getCardPlacement } from '../src/components/TimelineGrid/shared/selectionCardPlacement.ts';

const view = { left: 0, right: 400, top: 50, bottom: 800 };

test('a card beside the frame is kept in the view across, and level with the frame down', () => {
  // A frame scrolled off to the left of the view: the card waits at the view's edge.
  const placement = getCardPlacement({ left: -300, right: -200, top: 100, bottom: 700 }, view, 60, 26, 'right');

  assert.equal(placement.left, 8);
  assert.equal(placement.top, 100);
});
