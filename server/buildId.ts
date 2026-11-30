/** Which build is running: the date and the commit (vite.config.ts), "dev" in local runs and tests. */
export const BUILD_ID = import.meta.env.VITE_BUILD_ID ?? 'dev';
