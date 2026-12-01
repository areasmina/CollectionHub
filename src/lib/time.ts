/** One day in milliseconds. */
export const DAY = 864e5;

/** The calendar day (UTC) of a time, as YYYY-MM-DD. */
export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
