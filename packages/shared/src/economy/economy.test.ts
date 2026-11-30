import { describe, expect, it } from 'vitest';
import { AVATARS } from '../avatars/avatars';
import { COINS, coinEarnings, ECONOMY_FROM, LIMITED_COPIES, pickAvatar, pityFromHistory, rollRarity, type CoinActivity } from './economy';

const D1 = ECONOMY_FROM;
const D2 = '2026-12-02';
const empty: CoinActivity = { dailyRuns: [], wikiPaths: [], guessDays: [], duels: [], dailyRunDays: [], level: 1, achievements: [] };
const total = (activity: Partial<CoinActivity>, base = { level: 1, achievements: [] as string[] }) =>
  coinEarnings({ ...empty, ...activity }, base).reduce((sum, entry) => sum + entry.amount, 0);

describe('coin earnings', () => {
  it('starts everyone with 100', () => {
    expect(coinEarnings(empty, { level: 1, achievements: [] })).toEqual([{ ref: 'start', amount: 100 }]);
  });

  it('pays a daily run: 5 to play, 10 more to finish, 5 per other finished category up to three', () => {
    expect(total({ dailyRuns: [{ day: D1, category: 'general', finished: false }] })).toBe(100 + 5);
    expect(total({ dailyRuns: [{ day: D1, category: 'general', finished: true }] })).toBe(100 + 15);
    const all = ['general', 'geography', 'history', 'languages', 'kz_history'].map((category) => ({ day: D1, category, finished: true }));
    expect(total({ dailyRuns: all })).toBe(100 + 15 + 3 * 5);
  });

  it('pays the Wiki Path, the guess and up to three duels a day', () => {
    expect(total({ wikiPaths: [{ day: D1, completed: true, gaveUp: false }, { day: D2, completed: false, gaveUp: true }] })).toBe(100 + 15 + 3);
    expect(total({ guessDays: [D1, D1, D2] })).toBe(100 + 2 * COINS.guess);
    const duels = Array.from({ length: 5 }, (_, index) => ({ day: D1, runId: `r${index}` }));
    expect(total({ duels })).toBe(100 + 3 * COINS.duel);
  });

  it('pays nothing for play before the launch day', () => {
    const before = '2026-11-30';
    expect(total({
      dailyRuns: [{ day: before, category: 'general', finished: true }],
      wikiPaths: [{ day: before, completed: true, gaveUp: false }],
      guessDays: [before],
      duels: [{ day: before, runId: 'x' }],
    })).toBe(100);
  });

  it('pays every seventh day of a streak, counting days before the launch', () => {
    const days = ['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', D1];
    expect(total({ dailyRunDays: days })).toBe(100 + COINS.streakWeek);
    expect(total({ dailyRunDays: days.filter((day) => day !== '2026-11-27') })).toBe(100);
  });

  it('pays levels and achievements gained after the first count only', () => {
    expect(total({ level: 5, achievements: ['a', 'b', 'c'] }, { level: 3, achievements: ['a'] })).toBe(100 + 2 * 20 + 2 * 20);
  });

  it('gives each event one stable key, so a recount adds nothing', () => {
    const activity: CoinActivity = { ...empty, dailyRuns: [{ day: D1, category: 'general', finished: true }], guessDays: [D1] };
    const refs = coinEarnings(activity, { level: 1, achievements: [] }).map((entry) => entry.ref);
    expect(new Set(refs).size).toBe(refs.length);
    expect(coinEarnings(activity, { level: 1, achievements: [] })).toEqual(coinEarnings(activity, { level: 1, achievements: [] }));
  });
});

describe('spin', () => {
  it('follows the published odds', () => {
    const none = { sinceEpic: 0, sinceLegendary: 0 };
    expect(rollRarity(0.01, none)).toBe('legendary');
    expect(rollRarity(0.05, none)).toBe('epic');
    expect(rollRarity(0.2, none)).toBe('rare');
    expect(rollRarity(0.9, none)).toBe('common');
    const counts: Record<string, number> = {};
    for (let index = 0; index < 10_000; index++) {
      const rarity = rollRarity((index + 0.5) / 10_000, none);
      counts[rarity] = (counts[rarity] ?? 0) + 1;
    }
    expect(counts).toEqual({ legendary: 200, epic: 1000, rare: 2800, common: 6000 });
  });

  it('guarantees an epic or better on the tenth spin and a legendary on the fortieth', () => {
    expect(rollRarity(0.99, { sinceEpic: 9, sinceLegendary: 9 })).toBe('epic');
    expect(rollRarity(0.01, { sinceEpic: 9, sinceLegendary: 9 })).toBe('legendary');
    expect(rollRarity(0.99, { sinceEpic: 0, sinceLegendary: 39 })).toBe('legendary');
    expect(pityFromHistory(['common', 'rare', 'epic', 'common', 'legendary'])).toEqual({ sinceEpic: 2, sinceLegendary: 4 });
    expect(pityFromHistory(['common', 'common'])).toEqual({ sinceEpic: 2, sinceLegendary: 2 });
  });

  it('never gives a limited avatar twice or past its print run, and falls back a rarity when all are gone', () => {
    const legendary = AVATARS.filter((avatar) => avatar.rarity === 'legendary').map((avatar) => avatar.id);
    const owned = new Set(legendary.slice(0, -1));
    expect(pickAvatar('legendary', 0, owned, new Map())).toEqual({ id: legendary.at(-1), rarity: 'legendary' });
    const soldOut = new Map(legendary.map((id) => [id, LIMITED_COPIES.legendary!]));
    expect(pickAvatar('legendary', 0.5, new Set(), soldOut).rarity).toBe('epic');
    const common = pickAvatar('common', 0.999, new Set(AVATARS.map((avatar) => avatar.id)), new Map());
    expect(common.rarity).toBe('common');
  });
});
