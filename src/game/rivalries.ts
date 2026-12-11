import {FIGHTER_SPECS} from './constants';
import {ElementStyle} from './types';

export interface BanterExchange {
  p1Line: string;
  p2Line: string;
  isRivalry: boolean;
}

interface RivalPairScript {
  a: ElementStyle;
  b: ElementStyle;
  aToB: string;
  bToA: string;
  aWinQuote: string;
  bWinQuote: string;
}

/**
 * Five canonical elemental rivalries + Sovereign Kurai boss interactions.
 */
const CANONICAL_RIVALRIES: RivalPairScript[] = [
  {
    a: 'fire',
    b: 'ice',
    aToB: 'Your frost will shatter before my blade.',
    bToA: 'Step closer, Kazan—your flame burns out in silence.',
    aWinQuote: 'Even glacier steel melts under an unbroken flame.',
    bWinQuote: 'Wildfire always surrenders to winter stillness.',
  },
  {
    a: 'wood',
    b: 'magma',
    aToB: 'Ash feeds the roots, Goro. You cannot burn the grove.',
    bToA: 'Every forest turns to cinders in the caldera!',
    aWinQuote: 'From scorched earth, new roots rise stronger.',
    bWinQuote: 'Not even ancient wood survives molten stone.',
  },
  {
    a: 'metal',
    b: 'water',
    aToB: 'Can your tide catch twin hooked steel, Kaito?',
    bToA: 'Steel rusts when crushed beneath the riptide, Jin.',
    aWinQuote: 'Precision cuts clean through every cresting wave.',
    bWinQuote: 'Rigid blades bend—and break—against the sea.',
  },
  {
    a: 'wind',
    b: 'lightning',
    aToB: 'Too slow to strike what rides the gale, Raiden!',
    bToA: 'Thunder outruns the storm itself, Hayate.',
    aWinQuote: 'Even lightning strikes empty air when the wind shifts.',
    bWinQuote: 'One flash across the sky—and the wind falls still.',
  },
  {
    a: 'light',
    b: 'venom',
    aToB: 'Your toxin hides in shadow, Mei. Step into the sun.',
    bToA: 'Even radiant saints fall to a single fang, Sora.',
    aWinQuote: 'Dawn purges every drop of lingering shadow venom.',
    bWinQuote: 'Light reveals all—except the strike already landed.',
  },
];

const CHALLENGER_VS_BOSS: Record<string, string> = {
  fire: 'Your eclipse crown burns today, Shogun!',
  earth: 'No throne stands against a tectonic breaker.',
  water: 'The tide reaches even your shadowed throne, Kurai.',
  wind: 'Let us see if an eclipse shogun can catch the wind.',
  lightning: 'One thunderbolt will split your astral crown!',
  ice: 'I will seal your crimson eclipse in permafrost.',
  light: 'Sovereign Kurai—the dawn has come to end your reign!',
  wood: 'The living grove reclaims what your shadow scorched.',
  metal: 'Dual odachi against twin hook swords—show me your edge.',
  magma: 'Your dark throne will sink into molten stone!',
  venom: 'Even a shogun bleeds beneath a gilded fang.',
};

const KURAI_INTRO_LINES = [
  'Kneel before the Eclipse Shogun.',
  'Two odachi. One unbroken darkness.',
  'Step into the crimson eclipse and be forgotten.',
];

const GENERIC_OPENERS: Record<ElementStyle, string[]> = {
  fire: ['Show me a flame worthy of my katana!', 'Draw steel—let the dojo burn!'],
  earth: ['Stand firm, if your footing can hold.', 'My warhammer spares no fragile guard.'],
  water: ['Flow with the strike, or drown beneath it.', 'Every gap invites the riptide.'],
  wind: ['Blink once and my daggers are behind you.', 'The gale never strikes the same spot twice.'],
  lightning: ['Respect the spark before thunder lands.', 'My staff moves at flash-step speed.'],
  ice: ['Keep your distance—the frost bites deep.', 'Clarity is cold, sharp, and merciless.'],
  light: ['Face me with honor beneath the sun.', 'Radiance leaves nowhere for doubt to hide.'],
  wood: ['Patience outlasts fury on every mat.', 'Watch your step—the roots remember.'],
  metal: ['One clean hook ends a careless swing.', 'Forged iron answers only to discipline.'],
  magma: ['Brace yourself—my axes hit like a quake!', 'Nothing standing escapes the caldera!'],
  venom: ['Careful—one scratch is all I need.', 'Dance too close and the venom takes hold.'],
  void: ['Witness the dominion of the Eclipse.', 'All styles bow before dual astral steel.'],
};

const GENERIC_VICTORY_QUOTES: Record<ElementStyle, string[]> = {
  fire: ['Victory belongs to those who never let the ember fade.'],
  earth: ['Like mountain bedrock—unmoved, unbroken.'],
  water: ['Calm as still water; lethal as the surging tide.'],
  wind: ['Gone like mist on the morning breeze.'],
  lightning: ['Precision at the speed of a thunderclap.'],
  ice: ['Stillness claims the mat once more.'],
  light: ['When light breaks through, no shadow endures.'],
  wood: ['Seasoned roots always outlast the storm.'],
  metal: ['Tempered in fire, proven in steel.'],
  magma: ['Crushed beneath the weight of molten earth.'],
  venom: ['Sweet, silent, and utterly inevitable.'],
  void: ['The Crimson Eclipse claims another challenger.'],
};

function hashPair(a: string, b: string, salt: number): number {
  let h = (salt + 2166136261) >>> 0;
  const s = `${a}:${b}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getPreFightBanter(
  p1Style: ElementStyle,
  p2Style: ElementStyle,
  isBossMatch: boolean,
  seedHint = 0,
): BanterExchange {
  if (isBossMatch || p2Style === 'void') {
    const kLine =
      KURAI_INTRO_LINES[hashPair(p1Style, 'void', seedHint) % KURAI_INTRO_LINES.length];
    return {
      p1Line: CHALLENGER_VS_BOSS[p1Style] ?? 'Draw your blades, Sovereign!',
      p2Line: kLine,
      isRivalry: true,
    };
  }

  for (const r of CANONICAL_RIVALRIES) {
    if (p1Style === r.a && p2Style === r.b) {
      return {p1Line: r.aToB, p2Line: r.bToA, isRivalry: true};
    }
    if (p1Style === r.b && p2Style === r.a) {
      return {p1Line: r.bToA, p2Line: r.aToB, isRivalry: true};
    }
  }

  if (p1Style === p2Style) {
    const spec = FIGHTER_SPECS[p1Style];
    return {
      p1Line: `A mirror of ${spec.title}? Let us test our edge.`,
      p2Line: 'Only one true master leaves this mat standing.',
      isRivalry: false,
    };
  }

  const p1Pool = GENERIC_OPENERS[p1Style] ?? ['Show me your resolve!'];
  const p2Pool = GENERIC_OPENERS[p2Style] ?? ['Come at me with everything!'];
  const h = hashPair(p1Style, p2Style, seedHint);
  return {
    p1Line: p1Pool[h % p1Pool.length],
    p2Line: p2Pool[(h >>> 3) % p2Pool.length],
    isRivalry: false,
  };
}

export function getVictoryQuote(
  winnerStyle: ElementStyle,
  loserStyle: ElementStyle,
  isBossWinner: boolean,
  seedHint = 0,
): string {
  if (isBossWinner || winnerStyle === 'void') {
    return 'The Crimson Eclipse endures. None stand equal to the Shogun.';
  }
  if (loserStyle === 'void') {
    return 'Even Sovereign Kurai’s eclipse shatters before unbroken mastery!';
  }
  for (const r of CANONICAL_RIVALRIES) {
    if (winnerStyle === r.a && loserStyle === r.b) return r.aWinQuote;
    if (winnerStyle === r.b && loserStyle === r.a) return r.bWinQuote;
  }
  const pool = GENERIC_VICTORY_QUOTES[winnerStyle] ?? ['Victory is forged through discipline.'];
  return pool[hashPair(winnerStyle, loserStyle, seedHint) % pool.length];
}
