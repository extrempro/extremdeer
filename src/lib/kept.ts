/**
 * What tools store in the browser. The sandbox has no storage of its own, so a script in the
 * content stands in for it (src/lib/server/keeper.ts) and the portal keeps the values
 * (src/lib/client/kept.ts). Both sides use this.
 */
export type Area = 'local' | 'session';
export const AREAS: Area[] = ['local', 'session'];

/** Name of the frame, which is all the content can read before its own scripts start */
export const FRAME_NAME = 'extremdeer:';

/**
 * How much one item may store in each area. Counted the way it is written down, because
 * characters such as line breaks need more room there (src/lib/server/keeper.ts does the same).
 */
export const MAX_KEPT = 500_000;
export const cost = (key: string, value: string): number => JSON.stringify([key, value]).length;
