# Streams Redesign — Multi-Sport, Multi-Overlay, Live Production

Status: **planned** (design locked, not yet implemented)
Owner: Ahmed
Last updated: 2026-06-28

This document is the source of truth for restructuring the mobile app around a
persistent **Stream** entity with a stacked, live-editable overlay system,
modelled on the web app (OBScoreboard) and on professional broadcast switchers
(OBS / vMix / Wirecast). Read this before starting any phase.

---

## 1. Why

The app now targets multiple sports (padel, tennis, badminton, pickleball,
table tennis) and the web product has moved to a Stream-centric model. The
mobile app should match the web's **information architecture and screens**, but
adapt the live workflow to the fact that **the phone is the encoder** (camera →
composite overlay → RTMP on-device), not a remote overlay generator for desktop
software.

Key divergence from web, by design:
- Web = overlay/graphics generator consumed by desktop encoders (OBS/vMix), with
  a remote "Update preview -> live" push.
- Mobile = the encoder itself. "Go Live" drives the native pipeline; the
  Preview/Program/TAKE workflow drives the on-device composited overlay.

---

## 2. Core model: Program / Preview / TAKE

A broadcast vision-mixer model adapted for a single-operator phone.

- **Program (PGM)** — what is burned into the live RTMP feed right now (what
  YouTube/Twitch viewers see). The composite PNG sent to native is always
  rendered from PGM.
- **Preview (PVW)** — a staging copy of the overlay stack the operator edits
  freely (add/remove layers, reorder z-index, retheme, edit text, correct
  scores) without affecting the live feed.
- **TAKE** — commit PVW -> PGM: render the preview stack, capture it, push via
  `updateOverlay`. Instant, uninterrupted, no reconnect.

### Two commit paths (decided)
- **Dock quick-actions** (`+A`, `+B`, `Undo`, overlay on/off toggles) commit to
  **Program instantly**. These are the every-few-seconds live actions; speed
  matters and `Undo` recovers mistakes.
- **Overlay Manager edits** (manual score correction, text, theme, position,
  add/remove, reorder) **stage in Preview** and require **TAKE**. This is where
  "no accidental graphics on-air" safety lives.

Mechanically: PGM is the source of truth that gets composited. Dock score
actions mutate PGM directly (and mirror into PVW so the draft shows the live
score). Manager edits mutate PVW only. TAKE copies PVW -> PGM.

---

## 3. Why live multi-overlay editing works without touching native

The overlay is not a fixed graphic negotiated at stream start. Native
composites a PNG onto **every captured frame before encoding**
(CISourceOverCompositing on iOS, GL filter on Android) and JS pushes new PNGs at
runtime via `updateOverlay(base64)`. This already happens live today on every
score change.

**The single-composite-PNG rule:** the whole *enabled* overlay stack renders
into one hidden `<ViewShot>` container, each layer positioned. Add / remove /
hide / retheme / edit / score-change are all the same operation: re-render the
stack -> capture once -> `updateOverlay`. Native always receives exactly one
PNG and never needs to know how many overlays exist.

Consequence: the overlay STACK is **almost** entirely a JS-side feature — the
bridge surface (`updateOverlay(base64)` + `setOverlayPosition`) is unchanged.

**One native compositing change is required (found in Phase 4).** The compositor
emits a FULL-FRAME 16:9 canvas with every layer positioned *inside* it. But the
current native compositing scales the overlay PNG to **35% of frame width and
anchors it** at one of 6 points (iOS `compositeOverlay`, StreamingModule.swift
~L617; Android GL filter equivalent). A full-frame canvas would be shrunk into a
corner. So Phase 5 must add a **"fill" overlay mode**: when the position is
`fill` (or a new `setOverlayMode('fill')`), scale the PNG to cover the frame
edge-to-edge (aspect already matches, so it fills exactly) instead of 35%+anchor.
No new bridge METHOD is needed — reuse `setOverlayPosition('fill')` and add a
switch case. This also fixes the existing common-overlay path, which already
sends full-frame PNGs that the 35% scaler mis-sizes on iOS.

Considerations:
- `ViewShot.capture()` is not free, but overlay edits are human-paced (a few per
  minute), not per-frame. The last PNG persists on native between updates, so no
  continuous cost. Debounce text edits so capture happens on settle.

---

## 4. Navigation (mobile adaptation of the web sidebar)

Web sidebar (Stream / Overlays / Teams / Media) becomes mobile bottom tabs,
since "Overlays" only exists inside a stream on a phone:

```
Bottom tabs:  Home (Streams)  |  Teams  |  Media  |  Settings
Home  -> Stream Detail (the hub)  -> Overlay Library (Add Overlay)
                                  -> live broadcast (Stream / StreamScreen)
History folds into Home's "Previous" tab.
```

- **Home** — stream cards + filter tabs All / Live / Drafts / Previous + New
  Stream (mirrors web screen 1).
- **Stream Detail hub** — preview, overlay stack, per-layer controls, players,
  sport settings, stream settings, Go Live (mirrors web screens 2 & 3).
- **Overlay Library** — categorized (All / Scoreboard / Lower Third / Sponsor /
  Titles), searchable grid over the court background (mirrors web screen 4).
- **Teams** — reusable team/player entities (already exists).
- **Media** — uploaded asset library (logos / sponsors / crests) — new.

---

## 5. UI design — live production surface

`StreamScreen` stays dark and landscape-locked (a glowing phone ruins live
video — existing rule). Layout chosen: **Dock + slide-in panel**.

### Dock (always visible, slim, one-thumb)
```
+A   +B   Undo  |  Scoreboard●  Lower3○  Sponsor○  Timer○  Replay○  |  Overlays >  ⏻
```
- `+A / +B / Undo` and overlay quick-toggles are instant-to-Program.
- `Overlays >` opens the slide-in manager.

### Slide-in Overlay Manager (right)
```
PVW [preview]            PGM ● LIVE
LAYERS                         + Add
 (drag) eye  Scoreboard     gear
 (drag) eye  Lower Third    gear
 (drag) hide Sponsor        gear
 ---- inspector (selected layer) ----
 Title  [ LAK vs DAL        ]
 Theme  [Dark][Blue][Gold]
 Pos    [ 6-anchor grid ]
 ------ Preview vs Program ------
 Scoreboard   PVW: Home 32   PGM: Home 31
 [ TAKE ]   (pulses when PVW != PGM)
```
- Drag handle reorders z-order (top of list = front).
- Eye toggles visibility; gear selects a layer into the inspector.
- `+ Add` opens the categorized Overlay Library.
- TAKE commits PVW -> PGM.

### Overlay Library (Add Overlay — shared pre-stream and live)
```
Add an Overlay                                  [ search ]
[All] [Scoreboard] [Lower Third] [Sponsor] [Titles]
[court+board]  [court+board]  [court+board]  [Padel Full]
```

### Keyboard shortcuts (tablet/desktop — later phase)
`1-9` toggle overlays, `Space`/`T` TAKE, `A`/`B` or arrows score, `U` undo.

---

## 6. Reusable building block

One **`OverlayManager`** component + a **`useOverlayStack`** store, used in two
contexts:
- **Pre-stream (Stream Detail hub):** edits write straight to the saved stream;
  no TAKE (nothing is live).
- **Live (StreamScreen):** edits write to PVW; TAKE commits to PGM.

Same layer list, same inspector, same library. The stream's saved overlay stack
becomes the initial PGM/PVW when Go Live runs.

### `useOverlayStack` (sketch)
State: `pgmStack`, `pvwStack` (arrays of overlay instances), `dirty` (pvw !=
pgm). Score state comes from `useMatchScore` and feeds the scoreboard layer.

Actions:
- `addOverlay(catalogId)`, `removeOverlay(instanceId)`, `reorder(from,to)`,
  `toggleVisible(instanceId)`, `updateFields(instanceId, patch)`,
  `setTheme(instanceId, theme)`, `setPosition(instanceId, pos)` — mutate PVW
  when live, or the single stack pre-live.
- `take()` — `pgm := pvw`; render PGM -> capture -> `updateOverlay`.
- score actions (dock) — mutate PGM directly (mirror into PVW); render PGM ->
  capture -> `updateOverlay`.

Compositing: a hidden `<ViewShot>` always renders the **PGM** stack. PVW renders
visibly as a small scaled preview in the manager (no ViewShot needed).

---

## 7. Data model

**Decision:** keep the existing `templates` table and `data.js` (no rename to
`streams`). Extend it in place (migration `0007_overlay_stack.sql`, idempotent /
re-runnable).

New columns:
- `status text` — `draft | live | previous` (default `draft`).
- `description text`.
- `overlays jsonb` — the stack:
  `[{ instanceId, catalogId, category, position, theme, visible, fields:{...} }]`
  (default `[]`).
- `scoring_config jsonb` — sport-driven scoring (default `{}`). The padel-only
  `golden_point` / `sets_to_win` columns are kept and mirrored into
  `scoring_config` until all screens read the jsonb.

Backfill: each existing sports template's single `scoreboard_id` +
`overlay_position` becomes a one-element `overlays` array; `golden_point` /
`sets_to_win` -> `scoring_config`. Common templates keep using `common_config`
for now.

Data wrapper: `src/features/templates/data.js` gains `status`, `description`,
`overlays`, `scoringConfig` in the row<->camelCase mapping. Existing fields
unchanged so current screens keep working.

### Entities
- **Stream** — `{ id, title, description, sport, status, overlays[],
  scoringConfig, teamA/teamB (refs), streamSettings (bgColor), destination
  (platform/key), quality, createdAt, updatedAt }`.
- **Overlay instance** (in a stream) — `{ instanceId, catalogId, category,
  position, theme, visible, fields }`.
- **Overlay catalog item** (static registry) — `{ id, name, category, sports[],
  component, themes[], fields[], defaultPosition }`.
- **Team** — `{ id, name, nickname, sport, crestUrl }` (exists).
- **Media asset** — uploaded logo/sponsor/crest (new).

---

## 8. Unified overlay catalog

Merge `src/components/scoreboards/index.js` and
`src/components/overlays/index.js` into one registry. Every item gains:
- `category`: `scoreboard | lowerThird | sponsor | title`.
- `sports[]`: which sports it is offered for.

Selectors: `overlaysForSport(sport)`, `overlaysForCategory(cat)`,
`overlaysForSportAndCategory(sport, cat)`. The Overlay Library tabs filter on
`category`; sport context filters on `sports[]`.

Also move scoreboard *presentation* metadata (`currentField`, `hasPointsPill`,
`columnLabel`, `defaultScoreboardId`) out of `scoring/index.js` (pure rules) and
next to the catalog (see related cleanup in section 11).

---

## 9. Phases (build order)

Dependency chain forces this order; #1 is the agreed first milestone.

1. **Data model + unified overlay catalog** (foundation): migration
   `0007_streams.sql`, `data.js` -> streams, merge the two overlay registries
   with `category` + `sports[]`. Backfill existing rows.
2. **`useOverlayStack` store + `OverlayManager` component** + Overlay Library
   sheet. Wire to the single-composite hidden ViewShot.
3. **Home (status tabs) + Stream Detail hub** using OverlayManager (pre-stream
   mode). Collapse the `StreamSetup -> OverlaySelect -> StreamPreview` wizard
   into the hub + a minimal create-stream step.
4. **Multi-overlay compositor**: render PGM stack -> one ViewShot ->
   `updateOverlay`.
5. **Live production surface** on StreamScreen: dock + slide-in manager +
   PGM/PVW + TAKE. **Includes the native "fill" compositing mode** (iOS
   `compositeOverlay` + Android GL filter) so the full-frame stack canvas
   composites edge-to-edge; mount `OverlayStackCanvas` in the hidden ViewShot and
   drive capture with `useStackCapture` + `overlayStackHash`.
6. **Media tab, sport-settings panel (driven by sport registry), keyboard
   shortcuts, polish.**

---

## 10. Sport-aware scoring settings

The Stream Detail "Additional Settings" panel is generated from the sport
registry (`src/features/streaming/scoring/index.js`), not hardcoded to padel:
- Tennis-style (padel, tennis): First To Points, Best of Sets, Point Mode
  (Standard / Golden / Star), Tiebreak points.
- Rally-point (badminton, pickleball, table tennis): Points to Win, Win By, Cap,
  Games to Win, Serve mode.
Persisted into `scoring_config jsonb`.

---

## 11. Related cleanups to fold in (from earlier review)

- Rewrite **CLAUDE.md** to match the new architecture (currently describes a
  padel-only, single-overlay, wizard app).
- Delete the dead `scoring/usePadelScore.js` shim (nothing imports it).
- Move scoreboard presentation metadata out of `scoring/index.js` (section 8).
- `rallyPoint` state vocabulary smell (`setsA` means "games won", `gamesA`
  always 0) — consider a neutral vocabulary in a follow-up; not urgent.
- Tidy the stray design-export `.svg` files at the repo root.

---

## 12. Constraints to respect (from CLAUDE.md)

- `StreamScreen` stays dark and unthemed; all other screens use `useTheme()`
  tokens and the `components/ui/` primitives. No hardcoded hex in screens.
- Every `<Modal>` declares
  `supportedOrientations={['portrait','landscape','landscape-left','landscape-right']}`.
- Co-located `<Screen>.styles.js` (layout only, no colours).
- Supabase only (Postgres + RLS, Storage, Realtime). Migrations idempotent, run
  by hand in the SQL editor.
- Native bridge surface stays identical across iOS/Android; do not add native
  methods for the overlay stack — it is JS-side compositing.
