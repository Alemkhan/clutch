import type { BoardPlayerFields } from '@clutch/shared';

/**
 * Публичные профили: у каждого игрока, попавшего в таблицу, есть случайный публичный id - по нему
 * открывается профиль. Внутренний player_id (в нём Telegram id) наружу не уходит. Здесь же
 * анонимность и надетая аватарка.
 */
export interface ProfileRow {
  player_id: string;
  public_id: string;
  hidden: number;
  avatar_id: string | null;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const PUBLIC_ID = /^[A-Za-z0-9]{12}$/;

function newPublicId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

/** Профили игроков; недостающие строки заводятся (без перезаписи существующих). */
export async function ensureProfiles(db: D1Database, playerIds: readonly string[], now = Date.now()): Promise<Map<string, ProfileRow>> {
  const ids = [...new Set(playerIds.filter(Boolean))];
  if (ids.length === 0) return new Map();
  const read = async () => (await db.prepare(`SELECT player_id, public_id, hidden, avatar_id FROM player_profiles
    WHERE player_id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(ids)).all<ProfileRow>()).results;
  let rows = await read();
  const missing = ids.filter((id) => !rows.some((row) => row.player_id === id));
  if (missing.length > 0) {
    await db.batch(missing.map((id) => db.prepare(`INSERT OR IGNORE INTO player_profiles (player_id, public_id, hidden, avatar_id, updated_at)
      VALUES (?1, ?2, 0, NULL, ?3)`).bind(id, newPublicId(), now)));
    rows = await read();
  }
  return new Map(rows.map((row) => [row.player_id, row]));
}

export async function ensureProfile(db: D1Database, playerId: string, now = Date.now()): Promise<ProfileRow> {
  return (await ensureProfiles(db, [playerId], now)).get(playerId)!;
}

/**
 * Поля игрока для строки таблицы. Скрывшийся остаётся на своём месте, но без имени, клана,
 * аватарки и ссылки на профиль.
 */
export function boardPlayerFields(profile: ProfileRow | undefined): BoardPlayerFields {
  if (!profile) return {};
  if (profile.hidden) return { hidden: true };
  return { profileId: profile.public_id, ...(profile.avatar_id ? { avatarId: profile.avatar_id } : {}) };
}

/**
 * Строка таблицы с учётом анонимности: имя и клан скрывшегося не отдаются. `champion` - игрок из
 * клана, выигравшего прошлую неделю (у скрывшегося не показывается).
 */
export function withBoardPlayer<T extends { displayName: string; clanEmoji?: string }>(
  entry: T,
  profile: ProfileRow | undefined,
  champion = false,
): T & BoardPlayerFields {
  const fields = boardPlayerFields(profile);
  if (!fields.hidden) return { ...entry, ...fields, ...(champion ? { champion: true as const } : {}) };
  const { clanEmoji: _clan, ...rest } = entry;
  return { ...(rest as T), displayName: '', ...fields };
}
