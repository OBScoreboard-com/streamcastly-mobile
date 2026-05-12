/**
 * Scoreboard template registry.
 *
 * To add a new template: drop a component in this folder following the same
 * forwardRef + props contract, then append one entry to TEMPLATES below — no
 * other file needs to change.
 *
 * Component prop contract:
 *   teamA, teamB         player/team names
 *   pointsA, pointsB     current game score (number or string e.g. 'Ad')
 *   gamesA, gamesB       games won this set
 *   setsA, setsB         sets won (only used by 3-column templates)
 *   servingTeam          'A' | 'B' | null
 *   width                pixel width; component computes height from its viewBox
 */
import PickleballBlue from './PickleballBlue';
import ClassicDark from './ClassicDark';
import BroadcastRed from './BroadcastRed';
import ClubMinimal from './ClubMinimal';

export const TEMPLATES = [
  {
    id: 'pickleball-blue',
    name: 'Pickleball Blue',
    description: 'Classic blue scoreboard, two score columns.',
    columns: 2,
    accent: '#0162a2',
    component: PickleballBlue,
  },
  {
    id: 'classic-dark',
    name: 'Classic Dark',
    description: 'ESPN-style ticker. Three columns: sets, games, points.',
    columns: 3,
    accent: '#FFD700',
    component: ClassicDark,
  },
  {
    id: 'broadcast-red',
    name: 'Broadcast Red',
    description: 'TV lower-third with a red brand block and LIVE badge.',
    columns: 2,
    accent: '#cc0000',
    component: BroadcastRed,
  },
  {
    id: 'club-minimal',
    name: 'Club Minimal',
    description: 'Light, friendly look with green pill accents.',
    columns: 2,
    accent: '#2e7d32',
    component: ClubMinimal,
  },
];

export const DEFAULT_TEMPLATE_ID = 'pickleball-blue';

export function getTemplate(id) {
  return TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
}
