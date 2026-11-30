import type { PublicProfileResponse, SpinResponse, WalletResponse } from '@clutch/shared';
import { apiFetch } from './apiClient';

/** Клатчи, коллекция аватарок, шансы и анонимность игрока. */
export function fetchWallet(signal?: AbortSignal): Promise<WalletResponse> {
  return apiFetch('/api/wallet', { method: 'GET' }, signal);
}

/** Крутка за клатчи. 409 not_enough - не хватает. */
export function spinAvatar(): Promise<SpinResponse> {
  return apiFetch('/api/avatars/spin', { method: 'POST', body: '{}' });
}

/** Надеть аватарку из коллекции; null - снять. */
export function equipAvatar(avatarId: string | null): Promise<WalletResponse> {
  return apiFetch('/api/avatars/equip', { method: 'POST', body: JSON.stringify({ avatarId }) });
}

/** «Показывать меня другим». */
export function setProfileVisibility(visible: boolean): Promise<{ visible: boolean }> {
  return apiFetch('/api/profile/visibility', { method: 'POST', body: JSON.stringify({ visible }) });
}

/** Профиль другого игрока по публичному id из таблицы. */
export function fetchPlayerProfile(profileId: string, signal?: AbortSignal): Promise<PublicProfileResponse> {
  return apiFetch(`/api/players/${encodeURIComponent(profileId)}`, { method: 'GET' }, signal);
}
