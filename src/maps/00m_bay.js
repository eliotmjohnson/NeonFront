// =====================================================================  the staging area: where your android waits in the menu (Eliot, 2027-01-01)
// Built and lit like a map, but not one: it isn't in MAPS, so no rotation, vote, button or test sees it. The game starts in it and comes back to it; a real map is only built when you go into one.
// A white armoury: a long closed hall, guns behind glass on both sides, and a shut hangar door at its end. You never see outside (Eliot). Looks: 02u_staging.js.
const PLACES = { bay: {
  name: 'Staging area', title: 'STAGING AREA', blurb: '', theme: 'bay', ceiling: Infinity, indoor: false, laneX: 0, roofH: { 1: 6 },
  start: { gx: [4, 3, 5, 4], gy: 11, back: [[3, 12], [5, 12]] }, pen: [[2, 11, 6, 11]], shape(b, { next, cutCorners }) { if (!'mcP'.includes(b.kind)) return true; cutCorners(b, b.kind === 'm' ? [1.2, 8] : b.kind === 'P' ? [1, 7] : [0.6, 6], (sx, sz) => !next(sx, 0) && !next(0, sz)); b.pod = b.kind !== 'P'; return true; }, banners: { y: 7, w: 1, h: 1, xs: [] }, hills: [], stage: [5.1, 9.6, -19],
  rows: [
    '#########',
    '#########',
    '#########',
    '#########',
    '##.....##',
    '##..c..##',
    '##....c##',
    '##.....##',
    '##.....##',
    '##..a..##',
    '##.....##',
    '##..b..##',
    '##.....##',
    '#########'],
  roof: [
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111',
    '111111111'],
} };
