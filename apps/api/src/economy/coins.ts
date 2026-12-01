import {
  AVATAR_PITY,
  AVATAR_RARITY_ODDS,
  AVATARS,
  avatarById,
  coinEarnings,
  DAILY_RULES_VERSION,
  dailyKey,
  dayStartMs,
  DUEL_RULES_VERSION,
  DUPLICATE_REFUND,
  ECONOMY_FROM,
  isLimited,
  LIMITED_COPIES,
  pickAvatar,
  pityFromHistory,
  rollRarity,
  SPIN_COST,
  type AvatarRarity,
  type CoinActivity,
  type CoinBase,
  type SpinResponse,
  type WalletResponse,
} from '@clutch/shared';
import { dailyRunDays, getSoloProfile } from '../profile/profileRepository';
import { ensureProfile } from './profiles';
import { settleClanWeeks } from '../clans/clans';

/** Всё, за что положены клатчи, - из уже записанной игры. */
async function coinActivity(db: D1Database, playerId: string): Promise<CoinActivity> {
  const fromMs = dayStartMs(ECONOMY_FROM);
  const [daily, wiki, guesses, duels, days, profile] = await Promise.all([
    db.prepare(`SELECT substr(question_set_id, instr(question_set_id, ':') + 1, 10) AS day, category, MAX(reached_target) AS finished
      FROM match_runs WHERE player_id = ?1 AND rules_version = ?2 AND status = 'completed' AND question_set_id IS NOT NULL AND created_at >= ?3
      GROUP BY day, category`).bind(playerId, DAILY_RULES_VERSION, fromMs).all<{ day: string; category: string; finished: number | null }>(),
    db.prepare(`SELECT date_key, status, gave_up_at FROM wiki_path_runs WHERE player_id = ?1 AND date_key >= ?2`)
      .bind(playerId, ECONOMY_FROM).all<{ date_key: string; status: string; gave_up_at: number | null }>(),
    db.prepare('SELECT date_key FROM tiebreaker_answers WHERE player_id = ?1 AND date_key >= ?2').bind(playerId, ECONOMY_FROM).all<{ date_key: string }>(),
    db.prepare(`SELECT id, created_at FROM match_runs WHERE player_id = ?1 AND rules_version = ?2 AND status = 'completed' AND created_at >= ?3
      ORDER BY created_at, id`).bind(playerId, DUEL_RULES_VERSION, fromMs).all<{ id: string; created_at: number }>(),
    dailyRunDays(db, playerId),
    getSoloProfile(db, playerId),
  ]);
  return {
    dailyRuns: daily.results.map((row) => ({ day: row.day, category: row.category, finished: row.finished === 1 })),
    wikiPaths: wiki.results.map((row) => ({ day: row.date_key, completed: row.status === 'completed', gaveUp: row.gave_up_at !== null })),
    guessDays: guesses.results.map((row) => row.date_key),
    duels: duels.results.map((row) => ({ day: dailyKey(row.created_at), runId: row.id })),
    dailyRunDays: days,
    level: profile.level?.level ?? 1,
    achievements: (profile.achievements ?? []).filter((item) => item.unlocked).map((item) => item.id),
  };
}

const insertEntry = (db: D1Database, playerId: string, ref: string, amount: number, now: number) =>
  db.prepare('INSERT OR IGNORE INTO coin_ledger (player_id, ref, amount, created_at) VALUES (?1, ?2, ?3, ?4)').bind(playerId, ref, amount, now);

/**
 * Сводит начисления в журнал: дописывает только новые ключи. При первом подсчёте запоминает
 * уровень и достижения игрока - награда идёт лишь за полученные после запуска.
 */
export async function syncCoins(db: D1Database, playerId: string, now = Date.now()): Promise<void> {
  // Награда клану за прошлую неделю пишется при подведении итогов: подводим до чтения баланса.
  await settleClanWeeks(db, now);
  const [activity, existing] = await Promise.all([
    coinActivity(db, playerId),
    db.prepare('SELECT ref FROM coin_ledger WHERE player_id = ?1').bind(playerId).all<{ ref: string }>(),
  ]);
  const refs = new Set(existing.results.map((row) => row.ref));
  const statements: D1PreparedStatement[] = [];
  let base: CoinBase;
  if (!refs.has('start')) {
    base = { level: activity.level, achievements: activity.achievements };
    statements.push(insertEntry(db, playerId, `base:level:${activity.level}`, 0, now));
    for (const id of activity.achievements) statements.push(insertEntry(db, playerId, `base:achievement:${id}`, 0, now));
  } else {
    const levelRef = [...refs].find((ref) => ref.startsWith('base:level:'));
    base = {
      level: levelRef ? Number(levelRef.slice('base:level:'.length)) : 1,
      achievements: [...refs].filter((ref) => ref.startsWith('base:achievement:')).map((ref) => ref.slice('base:achievement:'.length)),
    };
  }
  for (const entry of coinEarnings(activity, base)) {
    if (!refs.has(entry.ref)) statements.push(insertEntry(db, playerId, entry.ref, entry.amount, now));
  }
  if (statements.length > 0) await db.batch(statements);
}

async function balanceOf(db: D1Database, playerId: string): Promise<number> {
  const row = await db.prepare('SELECT COALESCE(SUM(amount), 0) AS balance FROM coin_ledger WHERE player_id = ?1').bind(playerId)
    .first<{ balance: number }>();
  return row?.balance ?? 0;
}

const LIMITED_IDS = AVATARS.filter((avatar) => isLimited(avatar.rarity)).map((avatar) => avatar.id);

async function takenCopies(db: D1Database): Promise<Map<string, number>> {
  const { results } = await db.prepare(`SELECT avatar_id, COUNT(*) AS taken FROM player_avatars
    WHERE avatar_id IN (SELECT value FROM json_each(?1)) GROUP BY avatar_id`).bind(JSON.stringify(LIMITED_IDS))
    .all<{ avatar_id: string; taken: number }>();
  return new Map(results.map((row) => [row.avatar_id, row.taken]));
}

async function ownedAvatars(db: D1Database, playerId: string): Promise<Map<string, number | null>> {
  const { results } = await db.prepare('SELECT avatar_id, copy_no FROM player_avatars WHERE player_id = ?1').bind(playerId)
    .all<{ avatar_id: string; copy_no: number | null }>();
  return new Map(results.map((row) => [row.avatar_id, row.copy_no]));
}

async function spinHistory(db: D1Database, playerId: string): Promise<AvatarRarity[]> {
  const { results } = await db.prepare('SELECT rarity FROM avatar_spins WHERE player_id = ?1 ORDER BY created_at DESC, id DESC LIMIT ?2')
    .bind(playerId, AVATAR_PITY.legendary).all<{ rarity: AvatarRarity }>();
  return results.map((row) => row.rarity);
}

export async function wallet(db: D1Database, playerId: string, now = Date.now()): Promise<WalletResponse> {
  await syncCoins(db, playerId, now);
  const [balance, owned, taken, history, profile] = await Promise.all([
    balanceOf(db, playerId), ownedAvatars(db, playerId), takenCopies(db), spinHistory(db, playerId), ensureProfile(db, playerId, now),
  ]);
  const pity = pityFromHistory(history);
  return {
    balance,
    spinCost: SPIN_COST,
    odds: AVATAR_RARITY_ODDS,
    pity: { epicIn: Math.max(1, AVATAR_PITY.epic - pity.sinceEpic), legendaryIn: Math.max(1, AVATAR_PITY.legendary - pity.sinceLegendary) },
    avatars: AVATARS.map((avatar) => {
      const cap = LIMITED_COPIES[avatar.rarity];
      const copyNo = owned.get(avatar.id);
      return {
        id: avatar.id,
        rarity: avatar.rarity,
        owned: owned.has(avatar.id),
        ...(copyNo ? { copyNo } : {}),
        ...(cap !== undefined ? { copies: { total: cap, taken: taken.get(avatar.id) ?? 0 } } : {}),
      };
    }),
    equipped: profile.avatar_id && owned.has(profile.avatar_id) ? profile.avatar_id : null,
    visible: profile.hidden === 0,
  };
}

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** Выдать лимитированную: наименьший свободный номер, если тираж не разобран. */
async function grantLimited(db: D1Database, playerId: string, avatarId: string, now: number): Promise<number | null> {
  const cap = LIMITED_COPIES[avatarById(avatarId)!.rarity]!;
  const { results } = await db.prepare('SELECT copy_no FROM player_avatars WHERE avatar_id = ?1').bind(avatarId).all<{ copy_no: number }>();
  const used = new Set(results.map((row) => row.copy_no));
  let copyNo = 1;
  while (used.has(copyNo)) copyNo += 1;
  if (copyNo > cap) return null;
  const result = await db.prepare(`INSERT OR IGNORE INTO player_avatars (player_id, avatar_id, copy_no, obtained_at)
    SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM player_avatars WHERE avatar_id = ?2) < ?5`)
    .bind(playerId, avatarId, copyNo, now, cap).run();
  return Number(result.meta?.changes ?? 0) > 0 ? copyNo : null;
}

export type SpinResult = SpinResponse | 'not_enough';

/**
 * Крутка: списать цену (только если хватает - проверка внутри той же вставки), выбрать редкость
 * с гарантией и аватарку с учётом тиражей, выдать. Повтор обычной или редкой возвращает часть цены.
 */
export async function spin(db: D1Database, playerId: string, now = Date.now()): Promise<SpinResult> {
  await syncCoins(db, playerId, now);
  const spinId = crypto.randomUUID();
  const paid = await db.prepare(`INSERT INTO coin_ledger (player_id, ref, amount, created_at)
    SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COALESCE(SUM(amount), 0) FROM coin_ledger WHERE player_id = ?1) >= ?5`)
    .bind(playerId, `spin:${spinId}`, -SPIN_COST, now, SPIN_COST).run();
  if (Number(paid.meta?.changes ?? 0) === 0) return 'not_enough';

  try {
    const rarity = rollRarity(random(), pityFromHistory(await spinHistory(db, playerId)));
    let picked: { id: string; rarity: AvatarRarity } | null = null;
    let copyNo: number | null = null;
    let duplicate = false;
    // Лимитированную мог забрать соседний запрос: пара попыток, потом - редкость ниже.
    for (let attempt = 0; attempt < 3 && !picked; attempt++) {
      const [owned, taken] = await Promise.all([ownedAvatars(db, playerId), takenCopies(db)]);
      const choice = pickAvatar(rarity, random(), new Set(owned.keys()), taken);
      if (isLimited(choice.rarity)) {
        copyNo = await grantLimited(db, playerId, choice.id, now);
        if (copyNo !== null) picked = choice;
      } else {
        const inserted = await db.prepare(`INSERT OR IGNORE INTO player_avatars (player_id, avatar_id, copy_no, obtained_at)
          VALUES (?1, ?2, NULL, ?3)`).bind(playerId, choice.id, now).run();
        duplicate = Number(inserted.meta?.changes ?? 0) === 0;
        picked = choice;
      }
    }
    if (!picked) {
      const owned = await ownedAvatars(db, playerId);
      picked = pickAvatar('rare', random(), new Set(owned.keys()), new Map());
      const inserted = await db.prepare(`INSERT OR IGNORE INTO player_avatars (player_id, avatar_id, copy_no, obtained_at)
        VALUES (?1, ?2, NULL, ?3)`).bind(playerId, picked.id, now).run();
      duplicate = Number(inserted.meta?.changes ?? 0) === 0;
    }
    const refund = duplicate && (picked.rarity === 'common' || picked.rarity === 'rare') ? DUPLICATE_REFUND[picked.rarity] : 0;
    await db.batch([
      db.prepare('INSERT INTO avatar_spins (id, player_id, avatar_id, rarity, duplicate, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
        .bind(spinId, playerId, picked.id, picked.rarity, duplicate ? 1 : 0, now),
      ...(refund > 0 ? [insertEntry(db, playerId, `refund:${spinId}`, refund, now)] : []),
    ]);
    return { avatarId: picked.id, rarity: picked.rarity, copyNo, duplicate, refund, wallet: await wallet(db, playerId, now) };
  } catch (error) {
    // Что-то сломалось после списания: цена возвращается целиком.
    await insertEntry(db, playerId, `refund:${spinId}`, SPIN_COST, now).run();
    throw error;
  }
}
