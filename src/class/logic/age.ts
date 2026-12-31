/**
 * The birth-year question before a free account (docs/tiers-plan.md): only the year is asked, nothing is kept, and a
 * year in which the person could still be 12 counts as under 13.
 */

export const OLDEST = 100;

/** The years offered, newest first. */
export const birthYears = (now = new Date()) => Array.from({ length: OLDEST + 1 }, (_, i) => now.getFullYear() - i);

/** Whether someone born that year is certainly 13 or older today, whatever their birthday. */
export const surely13 = (year: number, now = new Date()) => now.getFullYear() - year >= 14;
