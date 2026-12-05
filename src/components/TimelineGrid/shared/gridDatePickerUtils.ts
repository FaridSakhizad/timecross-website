/** The calendar's module, loaded on first use; preloaded when a control that opens it is pointed at. */
export const loadDatePickerModal = () => import('../../DatePickerModal');

const pad2 = (value: number) => String(value).padStart(2, '0');

/** "2026-11-20": a day as the calendar takes it. */
export function formatDateValue(parts: {
  year: number;
  month: number;
  day: number;
}) {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}
