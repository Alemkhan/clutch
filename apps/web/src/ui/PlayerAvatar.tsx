import { avatarById, avatarImagePath } from '@clutch/shared';
import { Creature } from './Creature';

/**
 * Аватар игрока: надетая аватарка из коллекции, иначе эмодзи его клана, а у игрока без клана -
 * зверёк из имени. Эмодзи рисуется в SVG с той же сеткой 64×64, что и зверёк, поэтому подходит к
 * любому размеру контейнера; картинка заполняет тот же круг.
 */
export function PlayerAvatar({ seed, emoji, avatarId, className = '' }: {
  seed: string;
  emoji?: string | null;
  avatarId?: string | null;
  className?: string;
}) {
  if (avatarId && avatarById(avatarId)) {
    return <img className={`creature avatar-image ${className}`.trim()} src={avatarImagePath(avatarId)} alt="" loading="lazy" decoding="async" draggable={false} />;
  }
  if (!emoji) return <Creature seed={seed} className={className} />;
  return (
    <svg className={`creature emoji-avatar ${className}`.trim()} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="32" fill="#efe8ff" />
      <text x="32" y="35" fontSize="38" textAnchor="middle" dominantBaseline="central">{emoji}</text>
    </svg>
  );
}
