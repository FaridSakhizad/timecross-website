import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getDatePickerRange } from '../src/components/DatePickerModal/datePickerRange.ts';

test('the calendar reaches years ahead, also in December', () => {
  const { startMonth, endMonth } = getDatePickerRange(new Date(2026, 11, 4));

  assert.equal(startMonth.getFullYear(), 1926);
  assert.equal(startMonth.getMonth(), 0);
  assert.equal(endMonth.getFullYear(), 2036);
  assert.equal(endMonth.getMonth(), 11);
});
