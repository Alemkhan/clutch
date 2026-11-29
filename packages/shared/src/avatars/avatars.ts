import type { Locale } from '../i18n/locale';

/**
 * Аватарки, которые выбиваются в крутилке за внутреннюю валюту. Картинки - мемы из подборки
 * владельца (2026-11-29), обрезаны в квадрат 512×512 и лежат в apps/web/public/avatars/<id>.jpg.
 * Редкость задаёт шанс выпадения; шансы и гарантия живут рядом, чтобы показывать их игрокам честно.
 */
export type AvatarRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface AvatarDefinition {
  id: string;
  rarity: AvatarRarity;
  name: Readonly<Record<Locale, string>>;
}

/** Шанс выпадения редкости за одну крутку, в процентах; в сумме 100. */
export const AVATAR_RARITY_ODDS: Readonly<Record<AvatarRarity, number>> = { common: 60, rare: 28, epic: 10, legendary: 2 };

/** Гарантия: эпическая или лучше не реже, чем раз в столько круток; легендарная - раз в столько. */
export const AVATAR_PITY: Readonly<{ epic: number; legendary: number }> = { epic: 10, legendary: 40 };

export const AVATARS: readonly AvatarDefinition[] = [
  { id: 'walter', rarity: 'legendary', name: { ru: 'Уолтер', en: 'Walter', kk: 'Уолтер' } },
  { id: 'batya', rarity: 'legendary', name: { ru: 'Батя', en: 'The Boss', kk: 'Көке' } },
  { id: 'dodo', rarity: 'legendary', name: { ru: 'Дооо братан', en: 'Yesss bro', kk: 'Иәәә бауырым' } },
  { id: 'wifhat', rarity: 'legendary', name: { ru: 'Пёс в шапке', en: 'Dog with a hat', kk: 'Бөрікті күшік' } },
  { id: 'mr-pens', rarity: 'legendary', name: { ru: 'Mr. Pen*s', en: 'Mr. Pen*s', kk: 'Mr. Pen*s' } },

  { id: 'ustakanilsya', rarity: 'epic', name: { ru: 'Устаканился', en: 'All settled', kk: 'Стақанға кірдім' } },
  { id: 'fku', rarity: 'epic', name: { ru: 'Факью', en: 'F*** you', kk: 'Факью' } },
  { id: 'batat', rarity: 'epic', name: { ru: 'Батат', en: 'Sweet potato', kk: 'Батат' } },
  { id: 'krolekot', rarity: 'epic', name: { ru: 'Кролекот', en: 'Bunnycat', kk: 'Қоянмысық' } },
  { id: 'oru', rarity: 'epic', name: { ru: 'Ору', en: 'Screaming', kk: 'Айқайлаймын' } },
  { id: 'shakhed', rarity: 'epic', name: { ru: 'Шахед', en: 'Shahed', kk: 'Шахед' } },
  { id: 'facepalm', rarity: 'epic', name: { ru: 'Фейспалм', en: 'Facepalm', kk: 'Фейспалм' } },

  { id: 'zlyuka', rarity: 'rare', name: { ru: 'Злюка', en: 'Grumpy', kk: 'Ашуланшақ' } },
  { id: 'hmm', rarity: 'rare', name: { ru: 'Хмм?', en: 'Hmm?', kk: 'Хмм?' } },
  { id: 'na-svyazi', rarity: 'rare', name: { ru: 'На связи', en: 'Call me', kk: 'Байланыстамын' } },
  { id: 'selfie', rarity: 'rare', name: { ru: 'Селфи в 3 ночи', en: '3 a.m. selfie', kk: 'Түнгі 3-тегі селфи' } },
  { id: 'chmonya', rarity: 'rare', name: { ru: 'Чмоня', en: 'Chmonya', kk: 'Чмоня' } },
  { id: 'pechenka', rarity: 'rare', name: { ru: 'Печенька', en: 'Cookie', kk: 'Печенье' } },

  { id: 'v-upor', rarity: 'common', name: { ru: 'В упор', en: 'Up close', kk: 'Тақап' } },
  { id: 'dovolny', rarity: 'common', name: { ru: 'Довольный', en: 'Pleased', kk: 'Риза' } },
  { id: 'pesel', rarity: 'common', name: { ru: 'Пёсель', en: 'Doggo', kk: 'Күшік' } },
  { id: 'ryzhik', rarity: 'common', name: { ru: 'Рыжик', en: 'Ginger', kk: 'Сарықай' } },
  { id: 'ulybaka', rarity: 'common', name: { ru: 'Улыбака', en: 'Smiley', kk: 'Күлегеш' } },
  { id: 'nyuhach', rarity: 'common', name: { ru: 'Нюхач', en: 'Sniffer', kk: 'Иіскегіш' } },
  { id: 'eeee', rarity: 'common', name: { ru: 'Ээээ', en: 'Uhhhh', kk: 'Әәәә' } },
];

export function avatarById(id: string): AvatarDefinition | null {
  return AVATARS.find((avatar) => avatar.id === id) ?? null;
}

/** Путь картинки на фронте (apps/web/public). */
export function avatarImagePath(id: string): string {
  return `/avatars/${id}.jpg`;
}
