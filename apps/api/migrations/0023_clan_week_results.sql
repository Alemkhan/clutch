-- Итоги недель войны кланов. Подводятся один раз после конца недели: места кланов с очками,
-- клатчи участникам призовых кланов (в coin_ledger, ключ clan-week:<неделя>) и отметка, что неделя
-- закрыта. Победитель прошлой недели - «чемпион»: золотая рамка у его участников на эту неделю.
CREATE TABLE clan_week_results (
  week_key TEXT NOT NULL,
  emoji_key TEXT NOT NULL,
  emoji TEXT NOT NULL,
  rank INTEGER NOT NULL,
  score INTEGER NOT NULL,
  PRIMARY KEY (week_key, emoji_key)
);
CREATE INDEX idx_clan_week_results_clan ON clan_week_results(emoji_key, rank);

CREATE TABLE clan_weeks_settled (
  week_key TEXT PRIMARY KEY,
  settled_at INTEGER NOT NULL
);
