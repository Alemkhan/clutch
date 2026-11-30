-- Публичный профиль, клатчи и аватарки.
--
-- player_profiles: публичный id для ссылки на профиль из таблиц (внутренний player_id наружу не
-- уходит), анонимность («не показывать меня другим») и надетая аватарка. Строка заводится лениво.
CREATE TABLE player_profiles (
  player_id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  avatar_id TEXT,
  updated_at INTEGER NOT NULL
);

-- Журнал клатчей: начисления за игру выводятся из уже записанных событий и пишутся с уникальным
-- ключом (повторный подсчёт ничего не удваивает), траты на крутки - отрицательные строки.
-- Баланс - сумма. Строки «base:*» с нулём запоминают уровень и достижения на момент первого подсчёта.
CREATE TABLE coin_ledger (
  player_id TEXT NOT NULL,
  ref TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, ref)
) WITHOUT ROWID;

-- Аватарки игроков. У лимитированных есть номер экземпляра, общий на всю игру; у остальных NULL.
CREATE TABLE player_avatars (
  player_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  copy_no INTEGER,
  obtained_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, avatar_id),
  UNIQUE (avatar_id, copy_no)
);
CREATE INDEX idx_player_avatars_avatar ON player_avatars(avatar_id);

-- Крутки: по ним считается гарантия (сколько круток без эпической и легендарной).
CREATE TABLE avatar_spins (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  rarity TEXT NOT NULL CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
  duplicate INTEGER NOT NULL CHECK (duplicate IN (0, 1)),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_avatar_spins_player ON avatar_spins(player_id, created_at);
