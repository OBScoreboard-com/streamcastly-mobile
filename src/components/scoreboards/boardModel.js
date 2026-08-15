/**
 * How a board's three score cells are filled — the piece that makes a
 * scoreboard read correctly for the sport being scored.
 *
 * Every board here has the same broadcast geometry: two plain cells followed by
 * one emphasised "final" cell. What those cells MEAN depends on the sport, and
 * the sport is communicated by `showPoints` (set by the compositor from the
 * board model's `points`, i.e. whether the sport has a separate point tier —
 * see scoring/index.js#toBoard):
 *
 *   Tennis-style (padel, tennis) — points are a tier of their own:
 *       [ set 1 games ][ current-set games ][ 40 / Ad ]
 *     The final cell carries the live POINT, which is the number a viewer
 *     actually watches. Without this the point had nowhere to go and simply
 *     wasn't rendered on these boards.
 *
 *   Rally sports (badminton, pickleball, table tennis) — no point tier:
 *       [ game 1 ][ game 2 ][ live rally points ]
 *     The final cell carries the current game's running score.
 *
 * `columns` is the sport-neutral model from scoring/index.js#toBoard: finished
 * units first, the in-progress one last.
 */

/** Blank rather than a stray 0 when a side has no value for a cell yet. */
const val = (col, side) =>
  col && col[side] != null && col[side] !== '' ? String(col[side]) : '';

/**
 * Resolve the two plain cells and the final cell for one board.
 *
 * Returns `{cells, finalA, finalB}` where `cells` is always exactly two
 * `{a, b}` entries — unplayed slots read 0-0 rather than blank, and finished
 * units fill left-to-right (pad at the END, or set 1's result lands in the
 * set-2 cell).
 */
export function boardCells({columns, pointsA, pointsB, showPoints}) {
  const all = columns && columns.length ? columns : [{a: '', b: '', current: true}];
  // Tennis-style keeps the in-progress games column visible and moves the live
  // point into the final cell; rally sports put the live points there instead.
  const cells = showPoints ? all.slice(-2) : all.slice(0, -1).slice(-2);
  const live = all[all.length - 1];

  // Which END gets padded differs by sport, and getting it wrong misreads the
  // board. Rally sports pad on the RIGHT so finished games fill left-to-right
  // (otherwise game 1's result appears in the game-2 cell). Tennis-style pads on
  // the LEFT, because its last plain cell is the IN-PROGRESS set — padding right
  // would push the live games away from the point cell and leave a blank
  // between them.
  const padded = [...cells];
  while (padded.length < 2) {
    if (showPoints) padded.unshift({a: 0, b: 0});
    else padded.push({a: 0, b: 0});
  }

  return {
    cells: padded.slice(-2),
    finalA: showPoints ? String(pointsA ?? '') : val(live, 'a'),
    finalB: showPoints ? String(pointsB ?? '') : val(live, 'b'),
  };
}

/**
 * HOW MANY SCORE BOXES A BOARD RESERVES ROOM FOR — the width of its canvas,
 * expressed in boxes.
 *
 * A board that sized itself to the boxes it is drawing RIGHT NOW would re-fit
 * every time a set or game finished: same width on screen, one more box in it,
 * so every element inside shrinks mid-broadcast. The fix is to reserve the
 * whole match up front, which is what the badminton designs already do
 * (BadmintonScoreboard1#maxHist).
 *
 * The Pickleball family used to reserve by taking `Math.max` with the width of
 * the ART IT WAS PORTED FROM — 629 units for Snow Blue Tier, room for about six
 * boxes. A best-of-3 padel match can only ever reach four, so a quarter of that
 * board's canvas was permanently empty: invisible on air, but it is what the
 * placement editor measures, so the selection box, the drag bounds and the size
 * ceiling were all a quarter too big, and the board itself drew a quarter
 * smaller than its `widthFrac` asked for. Reserving from the MATCH instead
 * keeps the stability and drops the dead space.
 *
 *   wonAndLive  table tennis — always [games won][live points], however many
 *               games have been played.
 *   frames      padel/tennis — [finished sets…][current set][live point]. A
 *               best-of-N reaches N sets plus that point cell; once the match
 *               is decided the point cell goes (scoring/index.js#scoreCells),
 *               so the reserve goes with it rather than leaving a trailing gap.
 *   perGame     badminton/pickleball — one box per game, at most N.
 */
export function reserveCells(boxModel, bestOf = 3, matchOver = false) {
  const n = Math.max(1, Number(bestOf) || 3);
  switch (boxModel) {
    case 'wonAndLive':
      return 2;
    case 'frames':
      return matchOver ? n : n + 1;
    default:
      return n;
  }
}

export {val as cellValue};
