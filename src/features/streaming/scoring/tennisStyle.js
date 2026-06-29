/**
 * Tennis-style scoring engine (games-to-6, sets, deuce/Ad, tiebreak).
 *
 * Padel and tennis share identical scoring at this tier, so this module simply
 * re-exports the proven padel engine — the canonical implementation lives in
 * `padel.js` (and is covered by `__tests__/scoring/padel.test.js`). The two
 * sports differ only by *config* (best-of-N sets, golden point), which the
 * sport registry supplies — see `scoring/index.js`.
 *
 * Keeping one implementation behind two names avoids drift between the engines
 * while letting the registry talk in sport-neutral terms.
 */
export * from './padel';
