/** How far the year list reaches back and ahead: past dates for history, future ones for planning. */
const YEARS_BACK = 100;
const YEARS_AHEAD = 10;

/**
 * The months the calendar can show. Set on purpose: with the year dropdown, DayPicker otherwise
 * stops at the end of the current year, and in December no later month can be picked.
 */
export function getDatePickerRange(today: Date) {
  return {
    startMonth: new Date(today.getFullYear() - YEARS_BACK, 0, 1),
    endMonth: new Date(today.getFullYear() + YEARS_AHEAD, 11, 1),
  };
}
