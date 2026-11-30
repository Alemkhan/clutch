import type { ReactNode } from 'react';
import type { BoardPlayerFields } from '@clutch/shared';
import { messagesFor } from '../../i18n/messages';
import { displayPlayerName } from '../../i18n/playerName';
import { m as avatarMessages } from '../avatars/messages';

/** Имя в строке таблицы: скрывшийся игрок - просто «Игрок». */
export function boardName(entry: { displayName: string } & BoardPlayerFields): string {
  return entry.hidden ? messagesFor(avatarMessages).hiddenPlayer : displayPlayerName(entry.displayName);
}

/**
 * Строка таблицы: с публичным профилем - кнопка, которая его открывает; без профиля (скрывшийся,
 * своя строка) - обычная строка. Внутри всегда `solo-board-row`, снаружи - элемент списка.
 */
export function BoardRow({ className, profileId, onOpenProfile, children }: {
  className: string;
  profileId?: string;
  onOpenProfile?: (profileId: string) => void;
  children: ReactNode;
}) {
  if (!profileId || !onOpenProfile) return <li className="board-item"><div className={className}>{children}</div></li>;
  return (
    <li className="board-item">
      <button type="button" className={`${className} board-row-button`} onClick={() => onOpenProfile(profileId)}>
        {children}
        <span className="visually-hidden">{messagesFor(avatarMessages).openProfile}</span>
        <span className="board-row-chevron" aria-hidden="true">›</span>
      </button>
    </li>
  );
}
