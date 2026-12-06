import {
  MdSportsCricket, MdSportsSoccer, MdSportsBasketball, MdSportsTennis, MdSportsHockey, MdSportsKabaddi, MdSportsHandball,
} from 'react-icons/md';
import { GiShuttlecock } from 'react-icons/gi';
import { MdDirectionsRun } from 'react-icons/md';

/**
 * Sports the app knows about. `fixtures: true` = the backend's fixtures provider covers it
 * (server/src/services/sports.js); the others still have highlights.
 * `light` is the colour of the stage light behind the sport's artwork — kept in the red family
 * so every card reads as one brand.
 */
export const SPORTS = [
  { key: 'cricket', label: 'Cricket', Icon: MdSportsCricket, light: '#E50914', fixtures: true },
  { key: 'football', label: 'Football', Icon: MdSportsSoccer, light: '#FF2A2A', fixtures: true },
  { key: 'basketball', label: 'Basketball', Icon: MdSportsBasketball, light: '#FF4B1F', fixtures: false },
  { key: 'tennis', label: 'Tennis', Icon: MdSportsTennis, light: '#C40018', fixtures: true },
  { key: 'badminton', label: 'Badminton', Icon: GiShuttlecock, light: '#E8213A', fixtures: true },
  { key: 'hockey', label: 'Hockey', Icon: MdSportsHockey, light: '#B3000F', fixtures: true },
  { key: 'kabaddi', label: 'Kabaddi', Icon: MdSportsKabaddi, light: '#F5C542', fixtures: false },
  { key: 'athletics', label: 'Athletics', Icon: MdDirectionsRun, light: '#CF1632', fixtures: false },
  { key: 'other', label: 'Other Sports', Icon: MdSportsHandball, light: '#850000', fixtures: false },
];

export const SPORT_BY_KEY = Object.fromEntries(SPORTS.map((s) => [s.key, s]));
export const sportLabel = (key) => SPORT_BY_KEY[key]?.label || (key ? key[0].toUpperCase() + key.slice(1) : 'Sport');
export const sportTint = (key) => SPORT_BY_KEY[key]?.light || '#E50914';
export const CATEGORY_ART = {
  basketball: '/sports-art/basketball.png',
  tennis: '/sports-art/tennis.png',
  badminton: '/sports-art/badminton.png',
  kabaddi: '/sports-art/kabaddi.png',
  other: '/sports-art/other.png',
};

/** Charcoal tile lit by the sport's red stage light (no team or tournament artwork). */
export const tileBackground = (key) =>
  `radial-gradient(110% 90% at 100% 0%, ${sportTint(key)}40 0%, transparent 55%), linear-gradient(160deg, #1D1D1D 0%, #111111 100%)`;

/** Sports that have their own sidebar entry; everything else lives under "Other Sports". */
export const PRIMARY_SPORTS = ['cricket', 'football'];
export const OTHER_SPORTS = SPORTS.filter((s) => !PRIMARY_SPORTS.includes(s.key) && s.key !== 'other');
