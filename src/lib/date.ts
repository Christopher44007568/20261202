const DAY_MS = 24 * 60 * 60 * 1000

/** 解析 YYYY-MM-DD 为 UTC 当日零点，避免时区漂移。 */
export function parseDay(value: string): number {
  const [year, month, day] = value.split('-').map(Number)
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)
}

export function formatDay(value: number): string {
  const date = new Date(value)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(value: string, days: number): string {
  return formatDay(parseDay(value) + days * DAY_MS)
}

/** 相差天数：right - left。 */
export function diffDays(left: string, right: string): number {
  return Math.round((parseDay(right) - parseDay(left)) / DAY_MS)
}

/** 左日期是否严格早于右日期。 */
export function isBefore(left: string, right: string): boolean {
  return parseDay(left) < parseDay(right)
}
