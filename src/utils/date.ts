/** Return current date in YYYY-MM-DD using WIB (UTC+7) so daily plans align with Indonesian users. */
export function todayWibDate(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}
