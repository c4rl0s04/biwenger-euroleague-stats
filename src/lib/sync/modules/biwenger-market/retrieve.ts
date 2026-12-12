export { fetchMarketListings } from '../../../api/biwenger-client';

const madridMarketClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  hourCycle: 'h23',
});

export function resolveMarketDate(now = new Date()): string {
  const { year, month, day, hour } = Object.fromEntries(
    madridMarketClock.formatToParts(now).map(({ type, value }) => [type, Number(value)])
  );
  // Use UTC only for calendar arithmetic after resolving the Madrid wall clock.
  const marketDay = Date.UTC(year, month - 1, hour < 5 ? day - 1 : day);
  return new Date(marketDay).toISOString().split('T')[0];
}
