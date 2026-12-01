import type { Hono } from 'hono';
import { avatarById, type PublicProfileResponse } from '@clutch/shared';
import type { Env } from '../env';
import { readJsonBody } from '../http/jsonBody';
import { getSoloProfile } from '../profile/profileRepository';
import { authenticate } from '../solo/soloShared';
import { spin, wallet } from './coins';
import { ensureProfile, PUBLIC_ID } from './profiles';
import { championPlayers } from '../clans/clans';

export function registerEconomyRoutes(app: Hono<{ Bindings: Env }>): void {
  app.get('/api/wallet', async (c) => {
    const identity = await authenticate(c, 'wallet');
    if (identity instanceof Response) return identity;
    return c.json(await wallet(c.env.DB, identity.playerId));
  });

  app.post('/api/avatars/spin', async (c) => {
    const identity = await authenticate(c, 'avatar-spin');
    if (identity instanceof Response) return identity;
    const result = await spin(c.env.DB, identity.playerId);
    if (result === 'not_enough') return c.json({ error: 'Not enough coins.', reason: 'not_enough' }, 409);
    return c.json(result);
  });

  /** Надеть аватарку из своей коллекции; null - снять (вернётся эмодзи клана или зверёк). */
  app.post('/api/avatars/equip', async (c) => {
    const identity = await authenticate(c, 'avatar-equip');
    if (identity instanceof Response) return identity;
    const parsed = await readJsonBody(c.req.raw, 256);
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);
    const body = parsed.value as { avatarId?: unknown } | null;
    const avatarId = body?.avatarId === null ? null : typeof body?.avatarId === 'string' ? body.avatarId : undefined;
    if (avatarId === undefined || (avatarId !== null && !avatarById(avatarId))) return c.json({ error: 'Unknown avatar.' }, 400);
    await ensureProfile(c.env.DB, identity.playerId);
    if (avatarId !== null) {
      const owned = await c.env.DB.prepare('SELECT 1 AS ok FROM player_avatars WHERE player_id = ?1 AND avatar_id = ?2')
        .bind(identity.playerId, avatarId).first();
      if (!owned) return c.json({ error: 'Avatar not owned.', reason: 'not_owned' }, 403);
    }
    await c.env.DB.prepare('UPDATE player_profiles SET avatar_id = ?2, updated_at = ?3 WHERE player_id = ?1')
      .bind(identity.playerId, avatarId, Date.now()).run();
    return c.json(await wallet(c.env.DB, identity.playerId));
  });

  /** «Показывать меня другим»: выключено - в таблицах «Игрок» без профиля, место остаётся. */
  app.post('/api/profile/visibility', async (c) => {
    const identity = await authenticate(c, 'profile-visibility');
    if (identity instanceof Response) return identity;
    const parsed = await readJsonBody(c.req.raw, 128);
    if (!parsed.ok) return c.json({ error: parsed.error }, parsed.status);
    const visible = (parsed.value as { visible?: unknown } | null)?.visible;
    if (typeof visible !== 'boolean') return c.json({ error: 'visible must be a boolean.' }, 400);
    await ensureProfile(c.env.DB, identity.playerId);
    await c.env.DB.prepare('UPDATE player_profiles SET hidden = ?2, updated_at = ?3 WHERE player_id = ?1')
      .bind(identity.playerId, visible ? 0 : 1, Date.now()).run();
    return c.json({ visible });
  });

  /** Профиль другого игрока по публичному id из таблицы. Скрывшийся - как несуществующий. */
  app.get('/api/players/:profileId', async (c) => {
    const identity = await authenticate(c, 'player-profile');
    if (identity instanceof Response) return identity;
    const publicId = c.req.param('profileId');
    if (!PUBLIC_ID.test(publicId)) return c.json({ error: 'Player not found.' }, 404);
    const db = c.env.DB;
    const row = await db.prepare('SELECT player_id, hidden, avatar_id FROM player_profiles WHERE public_id = ?1').bind(publicId)
      .first<{ player_id: string; hidden: number; avatar_id: string | null }>();
    if (!row || row.hidden) return c.json({ error: 'Player not found.' }, 404);
    const [name, clan, avatars, profile, champions] = await Promise.all([
      db.prepare(`SELECT display_name FROM (
          SELECT display_name, created_at FROM match_runs WHERE player_id = ?1
          UNION ALL SELECT display_name, created_at FROM wiki_path_runs WHERE player_id = ?1
        ) ORDER BY created_at DESC LIMIT 1`).bind(row.player_id).first<{ display_name: string }>(),
      db.prepare('SELECT c.emoji FROM clan_members m JOIN clans c ON c.emoji_key = m.emoji_key WHERE m.player_id = ?1')
        .bind(row.player_id).first<{ emoji: string }>(),
      db.prepare('SELECT avatar_id, copy_no FROM player_avatars WHERE player_id = ?1 ORDER BY obtained_at').bind(row.player_id)
        .all<{ avatar_id: string; copy_no: number | null }>(),
      getSoloProfile(db, row.player_id),
      championPlayers(db, [row.player_id]),
    ]);
    const owned = new Set(avatars.results.map((item) => item.avatar_id));
    return c.json({
      ...profile,
      displayName: name?.display_name ?? '',
      avatarId: row.avatar_id && owned.has(row.avatar_id) ? row.avatar_id : null,
      clanEmoji: clan?.emoji ?? null,
      limited: avatars.results.filter((item) => item.copy_no !== null).map((item) => ({ id: item.avatar_id, copyNo: item.copy_no! })),
      avatarsOwned: owned.size,
      ...(champions.has(row.player_id) ? { champion: true as const } : {}),
    } satisfies PublicProfileResponse);
  });
}
