import type { Locale, PlayerAchievement } from '@clutch/shared';

/**
 * Названия и описания достижений на языке игрока. Сервер присылает русский текст (он же исходный);
 * здесь переводы по id. Нет перевода - показывается то, что прислал сервер.
 */
const TEXT: Readonly<Record<Exclude<Locale, 'ru'>, Readonly<Record<string, readonly [title: string, description: string]>>>> = {
  en: {
    first_run: ['First run', 'Finish your first run'],
    first_finish: ['To 100%', 'Reach 100% in a run'],
    fast_finish: ['Lightning', 'Reach 100% in 10 rounds or fewer'],
    streak_3: ['Three in a row', 'Play the daily run three days in a row'],
    streak_7: ['A week', 'Play the daily run seven days in a row'],
    streak_30: ['A month straight', 'Play the daily run 30 days in a row'],
    runs_10: ['Regular', 'Finish 10 runs'],
    runs_50: ['Veteran', 'Finish 50 runs'],
    correct_100: ['Scholar', 'Give 100 right answers'],
    correct_500: ['Walking encyclopedia', 'Give 500 right answers'],
    duel_wins_5: ['Duelist', 'Win 5 duels'],
    tiebreaker_5: ['Good eye', 'Answer Guesstimate 5 times'],
    wiki_path: ['Traveller', 'Reach the goal of a Wiki Path'],
    friend_challenge: ['Called friends', 'Challenge your friends'],
  },
  kk: {
    first_run: ['Алғашқы жарыс', 'Алғашқы жарысты аяқта'],
    first_finish: ['100%-ға дейін', 'Жарыста 100%-ға жет'],
    fast_finish: ['Найзағай', '100%-ға 10 айналымда не одан тез жет'],
    streak_3: ['Қатарынан үш күн', 'Күн жарысын қатарынан үш күн ойна'],
    streak_7: ['Апта', 'Күн жарысын қатарынан жеті күн ойна'],
    streak_30: ['Үзіліссіз ай', 'Күн жарысын қатарынан 30 күн ойна'],
    runs_10: ['Тұрақты ойыншы', '10 жарысты аяқта'],
    runs_50: ['Ардагер', '50 жарысты аяқта'],
    correct_100: ['Білгір', '100 дұрыс жауап бер'],
    correct_500: ['Жүретін энциклопедия', '500 дұрыс жауап бер'],
    duel_wins_5: ['Жекпе-жекші', '5 жекпе-жекте жең'],
    tiebreaker_5: ['Көзі дәл', '«Көзмөлшерге» 5 рет жауап бер'],
    wiki_path: ['Саяхатшы', '«Уики-жолды» мақсатқа дейін өт'],
    friend_challenge: ['Достарын шақырды', 'Достарыңа сын таста'],
  },
};

export function achievementText(achievement: PlayerAchievement, locale: Locale): { title: string; description: string } {
  const text = locale === 'ru' ? undefined : TEXT[locale][achievement.id];
  return text ? { title: text[0], description: text[1] } : { title: achievement.title, description: achievement.description };
}
