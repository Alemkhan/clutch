import { useEffect, useRef, useState } from 'react';
import {
  AVATARS,
  avatarById,
  type AvatarCollectionItem,
  type AvatarRarity,
  type SpinResponse,
  type WalletResponse,
} from '@clutch/shared';
import { ApiError } from '../../platform/apiClient';
import { equipAvatar, spinAvatar } from '../../platform/api';
import { currentLocale } from '../../i18n/locale';
import { useMessages } from '../../i18n/messages';
import { PlayerAvatar } from '../../ui/PlayerAvatar';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { m } from './messages';


const RARITY_ORDER: readonly AvatarRarity[] = ['legendary', 'epic', 'rare', 'common'];
const SPIN_MIN_MS = 1200;

export function avatarName(id: string): string {
  return avatarById(id)?.name[currentLocale()] ?? id;
}

type SpinState =
  | { status: 'idle' }
  | { status: 'spinning'; face: string }
  | { status: 'reveal'; result: SpinResponse }
  | { status: 'error' };

/** Подпись лимитированной: свой номер или сколько ещё осталось в тираже. */
function copiesLabel(item: AvatarCollectionItem, t: (typeof m)['ru']): string | null {
  if (!item.copies) return null;
  if (item.copyNo) return t.copy(item.copyNo, item.copies.total);
  return t.copiesLeft(item.copies.total - item.copies.taken, item.copies.total);
}

export function Collection({ wallet, onWallet, onBack }: {
  wallet: WalletResponse;
  onWallet: (wallet: WalletResponse) => void;
  onBack: () => void;
}) {
  const t = useMessages(m);
  const [spin, setSpin] = useState<SpinState>({ status: 'idle' });
  const [equipping, setEquipping] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearInterval(timer.current); }, []);

  const canSpin = wallet.balance >= wallet.spinCost && spin.status !== 'spinning';
  const startSpin = async () => {
    if (!canSpin) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const faces = AVATARS.map((avatar) => avatar.id);
    setSpin({ status: 'spinning', face: faces[0] });
    if (!reduce) {
      timer.current = window.setInterval(() => {
        setSpin({ status: 'spinning', face: faces[Math.floor(Math.random() * faces.length)] });
      }, 90);
    }
    const started = Date.now();
    try {
      const result = await spinAvatar();
      const wait = reduce ? 0 : Math.max(0, SPIN_MIN_MS - (Date.now() - started));
      await new Promise((resolve) => window.setTimeout(resolve, wait));
      onWallet(result.wallet);
      setSpin({ status: 'reveal', result });
    } catch (error) {
      setSpin({ status: 'error' });
      if (error instanceof ApiError && error.status === 409) setSpin({ status: 'idle' });
    } finally {
      if (timer.current !== null) window.clearInterval(timer.current);
      timer.current = null;
    }
  };

  const wear = (avatarId: string | null) => {
    if (equipping) return;
    setEquipping(true);
    equipAvatar(avatarId).then(onWallet).finally(() => setEquipping(false));
  };

  const owned = wallet.avatars.filter((item) => item.owned).length;
  const missing = wallet.spinCost - wallet.balance;
  const reveal = spin.status === 'reveal' ? spin.result : null;
  const revealItem = reveal ? wallet.avatars.find((item) => item.id === reveal.avatarId) : undefined;

  return (
    <section className="collection-screen root-tab">
      <ScreenHeader onBack={onBack} title={t.collection} />
      <div className="collection-balance">
        <span className="collection-coins">🪙 {t.coins(wallet.balance)}</span>
        <span className="collection-count">{t.collectionCount(owned, wallet.avatars.length)}</span>
      </div>

      <div className={`spin-stage${reveal ? ` reveal rarity-${reveal.rarity}` : ''}`} aria-live="polite">
        {spin.status === 'spinning' && (
          <span className="spin-face spinning" aria-label={t.spinning}><PlayerAvatar seed="spin" avatarId={spin.face} /></span>
        )}
        {reveal && (
          <>
            <span className={`spin-face rarity-${reveal.rarity}`}><PlayerAvatar seed="spin" avatarId={reveal.avatarId} /></span>
            <strong className="spin-name">{avatarName(reveal.avatarId)}</strong>
            <span className={`spin-rarity rarity-${reveal.rarity}`}>
              {t.rarity(reveal.rarity)}{reveal.copyNo && revealItem?.copies ? ` · ${t.copy(reveal.copyNo, revealItem.copies.total)}` : ''}
            </span>
            <span className="spin-note">{reveal.duplicate ? t.duplicate(reveal.refund) : t.newAvatar}</span>
            {!reveal.duplicate && wallet.equipped !== reveal.avatarId && (
              <button type="button" className="ghost-btn" disabled={equipping} onClick={() => wear(reveal.avatarId)}>{t.equip}</button>
            )}
          </>
        )}
        {(spin.status === 'idle' || spin.status === 'error') && (
          <span className="spin-face idle" aria-hidden="true">?</span>
        )}
      </div>

      <button type="button" className="cta-btn spin-btn" disabled={!canSpin} onClick={() => { void startSpin(); }}>
        {spin.status === 'spinning' ? t.spinning : reveal ? t.spinAgain(wallet.spinCost) : t.spin(wallet.spinCost)}
      </button>
      {spin.status === 'error' && <p className="profile-setting-error" role="alert">{t.spinError}</p>}
      {missing > 0 && spin.status !== 'spinning' && <p className="collection-hint">{t.notEnough(missing)}</p>}
      <p className="collection-hint">{t.odds(wallet.odds.common, wallet.odds.rare, wallet.odds.epic, wallet.odds.legendary)}</p>
      <p className="collection-hint">{t.pity(wallet.pity.epicIn, wallet.pity.legendaryIn)}</p>

      {RARITY_ORDER.map((rarity) => (
        <section key={rarity} className="collection-group">
          <h2 className={`section-heading rarity-${rarity}`}>{t.rarityGroup(rarity)}</h2>
          <ul className="collection-grid">
            {wallet.avatars.filter((item) => item.rarity === rarity).map((item) => {
              const isOn = wallet.equipped === item.id;
              const label = copiesLabel(item, t);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`collection-tile rarity-${rarity}${item.owned ? ' owned' : ' locked'}${isOn ? ' on' : ''}`}
                    disabled={!item.owned || equipping}
                    aria-pressed={item.owned ? isOn : undefined}
                    onClick={() => wear(isOn ? null : item.id)}
                  >
                    <span className="collection-pic"><PlayerAvatar seed={item.id} avatarId={item.id} /></span>
                    <strong>{item.owned ? avatarName(item.id) : t.locked}</strong>
                    {label && <span className="collection-meta">{label}</span>}
                    {isOn && <span className="collection-meta on">{t.equipped}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {wallet.equipped && (
        <button type="button" className="profile-delete-link" disabled={equipping} onClick={() => wear(null)}>{t.unequip}</button>
      )}
      <p className="collection-hint">{t.howToEarn}</p>
    </section>
  );
}
