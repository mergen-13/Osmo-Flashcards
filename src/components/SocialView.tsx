import { loc } from '../lib/locale';
import { useState } from 'react';
import { Check, Copy, Link2, Play, Swords, Trophy, UserCheck, UserPlus, X } from 'lucide-react';
import type {
  DeckChallengeRecord,
  FriendshipRecord,
  LeaderboardRow,
  UiLanguage,
  UserProfile,
  VocabularyDeck,
} from '../types/vocab';
import type { CommunityDeck } from '../lib/cloud';
import { FeaturedLibrary } from './FeaturedLibrary';
import { CommunityDecks } from './CommunityDecks';
import { LEAGUE_LABELS, t } from '../lib/i18n';
import { LeagueEmblem } from './LeagueEmblem';

interface SocialViewProps {
  profile: UserProfile;
  uiLang: UiLanguage;
  friendships: FriendshipRecord[];
  deckChallenges: DeckChallengeRecord[];
  leaderboardPeriod: 'weekly' | 'monthly';
  leaderboardScope: 'global' | 'friends';
  leaderboardRows: LeaderboardRow[];
  onChangeLeaderboardPeriod: (p: 'weekly' | 'monthly') => void;
  onChangeLeaderboardScope: (s: 'global' | 'friends') => void;
  onSendFriendRequest: (username: string) => Promise<void>;
  onAcceptInviteCode: (code: string) => Promise<void>;
  onRespondFriendRequest: (friendshipId: string, action: 'accepted' | 'declined') => Promise<void>;
  onRemoveFriendship: (friendshipId: string) => Promise<void>;
  onPlayDeckChallenge: (challenge: DeckChallengeRecord) => void;
  decks: VocabularyDeck[];
  onImportCommunityDeck: (deck: CommunityDeck) => void;
  onStartDeck: (deck: VocabularyDeck) => void;
  signedIn: boolean;
  onRequestSignIn: () => void;
}

export function SocialView({
  profile,
  uiLang,
  friendships,
  deckChallenges,
  leaderboardPeriod,
  leaderboardScope,
  leaderboardRows,
  onChangeLeaderboardPeriod,
  onChangeLeaderboardScope,
  onSendFriendRequest,
  onAcceptInviteCode,
  onRespondFriendRequest,
  onRemoveFriendship,
  decks,
  onImportCommunityDeck,
  onStartDeck,
  signedIn,
  onRequestSignIn,
  onPlayDeckChallenge,
}: SocialViewProps) {
  const [friendUsername, setFriendUsername] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const inviteUrl = `${window.location.origin}${import.meta.env.BASE_URL}?invite=${profile.invite_code}`;

  const incomingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.direction === 'incoming',
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const handleCopyInvite = () => {
    void navigator.clipboard?.writeText(inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 1800);
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendUsername.trim()) return;
    setFeedback(null);
    try {
      await onSendFriendRequest(friendUsername.trim());
      setFriendUsername('');
      setFeedback({
        type: 'ok',
        msg: t(uiLang, 'Friend request sent.', 'Arkadaşlık isteği gönderildi.'),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : t(uiLang, 'Could not send request.', 'İstek gönderilemedi.'),
      });
    }
  };

  const handleRedeemInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    setFeedback(null);
    const extracted = inviteInput.includes('invite=')
      ? inviteInput.split('invite=')[1].split('&')[0]
      : inviteInput.trim();
    try {
      await onAcceptInviteCode(extracted);
      setInviteInput('');
      setFeedback({
        type: 'ok',
        msg: t(uiLang, 'Friend added via invite link!', 'Davet bağlantısı ile arkadaş eklendi!'),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : t(uiLang, "That invite code didn't work. Check it and try again.", 'Bu davet kodu çalışmadı. Kontrol edip tekrar dene.'),
      });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Library: extra courses you can pick (anatomy, exam words …); none of them are on by default */}
      <section>
        <h1 className="mb-3 text-2xl text-slate-900 dark:text-slate-100">{t(uiLang, 'Library', 'Kütüphane')}</h1>
        <FeaturedLibrary uiLang={uiLang} decks={decks} onImportCommunityDeck={onImportCommunityDeck} onStartDeck={onStartDeck} />
      </section>

      <section>
        <CommunityDecks
          uiLang={uiLang}
          decks={decks}
          signedIn={signedIn}
          onImportCommunityDeck={onImportCommunityDeck}
          onRequestSignIn={onRequestSignIn}
        />
      </section>

      {/* Friends, leaderboard and challenges: folded away until you have friends here */}
      <details className="group space-y-6" open={friendships.length > 0 || deckChallenges.length > 0}>
        <summary className="va-card flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-200 text-sky-900">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Friends & leaderboard', 'Arkadaşlar ve sıralama')}
            </span>
            <span className="mt-0.5 flex items-center gap-2 text-slate-400" aria-hidden="true">
              <Trophy className="h-4 w-4" />
              <Swords className="h-4 w-4" />
              <Link2 className="h-4 w-4" />
            </span>
          </span>
          <span className="text-xl font-black text-slate-400 transition-transform group-open:rotate-90" aria-hidden="true">›</span>
        </summary>
        <div className="mt-6 space-y-6">
      {/* Header & Shareable Invite Link */}
      <section className="va-card p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Friends & Leaderboards', 'Arkadaşlar ve Sıralamalar')}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t(
                uiLang,
                'Share your personal invite link so friends can join your arena and challenge you on vocabulary decks.',
                'Arkadaşlarının arenana katılması ve kelime destelerinde seninle yarışması için kişisel davet bağlantını paylaş.',
              )}
            </p>
          </div>

          <div className="va-inset flex items-center gap-2 px-3 py-2">
            <span className="max-w-[210px] truncate font-mono text-xs text-slate-600 dark:text-slate-300">
              {inviteUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="va-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedInvite ? t(uiLang, 'Copied', 'Kopyalandı') : t(uiLang, 'Copy Invite', 'Daveti Kopyala')}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-t border-slate-200/60 pt-5 sm:grid-cols-2 dark:border-slate-700/60">
          <form onSubmit={(e) => void handleAddFriend(e)} className="flex gap-2">
            <input
              type="text"
              value={friendUsername}
              onChange={(e) => setFriendUsername(e.target.value)}
              placeholder={t(uiLang, 'Add friend by username...', 'Kullanıcı adıyla arkadaş ekle...')}
              className="va-input min-w-0 flex-1 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="va-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {t(uiLang, 'Add', 'Ekle')}
            </button>
          </form>

          <form onSubmit={(e) => void handleRedeemInvite(e)} className="flex gap-2">
            <input
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder={t(uiLang, 'Paste friend invite link or code...', 'Davet bağlantısı veya kodu yapıştır...')}
              className="va-input min-w-0 flex-1 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="va-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(uiLang, 'Join', 'Katıl')}
            </button>
          </form>
        </div>

        {feedback && (
          <p
            className={`mt-3 text-sm font-medium ${
              feedback.type === 'ok'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {feedback.msg}
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Leaderboards */}
        <section className="lg:col-span-7 va-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Leaderboard', 'Liderlik Tablosu')}
            </h2>

            <div className="flex items-center gap-2">
              <div className="va-inset flex p-1">
                <button
                  type="button"
                  onClick={() => onChangeLeaderboardScope('friends')}
                  className={`va-radius-xs px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    leaderboardScope === 'friends'
                      ? 'va-btn-primary shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(uiLang, 'Friends', 'Arkadaşlar')}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLeaderboardScope('global')}
                  className={`va-radius-xs px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    leaderboardScope === 'global'
                      ? 'va-btn-primary shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(uiLang, 'Global', 'Genel')}
                </button>
              </div>

              <div className="va-inset flex p-1">
                <button
                  type="button"
                  onClick={() => onChangeLeaderboardPeriod('weekly')}
                  className={`va-radius-xs px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    leaderboardPeriod === 'weekly'
                      ? 'va-btn-primary shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(uiLang, 'Weekly', 'Haftalık')}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLeaderboardPeriod('monthly')}
                  className={`va-radius-xs px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    leaderboardPeriod === 'monthly'
                      ? 'va-btn-primary shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(uiLang, 'Monthly', 'Aylık')}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {leaderboardRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t(uiLang, 'Nobody here yet. Finish a lesson and be first.', 'Henüz kimse yok. Bir ders bitir, ilk sen ol.')}
              </p>
            ) : (
              leaderboardRows.map((row, index) => (
                <div
                  key={row.user_id}
                  className={`flex items-center justify-between gap-3 py-3 px-2.5 va-radius-sm ${
                    row.is_self ? 'va-inset va-selected-ring' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono text-xs font-bold text-slate-500 tabular-nums">
                      #{index + 1}
                    </span>
                    <LeagueEmblem tier={row.league_tier} size={24} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {row.display_name}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          @{row.username}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t(uiLang, 'Level', 'Seviye')} {row.current_level}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {loc(LEAGUE_LABELS[row.league_tier][uiLang])}
                      </div>
                    </div>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                      {row.period_xp} XP
                    </div>
                    {row.streak_count > 0 && (
                      <div className="text-xs text-amber-600 dark:text-amber-400">
                        {row.streak_count}d {t(uiLang, 'streak', 'seri')}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Friends & Deck Challenges */}
        <div className="lg:col-span-5 space-y-6">
          {incomingRequests.length > 0 && (
            <section className="va-card p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t(uiLang, 'Incoming Friend Requests', 'Gelen Arkadaşlık İstekleri')}
              </h3>
              <div className="mt-3 space-y-2">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="va-subcard flex items-center justify-between p-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {req.friend_profile.display_name}
                      </div>
                      <div className="text-xs text-slate-500">@{req.friend_profile.username}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onRespondFriendRequest(req.id, 'accepted')}
                        className="va-btn-primary p-1.5 cursor-pointer"
                        aria-label={t(uiLang, 'Accept', 'Kabul Et')}
                      >
                        <UserCheck className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRespondFriendRequest(req.id, 'declined')}
                        className="va-btn-secondary p-1.5 cursor-pointer"
                        aria-label={t(uiLang, 'Decline', 'Reddet')}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Deck Challenges */}
          <section className="va-card p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Swords className="h-4 w-4 va-accent-text" aria-hidden="true" />
              {t(uiLang, 'Friend Deck Challenges', 'Arkadaş Deste Düelloları')}
            </h3>
            {deckChallenges.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {t(
                  uiLang,
                  'No active deck challenges yet. Challenge a friend from any deck in the Decks tab.',
                  'Henüz aktif düello yok. Desteler sekmesinden bir arkadaşına meydan oku.',
                )}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {deckChallenges.map((ch) => (
                  <div
                    key={ch.id}
                    className="va-subcard p-3.5 text-xs"
                  >
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {ch.deck_title}
                    </div>
                    <div className="mt-1 text-slate-500 dark:text-slate-400">
                      {ch.challenger_name} vs {ch.challenged_name}
                    </div>
                    <div className="mt-2 flex items-center justify-between tabular-nums">
                      <span>
                        {ch.challenger_score !== null ? `${ch.challenger_score}%` : '—'}
                        {' vs '}
                        {ch.challenged_score !== null ? `${ch.challenged_score}%` : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPlayDeckChallenge(ch)}
                        className="va-btn-primary inline-flex items-center gap-1 px-2.5 py-1 font-semibold cursor-pointer"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        {t(uiLang, 'Play', 'Oyna')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Friends List */}
          <section className="va-card p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t(uiLang, 'Your Friends', 'Arkadaşların')} ({acceptedFriends.length})
            </h3>
            {acceptedFriends.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {t(
                  uiLang,
                  'Share your invite link above to connect with friends studying on Zekimo.',
                  'Zekimo’da çalışan arkadaşlarınla bağlantı kurmak için yukarıdaki davet bağlantını paylaş.',
                )}
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {acceptedFriends.map((f) => (
                  <div key={f.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <LeagueEmblem tier={f.friend_profile.league_tier} size={22} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {f.friend_profile.display_name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          @{f.friend_profile.username} · {f.friend_profile.xp_total} XP
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRemoveFriendship(f.id)}
                      className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      {t(uiLang, 'Remove', 'Kaldır')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
        </div>
      </details>
    </div>
  );
}
