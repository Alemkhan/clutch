/// <reference types="node" />
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AVATAR_RARITY_ODDS, AVATARS, avatarById, avatarImagePath } from './avatars';

const publicDir = fileURLToPath(new URL('../../../../apps/web/public', import.meta.url));

describe('avatar catalog', () => {
  it('has unique ids, a name in every language and an image for each avatar', () => {
    expect(new Set(AVATARS.map((avatar) => avatar.id)).size).toBe(AVATARS.length);
    for (const avatar of AVATARS) {
      expect(avatar.id).toMatch(/^[a-z0-9-]+$/);
      expect(Object.values(avatar.name).every((name) => name.trim().length > 0), avatar.id).toBe(true);
      expect(existsSync(`${publicDir}${avatarImagePath(avatar.id)}`), avatar.id).toBe(true);
    }
    // И наоборот: в папке нет картинок, которых нет в каталоге.
    expect(readdirSync(`${publicDir}/avatars`).map((file) => file.replace(/\.jpg$/, '')).sort())
      .toEqual(AVATARS.map((avatar) => avatar.id).sort());
    expect(avatarById('walter')?.rarity).toBe('legendary');
    expect(avatarById('nope')).toBeNull();
  });

  it('shows honest odds that add up to 100% and has every rarity', () => {
    expect(Object.values(AVATAR_RARITY_ODDS).reduce((sum, value) => sum + value, 0)).toBe(100);
    const counts = Object.fromEntries((Object.keys(AVATAR_RARITY_ODDS) as (keyof typeof AVATAR_RARITY_ODDS)[])
      .map((rarity) => [rarity, AVATARS.filter((avatar) => avatar.rarity === rarity).length]));
    expect(counts).toEqual({ common: 11, rare: 8, epic: 4, legendary: 2 });
  });
});
