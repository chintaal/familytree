import assert from "node:assert/strict";
import { test } from "node:test";
import { birthdayCalendar } from "../src/lib/birthdayCalendar.ts";

test("birthday calendars preserve leap-day recurrence, safe text and UTF-8 folding", () => {
  const result = birthdayCalendar(
    [
      {
        pid: "P1",
        name: "Anita, Rao; " + "家".repeat(80) + "\nFamily",
        birthMonth: 2,
        birthDay: 29,
        date: "2025-02-28",
        daysAway: 1,
        age: 25,
      },
    ],
    new Date("2025-02-27T12:00:00Z"),
  );
  const unfolded = result.replace(/\r\n /g, "");
  assert.match(unfolded, /RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1/);
  assert.match(unfolded, /SUMMARY:Anita\\, Rao\\;/);
  assert.match(unfolded, /\\nFamily/);
  assert.match(unfolded, /DTSTART;VALUE=DATE:20250228/);
  assert.match(unfolded, /TRIGGER:-P1D/);
  for (const line of result.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
});
