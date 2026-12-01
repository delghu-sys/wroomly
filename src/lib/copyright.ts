/**
 * The year in the "© <year> Wroomly" lines. Read once when this module loads
 * (at build and at server start), not while a page renders: cached pages may
 * not read the current time mid-render.
 */
export const COPYRIGHT_YEAR = new Date().getFullYear()
