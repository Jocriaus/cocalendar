// Calendar days are 'YYYY-MM-DD' text and times of day are minutes since
// local midnight. Moments are UTC. Only Intl is used, so this runs on the
// server and in the browser alike.

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(timeZone: string) {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(timeZone, formatter)
  }
  return formatter
}

/** The wall clock in `timeZone` at a moment, written as if it were UTC. */
function wallClock(ms: number, timeZone: string) {
  const parts: Record<string, number> = {}
  for (const part of formatterFor(timeZone).formatToParts(new Date(ms)))
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
}

const offsetAt = (ms: number, timeZone: string) =>
  wallClock(ms, timeZone) - Math.floor(ms / 1000) * 1000

const dayParts = (date: string) => date.split('-').map(Number)

/** The moment a local day and minute happen in `timeZone`. */
export function zonedToUtc(date: string, minute: number, timeZone: string) {
  const [year, month, day] = dayParts(date)
  const wall = Date.UTC(year, month - 1, day, 0, minute)
  // Checked twice, so a time next to a daylight-saving change lands right.
  const first = wall - offsetAt(wall, timeZone)
  return new Date(wall - offsetAt(first, timeZone))
}

/** The local day and minute of a moment in `timeZone`. */
export function utcToZoned(at: Date | string, timeZone: string) {
  const ms = typeof at === 'string' ? Date.parse(at) : at.getTime()
  const wall = new Date(wallClock(ms, timeZone))
  return {
    date: wall.toISOString().slice(0, 10),
    minute: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
  }
}

export function addDays(date: string, days: number) {
  const [year, month, day] = dayParts(date)
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10)
}

/** 0 for Monday through 6 for Sunday. */
export function weekdayOf(date: string) {
  const [year, month, day] = dayParts(date)
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7
}

export const mondayOf = (date: string) => addDays(date, -weekdayOf(date))

export const todayIn = (timeZone: string) =>
  utcToZoned(new Date(), timeZone).date

/** A real calendar day written as 'YYYY-MM-DD'. */
export const isDateText = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number(value.slice(0, 4)) >= 1000 &&
  addDays(value, 0) === value

/** The seven days that start on `monday`. */
export const weekDates = (monday: string) =>
  Array.from({ length: 7 }, (_, index) => addDays(monday, index))

/** UTC bounds of the week that starts on `monday` in `timeZone`. */
export const weekBounds = (monday: string, timeZone: string) => ({
  from: zonedToUtc(monday, 0, timeZone),
  to: zonedToUtc(addDays(monday, 7), 0, timeZone),
})
