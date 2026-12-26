import type { ISODate } from '../engine/types';

/** Noon avoids a day shift around daylight-saving changes. Default: "25 Dec". */
export const fmtDate = (d: ISODate, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', opts);
export const fmtMonth = (d: ISODate) => fmtDate(d, { month: 'short', year: 'numeric' });
