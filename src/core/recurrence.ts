import { DateTime, IANAZone } from "luxon";
import type { Template } from "../shared/workflows";

// Advance calendar dates in UTC, resolving each wall time independently.
// A gap moves only that occurrence forward. A fold always uses the first instant.
export function calendar(t: Template) {
  const anchor = DateTime.fromISO(t.start, { zone: "UTC" });
  if (
    !anchor.isValid ||
    anchor.toFormat("yyyy-MM-dd'T'HH:mm") !== t.start ||
    !IANAZone.isValidZone(t.zone)
  )
    throw Error("Check the local date and IANA time zone.");
  const at = (day: DateTime) => {
    const time = DateTime.fromObject(
      {
        year: day.year,
        month: day.month,
        day: day.day,
        hour: anchor.hour,
        minute: anchor.minute,
      },
      { zone: t.zone },
    );
    if (!time.isValid) throw Error("Invalid local time.");
    return Math.min(...time.getPossibleOffsets().map((x) => x.toMillis()));
  };
  const matches = (d: DateTime) =>
    t.repeat === "weekly"
      ? d.weekday === anchor.weekday
      : t.repeat !== "weekdays" || d.weekday <= 5;
  function first() {
    let day = anchor;
    while (!matches(day)) day = day.plus({ days: 1 });
    return at(day);
  }
  // Only inspect the immediate calendar neighborhood even after years offline.
  function advance(now: number, due: number) {
    if (t.repeat === "once") return { latest: due, next: null };
    const local = DateTime.fromMillis(now, { zone: t.zone });
    const today = DateTime.utc(local.year, local.month, local.day);
    let latest = due;
    for (let i = 0; i <= 8; i++) {
      const day = today.minus({ days: i });
      if (matches(day) && at(day) <= now) {
        latest = Math.max(due, at(day));
        break;
      }
    }
    for (let i = 0; i <= 8; i++) {
      const day = today.plus({ days: i });
      if (matches(day)) {
        const next = at(day);
        if (next > now) return { latest, next };
      }
    }
    throw Error("No next run for this time zone.");
  }
  return { first, advance };
}
