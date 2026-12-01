import { useEffect, useState } from 'react';
import { LIMITED_COPIES, avatarById, type PublicProfileResponse } from '@clutch/shared';
import { fetchPlayerProfile } from '../../platform/api';
import { useMessages } from '../../i18n/messages';
import { displayPlayerName } from '../../i18n/playerName';
import { PlayerAvatar } from '../../ui/PlayerAvatar';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { avatarName } from '../avatars/Collection';
import { m as avatarMessages } from '../avatars/messages';
import { m as clanMessages } from '../clans/messages';
import { soloRoundsText } from '../myRuns/myRunsView';
import { AchievementGrid, daysText, LevelBar } from '../progress/Progress';
import { m } from './messages';

type PlayerProfileState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; profile: PublicProfileResponse };

/** Чужой профиль: та же статистика, что у своего, без настроек, плюс лимитки игрока. */
export function PlayerProfileView({ state, onBack }: { state: PlayerProfileState; onBack: () => void }) {
  const t = useMessages(m);
  const a = useMessages(avatarMessages);
  const c = useMessages(clanMessages);
  return (
    <section className="profile-screen root-tab">
      <ScreenHeader onBack={onBack} />
      {state.status === 'loading' && <div className="matchmaking-loading" role="status"><span /> {a.profileLoading}</div>}
      {state.status === 'error' && <p className="matchmaking-error" role="alert">{a.profileError}</p>}
      {state.status === 'ready' && (() => {
        const profile = state.profile;
        return <>
          <div className="profile-head">
            <span className={profile.champion ? 'profile-avatar is-champion' : 'profile-avatar'} aria-hidden="true">
              <PlayerAvatar seed={profile.displayName} emoji={profile.clanEmoji} avatarId={profile.avatarId} />
            </span>
            <h1 className="profile-name">{displayPlayerName(profile.displayName)}</h1>
            <p className="profile-tag">{profile.clanEmoji ? `${profile.clanEmoji} · ` : ''}{a.avatarsOwned(profile.avatarsOwned)}</p>
            {profile.champion && <p className="profile-tag profile-champion">🏆 {c.championFrame}</p>}
          </div>
          {profile.limited.length > 0 && (
            <section>
              <h2 className="section-heading">{a.limitedTitle}</h2>
              <ul className="profile-limited">
                {profile.limited.map((item) => {
                  const rarity = avatarById(item.id)?.rarity ?? 'epic';
                  return (
                    <li key={item.id}>
                      <span className={`collection-pic`} style={{ borderColor: `var(--rarity-${rarity})` }}><PlayerAvatar seed={item.id} avatarId={item.id} /></span>
                      {avatarName(item.id)} · {a.copy(item.copyNo, LIMITED_COPIES[rarity] ?? item.copyNo)}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <div className="home-stats-card">
            <div className="mini-stat">
              <span className="mini-stat-value">{profile.completedRuns}</span>
              <span className="mini-stat-label">{t.runs}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-value">{profile.reachedTargetRuns}</span>
              <span className="mini-stat-label">{t.finishes}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-stat-value">{profile.bestRounds === null ? '–' : soloRoundsText(profile.bestRounds)}</span>
              <span className="mini-stat-label">{t.bestFinish}</span>
            </div>
          </div>
          {profile.streak && (
            <div className="home-stats-card profile-streak">
              <div className="mini-stat">
                <span className="mini-stat-value">🔥 {profile.streak.current}</span>
                <span className="mini-stat-label">{t.streakNow}</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-value">{daysText(profile.streak.best)}</span>
                <span className="mini-stat-label">{t.streakBest}</span>
              </div>
            </div>
          )}
          {profile.level && <LevelBar level={profile.level} note={false} />}
          {profile.achievements && <AchievementGrid achievements={profile.achievements} />}
        </>;
      })()}
    </section>
  );
}

export function PlayerProfile({ profileId, onBack }: { profileId: string; onBack: () => void }) {
  const [state, setState] = useState<PlayerProfileState>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    fetchPlayerProfile(profileId, controller.signal).then(
      (profile) => setState({ status: 'ready', profile }),
      (error: unknown) => { if (!(error instanceof DOMException && error.name === 'AbortError')) setState({ status: 'error' }); },
    );
    return () => controller.abort();
  }, [profileId]);
  return <PlayerProfileView state={state} onBack={onBack} />;
}
