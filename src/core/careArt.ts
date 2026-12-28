import type { Mood } from './care';

/** Speech-bubble icons and accessory bitmaps, baked once. */
export type BubbleIcon =
  | 'sun'
  | 'cloud'
  | 'snow'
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
  | 'bell'
  | 'party'
  | 'clock'
  | 'trash'
  | 'flag'
  | 'pumpkin'
  | 'candy'
  | 'star';

const O = '#2b1d2a';
export const ICONS: Record<BubbleIcon, { palette: Record<string, string>; pixels: string[] }> = {
  sun: {
    palette: { y: '#ffd65c', a: '#ff9f43' },
    pixels: ['y..y..y', '.yaaay.', '.aaaaa.', 'yaaaaay', '.aaaaa.', '.yaaay.', 'y..y..y'],
  },
  cloud: {
    palette: { o: O, w: '#dfe8f5', b: '#6bb8ff' },
    pixels: ['..ooo...', '.owwwoo.', 'owwwwwwo', 'oooooooo', '.b..b..b', 'b..b..b.'],
  },
  snow: {
    palette: { b: '#8fc4ff' },
    pixels: ['b..b..b', '.b.b.b.', '..bbb..', 'bbbbbbb', '..bbb..', '.b.b.b.', 'b..b..b'],
  },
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
  party: {
    palette: { o: O, f: '#ffd65c', w: '#fff6e0', p: '#ff8fb1', c: '#8a5a32' },
    pixels: ['..f.f..', '..o.o..', '.owowo.', 'opppppo', 'owwwwwo', 'occccco', '.ooooo.'],
  },
  clock: {
    palette: { o: O, w: '#ffffff', r: '#ff5c6c' },
    pixels: ['.ooooo.', 'owwowwo', 'owwowwo', 'owwooro', 'owwwwwo', '.ooooo.'],
  },
  trash: {
    palette: { o: O, g: '#a49cbd', d: '#6f678a', p: '#fff6e0' },
    pixels: ['..p.p..', 'ooooooo', '.ogdgo.', '.ogdgo.', '.ogdgo.', '..ooo..'],
  },
  flag: {
    palette: { o: O, r: '#e30a17', w: '#ffffff' },
    pixels: ['orrrrrrr', 'orwwrrrr', 'orwrrwrr', 'orwwrrrr', 'orrrrrrr', 'o.......'],
  },
  pumpkin: {
    palette: { o: O, g: '#5fa85a', p: '#ff8c32', d: '#c85a1a', y: '#ffd65c' },
    pixels: ['...g...', '.oooooo', 'opypypo', 'oppppdo', 'opyyydo', '.ooooo.'],
  },
  candy: {
    palette: { o: O, p: '#ff8fb1', w: '#ffffff' },
    pixels: ['o.....o', 'oo.o.oo', '.opwpo.', 'oo.o.oo', 'o.....o'],
  },
  star: {
    palette: { o: O, y: '#ffd65c' },
    pixels: ['...o...', '..oyo..', 'ooyyyoo', '.oyyyo.', '.oyoyo.', '.o...o.'],
  },
  coffee: {
    palette: { o: O, c: '#f3ece0', b: '#8a5a32', s: '#d8cdbb' },
    pixels: ['.s.s...', '..s.s..', 'oooooo.', 'obbbbooo', 'occcco.o', 'occccoo.', '.oooo...'],
  },
};

/** Small marks next to an animal's head: surprise, confusion, anger, joy, worry. */
export type Emote = 'exclaim' | 'question' | 'angry' | 'sparkle' | 'sweat';
export const EMOTES: Record<Emote, { palette: Record<string, string>; pixels: string[] }> = {
  exclaim: { palette: { o: O, y: '#ffd65c' }, pixels: ['oo', 'yo', 'yo', 'yo', '..', 'yo'] },
  question: {
    palette: { o: O, w: '#ffffff' },
    pixels: ['.www.', 'w...w', '...w.', '..w..', '.....', '..w..'],
  },
  angry: {
    palette: { r: '#ff3d5a' },
    pixels: ['.r.r.', 'rr.rr', '.....', 'rr.rr', '.r.r.'],
  },
  sparkle: {
    palette: { y: '#ffd65c', w: '#ffffff' },
    pixels: ['..y..', '..y..', 'yywyy', '..y..', '..y..'],
  },
  sweat: { palette: { b: '#6bb8ff', w: '#d8f0ff' }, pixels: ['.b.', 'bwb', 'bbb', '.b.'] },
};

const FOOD: Record<string, BubbleIcon> = {
  cat: 'fish',
  dog: 'bone',
  mouse: 'cheese',
  bird: 'seed',
  snake: 'egg',
  chicken: 'seed',
  duck: 'seed',
  owl: 'seed',
  horse: 'seed',
  unicorn: 'seed',
  hedgehog: 'egg',
  ants: 'seed',
};

export function moodIcon(mood: Mood, species: string): BubbleIcon | null {
  if (mood === 'hungry') return FOOD[species] ?? 'fish';
  if (mood === 'tired') return 'tired';
  if (mood === 'sad') return 'sad';
  return null;
}
