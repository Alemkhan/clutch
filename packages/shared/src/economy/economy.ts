import { AVATAR_PITY, AVATAR_RARITY_ODDS, AVATARS, type AvatarRarity } from '../avatars/avatars';
import type { SoloProfileResponse } from '../index';

/**
 * Клатчи - внутренняя валюта: только зарабатываются в игре, за деньги не продаются. Начисления
 * выводятся из уже записанной игры (забеги, Вики-путь, «На глазок», серия, уровень) с этого дня;
 * сервер сводит их в журнал с уникальными ключами, поэтому повторный подсчёт ничего не удваивает.
 */
export const ECONOMY_FROM = '2026-12-01';

export const COINS = {
  start: 100,
  dailyPlay: 5,
  dailyFinish: 10,
  dailyExtraFinish: 5,
  dailyExtraMax: 3,
  wikiCompleted: 15,
  wikiGaveUp: 3,
  guess: 5,
  duel: 5,
  duelMaxPerDay: 3,
  streakWeek: 25,
  levelUp: 20,
  achievement: 20,
} as const;

export const SPIN_COST = 50;
/** Повтор обычной или редкой аватарки возвращает часть цены крутки. */
export const DUPLICATE_REFUND: Readonly<Record<'common' | 'rare', number>> = { common: 10, rare: 20 };
/** Тираж лимитированных: столько экземпляров каждой аватарки этой редкости на всю игру. */
export const LIMITED_COPIES: Readonly<Partial<Record<AvatarRarity, number>>> = { epic: 15, legendary: 5 };

export function isLimited(rarity: AvatarRarity): boolean {
  return LIMITED_COPIES[rarity] !== undefined;
}

export interface CoinActivity {
  /** Законченные забеги дня: день набора, категория, дошёл ли до 100%. */
  dailyRuns: readonly { day: string; category: string; finished: boolean }[];
  /** Вики-пути в конечном состоянии: пройден или сдался. */
  wikiPaths: readonly { day: string; completed: boolean; gaveUp: boolean }[];
  /** Дни, в которые игрок ответил на «На глазок». */
  guessDays: readonly string[];
  /** Законченные дуэли: день и id забега, по времени. */
  duels: readonly { day: string; runId: string }[];
  /** Все дни с забегом дня (за всю историю): серия считается и через дату запуска. */
  dailyRunDays: readonly string[];
  level: number;
  achievements: readonly string[];
}

/** Уровень и достижения на момент первого подсчёта: награда только за то, что получено после. */
export interface CoinBase {
  level: number;
  achievements: readonly string[];
}

export interface CoinEntry {
  ref: string;
  amount: number;
}

function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Все начисления за игру с ECONOMY_FROM. Ключ (`ref`) однозначно описывает событие: один и тот же
 * день или забег всегда даёт тот же ключ, поэтому журнал хранит его один раз.
 */
export function coinEarnings(activity: CoinActivity, base: CoinBase): CoinEntry[] {
  const entries: CoinEntry[] = [{ ref: 'start', amount: COINS.start }];
  const counted = (day: string) => day >= ECONOMY_FROM;

  const byDay = new Map<string, { played: boolean; finished: Set<string> }>();
  for (const run of activity.dailyRuns) {
    if (!counted(run.day)) continue;
    const day = byDay.get(run.day) ?? { played: false, finished: new Set<string>() };
    day.played = true;
    if (run.finished) day.finished.add(run.category);
    byDay.set(run.day, day);
  }
  for (const [day, info] of byDay) {
    if (info.played) entries.push({ ref: `daily:${day}`, amount: COINS.dailyPlay });
    if (info.finished.size > 0) entries.push({ ref: `daily-finish:${day}`, amount: COINS.dailyFinish });
    [...info.finished].sort().slice(1, 1 + COINS.dailyExtraMax)
      .forEach((category) => entries.push({ ref: `daily-extra:${day}:${category}`, amount: COINS.dailyExtraFinish }));
  }

  for (const wiki of activity.wikiPaths) {
    if (!counted(wiki.day)) continue;
    if (wiki.completed) entries.push({ ref: `wiki:${wiki.day}`, amount: COINS.wikiCompleted });
    else if (wiki.gaveUp) entries.push({ ref: `wiki:${wiki.day}`, amount: COINS.wikiGaveUp });
  }

  for (const day of new Set(activity.guessDays)) if (counted(day)) entries.push({ ref: `guess:${day}`, amount: COINS.guess });

  const duelsByDay = new Map<string, number>();
  for (const duel of activity.duels) {
    if (!counted(duel.day)) continue;
    const used = duelsByDay.get(duel.day) ?? 0;
    if (used >= COINS.duelMaxPerDay) continue;
    duelsByDay.set(duel.day, used + 1);
    entries.push({ ref: `duel:${duel.runId}`, amount: COINS.duel });
  }

  // Серия: каждый седьмой день подряд с забегом дня.
  let streak = 0;
  let previous: string | null = null;
  for (const day of [...new Set(activity.dailyRunDays)].sort()) {
    streak = previous !== null && nextDay(previous) === day ? streak + 1 : 1;
    previous = day;
    if (streak % 7 === 0 && counted(day)) entries.push({ ref: `streak:${day}`, amount: COINS.streakWeek });
  }

  for (let level = base.level + 1; level <= activity.level; level++) entries.push({ ref: `level:${level}`, amount: COINS.levelUp });
  const had = new Set(base.achievements);
  for (const id of activity.achievements) if (!had.has(id)) entries.push({ ref: `achievement:${id}`, amount: COINS.achievement });
  return entries;
}

/** Сколько круток прошло с последней эпической-или-лучше и с последней легендарной. */
export interface SpinPity {
  sinceEpic: number;
  sinceLegendary: number;
}

/** Крутки без нужной редкости по истории (от новых к старым). */
export function pityFromHistory(rarities: readonly AvatarRarity[]): SpinPity {
  const sinceEpic = rarities.findIndex((rarity) => rarity === 'epic' || rarity === 'legendary');
  const sinceLegendary = rarities.findIndex((rarity) => rarity === 'legendary');
  return {
    sinceEpic: sinceEpic === -1 ? rarities.length : sinceEpic,
    sinceLegendary: sinceLegendary === -1 ? rarities.length : sinceLegendary,
  };
}

/**
 * Редкость крутки. `roll` - случайное число [0, 1). Гарантия: эта крутка десятая без эпической -
 * будет эпическая или легендарная (в пропорции их шансов); сороковая без легендарной - легендарная.
 */
export function rollRarity(roll: number, pity: SpinPity): AvatarRarity {
  if (pity.sinceLegendary + 1 >= AVATAR_PITY.legendary) return 'legendary';
  if (pity.sinceEpic + 1 >= AVATAR_PITY.epic) {
    const legendaryShare = AVATAR_RARITY_ODDS.legendary / (AVATAR_RARITY_ODDS.legendary + AVATAR_RARITY_ODDS.epic);
    return roll < legendaryShare ? 'legendary' : 'epic';
  }
  let edge = 0;
  for (const rarity of ['legendary', 'epic', 'rare', 'common'] as const) {
    edge += AVATAR_RARITY_ODDS[rarity] / 100;
    if (roll < edge) return rarity;
  }
  return 'common';
}

const DOWNGRADE: Readonly<Record<AvatarRarity, AvatarRarity | null>> = { legendary: 'epic', epic: 'rare', rare: 'common', common: null };

/**
 * Какая аватарка выпала. Лимитированную нельзя получить второй раз и нельзя, если тираж разобран:
 * тогда берётся другая той же редкости, а если их нет - редкостью ниже. `roll` - [0, 1).
 */
export function pickAvatar(
  rarity: AvatarRarity,
  roll: number,
  owned: ReadonlySet<string>,
  taken: ReadonlyMap<string, number>,
): { id: string; rarity: AvatarRarity } {
  let current: AvatarRarity | null = rarity;
  while (current) {
    const cap = LIMITED_COPIES[current];
    const pool = AVATARS.filter((avatar) => avatar.rarity === current
      && (cap === undefined || (!owned.has(avatar.id) && (taken.get(avatar.id) ?? 0) < cap)));
    if (pool.length > 0) {
      const avatar = pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))];
      return { id: avatar.id, rarity: avatar.rarity };
    }
    current = DOWNGRADE[current];
  }
  const fallback = AVATARS.find((avatar) => avatar.rarity === 'common')!;
  return { id: fallback.id, rarity: 'common' };
}

// ---- Ответы API ----

export interface AvatarCollectionItem {
  id: string;
  rarity: AvatarRarity;
  owned: boolean;
  /** Номер своего экземпляра лимитированной. */
  copyNo?: number;
  /** Тираж лимитированной: сколько всего и сколько уже разобрано. */
  copies?: { total: number; taken: number };
}

export interface WalletResponse {
  balance: number;
  spinCost: number;
  odds: Readonly<Record<AvatarRarity, number>>;
  /** Через сколько круток гарантирована эпическая или лучше и легендарная. */
  pity: { epicIn: number; legendaryIn: number };
  avatars: AvatarCollectionItem[];
  equipped: string | null;
  /** Показывать ли игрока другим: имя в таблицах и профиль по нажатию. */
  visible: boolean;
}

export interface SpinResponse {
  avatarId: string;
  rarity: AvatarRarity;
  copyNo: number | null;
  duplicate: boolean;
  refund: number;
  wallet: WalletResponse;
}

/** Чужой профиль: та же статистика, что у своего, плюс то, чем игрок может похвастаться. */
export interface PublicProfileResponse extends SoloProfileResponse {
  displayName: string;
  avatarId: string | null;
  clanEmoji: string | null;
  /** Лимитированные аватарки игрока с номерами экземпляров. */
  limited: { id: string; copyNo: number }[];
  avatarsOwned: number;
  /** Игрок из клана, выигравшего прошлую неделю. */
  champion?: true;
}
