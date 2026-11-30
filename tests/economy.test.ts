/// <reference types="node" />
/// <reference types="@cloudflare/workers-types" />

import { createHash, createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AVATARS,
  CURRENT_HAMMER_MINI_GAME,
  DAILY_RULES_VERSION,
  dailyKey,
  dailyQuestionSet,
  LIMITED_COPIES,
  setPar,
  SPIN_COST,
  type AsyncMatchRound,
  type PublicProfileResponse,
  type SoloLeaderboardResponse,
  type SpinResponse,
  type WalletResponse,
} from '@clutch/shared';
import app from '../apps/api/src/index';
import { deletePlayerAccount } from '../apps/api/src/account/deleteAccount';
import { createTestD1, type TestD1 } from './helpers/testD1';

const secret = 'test-session-signing-secret-at-least-32-characters';
const NOW = Date.parse('2026-12-01T07:00:00Z'); // 12:00 по Алматы, первый день экономики
const TODAY = dailyKey(NOW);
const SET = dailyQuestionSet('general', NOW, 0);
const PAR = setPar(SET.questions);
const allow: RateLimit = { limit: async () => ({ success: true }) };
const databases: TestD1[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  for (const db of databases.splice(0)) db.sqlite.close();
});

function database(): TestD1 {
  const db = createTestD1();
  databases.push(db);
  return db;
}

function guest(label: string) {
  const hex = createHash('sha256').update(label).digest('hex').slice(0, 32).split('');
  hex[12] = '4'; hex[16] = '8';
  const sub = `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20).join('')}`;
  const now = Math.floor(Date.now() / 1000);
  const signed = `v1.${Buffer.from(JSON.stringify({ v: 1, sub, iat: now - 1, exp: now + 3600 })).toString('base64url')}`;
  return { authorization: `Bearer ${signed}.${createHmac('sha256', secret).update(signed).digest('base64url')}`, playerId: `guest:${sub}` };
}

function call(db: TestD1, method: 'GET' | 'POST', path: string, authorization: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: { 'content-type': 'application/json', authorization },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, { DB: db.binding, API_RATE_LIMITER: allow, TELEGRAM_BOT_TOKEN: 'test', SESSION_SIGNING_SECRET: secret, ENVIRONMENT: 'test', TELEGRAM_MINI_APP_LINK: 'https://t.me/testbot?startapp' });
}

let counter = 0;
/** Законченный забег дня на сегодняшнем наборе: дошёл до 100% за `rounds` кругов. */
function dailyFinish(db: TestD1, playerId: string, name: string, rounds = 4) {
  counter += 1;
  const at = Date.now() - 60_000 + counter;
  const played: AsyncMatchRound[] = Array.from({ length: rounds }, (_, index) => ({
    questionId: SET.questions[index].id, correct: true, responseTimeMs: 1000, progressAwarded: 25, playerProgressAfter: 100,
  }));
  db.sqlite.prepare(`INSERT INTO match_runs (id, player_id, display_name, category, questions_json, rounds_json, progress,
      correct_count, status, created_at, completed_at, rules_version, mini_game_id, mini_game_config_json, ghost_eligible,
      question_set_id, reached_target, set_par, solo_score)
    VALUES (?, ?, ?, 'general', ?, ?, 100, ?, 'completed', ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`)
    .run(`run-${counter}`, playerId, name, JSON.stringify(SET.questions), JSON.stringify(played), rounds, at - 1000, at,
      DAILY_RULES_VERSION, CURRENT_HAMMER_MINI_GAME.id, JSON.stringify(CURRENT_HAMMER_MINI_GAME.config), SET.questionSetId, PAR, rounds / PAR);
}

const walletOf = async (db: TestD1, who: { authorization: string }) =>
  await (await call(db, 'GET', '/api/wallet', who.authorization)).json() as WalletResponse;
const spinOnce = (db: TestD1, who: { authorization: string }) => call(db, 'POST', '/api/avatars/spin', who.authorization);

/** История из `count` обычных круток: следующая упрётся в гарантию. */
function pastSpins(db: TestD1, playerId: string, count: number) {
  for (let index = 0; index < count; index++) {
    db.sqlite.prepare(`INSERT INTO avatar_spins (id, player_id, avatar_id, rarity, duplicate, created_at) VALUES (?, ?, 'v-upor', 'common', 1, ?)`)
      .run(`old-${playerId}-${index}`, playerId, NOW - 100_000 + index);
  }
}

describe('coins', () => {
  it('starts at 100, pays for today\'s finish and guess, and a recount adds nothing', async () => {
    const db = database();
    const me = guest('me');
    expect((await walletOf(db, me)).balance).toBe(100);
    dailyFinish(db, me.playerId, 'Ая');
    db.sqlite.prepare(`INSERT OR IGNORE INTO tiebreaker_questions (id, prompt, unit, answer, source_url, as_of_date, active_date, explanation_json, created_at)
      VALUES ('q', 'Сколько?', '', 100, 'https://example.com', '2026-01-01', ?, '{"steps":[],"summary":""}', 1)`).run(TODAY);
    const question = db.sqlite.prepare('SELECT id FROM tiebreaker_questions WHERE active_date = ?').get(TODAY) as { id: string };
    db.sqlite.prepare(`INSERT INTO tiebreaker_answers (player_id, question_id, date_key, guess, multiplier, created_at) VALUES (?, ?, ?, 100, 1.2, ?)`)
      .run(me.playerId, question.id, TODAY, NOW);
    // Первый забег мог дать и уровень: опыт есть, база уровня записана при первом подсчёте.
    const after = await walletOf(db, me);
    expect(after.balance).toBeGreaterThanOrEqual(100 + 15 + 5);
    expect((await walletOf(db, me)).balance).toBe(after.balance);
  });
});

describe('avatar spin', () => {
  it('costs 50, gives an avatar, and refuses when the coins run out', async () => {
    const db = database();
    const me = guest('spinner');
    const first = await spinOnce(db, me);
    expect(first.status).toBe(200);
    const result = await first.json() as SpinResponse;
    expect(AVATARS.some((avatar) => avatar.id === result.avatarId)).toBe(true);
    expect(result.wallet.balance).toBe(100 - SPIN_COST + result.refund);
    expect(result.wallet.avatars.find((avatar) => avatar.id === result.avatarId)?.owned).toBe(true);
    let last = first.status;
    for (let index = 0; index < 5 && last === 200; index++) last = (await spinOnce(db, me)).status;
    expect(last).toBe(409);
    expect((await walletOf(db, me)).balance).toBeLessThan(SPIN_COST);
  });

  it('gives the fortieth spin a numbered legendary from its print run', async () => {
    const db = database();
    const me = guest('lucky');
    pastSpins(db, me.playerId, 39);
    const result = await (await spinOnce(db, me)).json() as SpinResponse;
    expect(result).toMatchObject({ rarity: 'legendary', copyNo: 1, duplicate: false });
    const item = result.wallet.avatars.find((avatar) => avatar.id === result.avatarId)!;
    expect(item).toMatchObject({ owned: true, copyNo: 1, copies: { total: LIMITED_COPIES.legendary, taken: 1 } });
    expect(result.wallet.pity.legendaryIn).toBe(40);
  });

  it('falls back to an epic when every legendary is sold out', async () => {
    const db = database();
    for (const avatar of AVATARS.filter((item) => item.rarity === 'legendary')) {
      for (let copy = 1; copy <= LIMITED_COPIES.legendary!; copy++) {
        db.sqlite.prepare('INSERT INTO player_avatars (player_id, avatar_id, copy_no, obtained_at) VALUES (?, ?, ?, 1)').run(`other:${avatar.id}:${copy}`, avatar.id, copy);
      }
    }
    const me = guest('late');
    pastSpins(db, me.playerId, 39);
    const result = await (await spinOnce(db, me)).json() as SpinResponse;
    expect(result.rarity).toBe('epic');
    expect(result.copyNo).toBe(1);
  });

  it('frees a limited copy when its owner deletes the account', async () => {
    const db = database();
    const me = guest('leaver');
    pastSpins(db, me.playerId, 39);
    const won = await (await spinOnce(db, me)).json() as SpinResponse;
    await deletePlayerAccount(db.binding, me.playerId);
    const other = await walletOf(db, guest('next'));
    expect(other.avatars.find((avatar) => avatar.id === won.avatarId)?.copies?.taken).toBe(0);
  });
});

describe('profiles on the board', () => {
  it('shows the equipped avatar and a public profile, hides a player who asked, and never leaks player ids', async () => {
    const db = database();
    const ann = guest('ann');
    const bob = guest('bob');
    dailyFinish(db, ann.playerId, 'Аня', 3);
    dailyFinish(db, bob.playerId, 'Боб', 4);
    pastSpins(db, ann.playerId, 39);
    const won = await (await spinOnce(db, ann)).json() as SpinResponse;
    expect((await call(db, 'POST', '/api/avatars/equip', ann.authorization, { avatarId: won.avatarId })).status).toBe(200);
    const notMine = AVATARS.find((avatar) => avatar.id !== won.avatarId)!.id;
    expect((await call(db, 'POST', '/api/avatars/equip', ann.authorization, { avatarId: notMine })).status).toBe(403);

    const viewer = guest('viewer');
    const board = await (await call(db, 'GET', '/api/solo-leaderboard?category=general', viewer.authorization)).json() as SoloLeaderboardResponse;
    expect(JSON.stringify(board)).not.toContain(ann.playerId);
    const annRow = board.entries.find((entry) => entry.displayName === 'Аня')!;
    expect(annRow).toMatchObject({ avatarId: won.avatarId });
    const profile = await (await call(db, 'GET', `/api/players/${annRow.profileId}`, viewer.authorization)).json() as PublicProfileResponse;
    expect(profile).toMatchObject({ displayName: 'Аня', avatarId: won.avatarId, avatarsOwned: 1, limited: [{ id: won.avatarId, copyNo: 1 }] });
    expect(profile.completedRuns).toBe(1);

    await call(db, 'POST', '/api/profile/visibility', ann.authorization, { visible: false });
    const hidden = await (await call(db, 'GET', '/api/solo-leaderboard?category=general', viewer.authorization)).json() as SoloLeaderboardResponse;
    expect(hidden.entries.map((entry) => [entry.rank, entry.displayName, entry.hidden ?? false])).toEqual([[1, '', true], [2, 'Боб', false]]);
    expect(hidden.entries[0]).not.toHaveProperty('profileId');
    expect(hidden.entries[0]).not.toHaveProperty('avatarId');
    expect((await call(db, 'GET', `/api/players/${annRow.profileId}`, viewer.authorization)).status).toBe(404);
    expect((await walletOf(db, ann)).visible).toBe(false);
  });
});
