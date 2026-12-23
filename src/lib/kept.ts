/**
 * What tools store in the browser. The sandbox has no storage of its own, so a script in the
 * content stands in for it (src/lib/server/keeper.ts) and the portal keeps the values
 * (src/lib/client/kept.ts). Both sides use this.
 */
export type Area = 'local' | 'session';
export const AREAS: Area[] = ['local', 'session'];

/** Name of the frame, which is all the content can read before its own scripts start */
export const FRAME_NAME = 'extremdeer:';

/** Characters one item may store in each area */
export const MAX_KEPT = 500_000;
