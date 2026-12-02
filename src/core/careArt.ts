import type { Mood } from './care';

/** Speech-bubble icons and accessory bitmaps, baked once. */
export type BubbleIcon =
  | 'fish'
  | 'bone'
  | 'cheese'
  | 'seed'
  | 'egg'
  | 'tired'
  | 'sad'
  | 'heart'
  | 'water'
  | 'coffee'
  | 'bell';

const O = '#2b1d2a';
export const ICONS: Record<BubbleIcon, { palette: Record<string, string>; pixels: string[] }> = {
  fish: {
    palette: { o: O, b: '#6bb8ff', w: '#ffffff' },
    pixels: ['..oooo.o', '.obbwbob', 'obbbbbbo', '.obbbbob', '..oooo.o'],
  },
  bone: {
    palette: { o: O, w: '#fff6e0' },
    pixels: ['oo....oo', 'owoooowo', '.owwwwo.', 'owoooowo', 'oo....oo'],
  },
  cheese: {
    palette: { o: O, y: '#ffd65c', d: '#e0a92a' },
    pixels: ['....ooo.', '..ooyyo.', 'ooyydyyo', 'oyyyyydo', 'oooooooo'],
  },
  seed: {
    palette: { o: O, y: '#e8c36b', g: '#8ed04a' },
    pixels: ['..g..g..', '.oyo.oyo', '.oyo.oyo', '..o...o.', '........'],
  },
  egg: {
    palette: { o: O, w: '#fdf6e8', s: '#d8cdbb' },
    pixels: ['..oo..', '.owwo.', 'owwwso', 'owwwso', '.oooo.'],
  },
  tired: {
    palette: { o: O, r: '#ff5c6c' },
    pixels: ['ooooooo.', 'or....oo', 'or....oo', 'ooooooo.', '........'],
  },
  sad: {
    palette: { o: O, c: '#a49cbd', b: '#6bb8ff' },
    pixels: ['.oooo..', 'occcco.', 'oooooo.', '.b..b..', 'b..b...'],
  },
  heart: {
    palette: { o: O, r: '#ff5c8a', w: '#ffd0dc' },
    pixels: ['.oo.oo.', 'orworro', 'orrrrro', '.orrro.', '..oro..', '...o...'],
  },
  water: {
    palette: { o: O, b: '#6bb8ff', w: '#d8f0ff' },
    pixels: ['...o...', '..obo..', '.obwbo.', 'obwbbbo', 'obbbbbo', '.obbbo.', '..ooo..'],
  },
  bell: {
    palette: { o: O, y: '#ffd65c', d: '#e0a92a' },
    pixels: ['...o...', '..oyo..', '.oyyyo.', '.oyyyo.', 'oyyyydo', 'ooooooo', '...o...'],
  },
  coffee: {
    palette: { o: O, c: '#f3ece0', b: '#8a5a32', s: '#d8cdbb' },
    pixels: ['.s.s...', '..s.s..', 'oooooo.', 'obbbbooo', 'occcco.o', 'occccoo.', '.oooo...'],
  },
};

const FOOD: Record<string, BubbleIcon> = {
  cat: 'fish',
  dog: 'bone',
  mouse: 'cheese',
  bird: 'seed',
  snake: 'egg',
};

export function moodIcon(mood: Mood, species: string): BubbleIcon | null {
  if (mood === 'hungry') return FOOD[species] ?? 'fish';
  if (mood === 'tired') return 'tired';
  if (mood === 'sad') return 'sad';
  return null;
}
