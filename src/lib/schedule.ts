import { addDays, addWeeks, startOfWeek } from "date-fns";

export type ScheduleClass = {
  id: string;
  name: string;
  instructor: string;
  starts_at: string;
  duration_minutes: number;
  capacity: number;
  description: string;
  booked_count: number;
  is_booked: boolean;
};

export function spotsLeft(capacity: number, booked: number): number {
  return Math.max(0, capacity - booked);
}

export function isFull(capacity: number, booked: number): boolean {
  return spotsLeft(capacity, booked) === 0;
}

/** This week (Monday start) through the end of next week. */
export function twoWeekRange(now: Date = new Date()) {
  const from = startOfWeek(now, { weekStartsOn: 1 });
  return { from, nextWeek: addWeeks(from, 1), to: addDays(from, 14) };
}
