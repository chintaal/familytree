import type { Birthday } from "@ft/shared";

/** RFC 5545 all-day reminders; February 29 uses the last day of February each year. */
export function birthdayCalendar(birthdays: Birthday[], generatedAt = new Date()): string {
  const escape = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const timestamp = generatedAt
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FamilyTree//Birthdays//EN",
    "CALSCALE:GREGORIAN",
    ...birthdays.flatMap((b) => [
      "BEGIN:VEVENT",
      `UID:birthday-${encodeURIComponent(b.pid)}@familytree.local`,
      `DTSTAMP:${timestamp}`,
      `DTSTART;VALUE=DATE:${b.date.replace(/-/g, "")}`,
      "DURATION:P1D",
      b.birthMonth === 2 && b.birthDay === 29
        ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1"
        : "RRULE:FREQ=YEARLY",
      `SUMMARY:${escape(b.name)}’s birthday`,
      "BEGIN:VALARM",
      "TRIGGER:-P1D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(b.name)}’s birthday tomorrow`,
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  const fold = (line: string) => {
    const result: string[] = [];
    let current = "";
    for (const char of line) {
      if (new TextEncoder().encode(current + char).length > 73) {
        result.push(current);
        current = " ";
      }
      current += char;
    }
    result.push(current);
    return result.join("\r\n");
  };
  return lines.map(fold).join("\r\n") + "\r\n";
}
