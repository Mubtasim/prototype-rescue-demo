import { studioTwoWeekRange } from "@/lib/studio-time";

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

/** This week (Monday 00:00 studio time) through the end of next week. */
export function twoWeekRange(now: Date = new Date()) {
  return studioTwoWeekRange(now);
}
