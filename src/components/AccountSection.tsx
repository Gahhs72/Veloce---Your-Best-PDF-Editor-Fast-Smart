import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { EXTERNAL_CLOUD_PROVIDERS } from '../config/premiumCatalog';
import { useAuth } from '../context/AuthContext';
import {
  formatBillingModeLabel,
  formatPeriodEndIt,
  formatPlanLabel,
} from '../lib/authHelpers';

type AuthMode = 'signin' | 'signup' | 'magic_link' | 'reset';

interface AccountSectionProps {
  authPromptMessage: string | null;
  onDismissPrompt: () => void;
}

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

const AppleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
  </svg>
);

export const AccountSection: React.FC<AccountSectionProps> = ({
  authPromptMessage,
  onDismissPrompt,
}) => {
  const {
    user,
    profile,
    loading,
    profileLoading,
    isConfigured,
    signInWithEmail,
    signUpWithEmail,
    signInWithMagicLink,
    signInWithGoogle,
    signInWithApple,
    resetPassword,
    signOut,
    refreshProfile,
    getFreshSession,
  } = useAuth();

  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (authPromptMessage) onDismissPrompt();
  };

  const handleModeChange = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    resetFeedback();
    setOauthLoading(provider);
    try {
      const res =
        provider === 'google' ? await signInWithGoogle() : await signInWithApple();
      if (!res.ok) {
        setErrorMsg(
          res.error ??
            `L’accesso con ${provider === 'google' ? 'Google' : 'Apple'} non è disponibile al momento.`
        );
      }
    } finally {
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Inserisci un indirizzo email valido.');
      return;
    }

    if (authMode !== 'reset' && authMode !== 'magic_link' && !password) {
      setErrorMsg('Inserisci la password per continuare.');
      return;
    }

    if (authMode === 'signup' && password.length < 6) {
      setErrorMsg('La password deve contenere almeno 6 caratteri.');
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === 'signin') {
        const res = await signInWithEmail(cleanEmail, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Credenziali non valide.');
        } else {
          setPassword('');
          setSuccessMsg('Accesso effettuato con successo.');
        }
      } else if (authMode === 'signup') {
        const res = await signUpWithEmail(cleanEmail, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Impossibile completare la registrazione.');
        } else if (res.needsEmailConfirmation) {
          setPassword('');
          setSuccessMsg(
            'Registrazione completata. Controlla la tua email e clicca sul link di conferma per attivare l’account.'
          );
        } else {
          setPassword('');
          setSuccessMsg('Registrazione completata e accesso effettuato.');
        }
      } else if (authMode === 'magic_link') {
        const res = await signInWithMagicLink(cleanEmail);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Impossibile inviare il link magico.');
        } else {
          setSuccessMsg(
            'Email inviata! Controlla la tua casella di posta e usa il link magico per accedere senza password.'
          );
        }
      } else {
        const res = await resetPassword(cleanEmail);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Impossibile inviare l’email di recupero.');
        } else {
          setSuccessMsg(
            'Email di recupero inviata. Se l’indirizzo è registrato, riceverai un link per reimpostare la password.'
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    resetFeedback();
    setSubmitting(true);
    try {
      const res = await signOut();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Impossibile uscire in questo momento.');
      } else {
        setSuccessMsg('Disconnessione effettuata.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleManageSubscription = async () => {
    resetFeedback();
    setPortalLoading(true);
    try {
      const requestPortalSession = async (accessToken: string) => {
        const response = await fetch('/api/create-portal-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
        });
        const payload = (await response.json().catch(() => ({}))) as {
          url?: string;
          error?: string;
          code?: string;
        };
        return { response, payload };
      };

      const freshSession = await getFreshSession();
      if (!freshSession?.access_token) {
        setErrorMsg('Sessione non valida o scaduta. Effettua nuovamente l’accesso.');
        return;
      }

      let { response, payload } = await requestPortalSession(freshSession.access_token);

      if (
        response.status === 401 &&
        (payload.code === 'AUTH_SESSION_INVALID' || payload.code === 'AUTH_SESSION_MISSING')
      ) {
        const refreshedSession = await getFreshSession({ forceRefresh: true });
        if (refreshedSession?.access_token) {
          ({ response, payload } = await requestPortalSession(refreshedSession.access_token));
        }
      }

      if (!response.ok || !payload.url) {
        setErrorMsg(
          payload.error ||
            'Impossibile aprire il portale di gestione dell’abbonamento in questo momento.'
        );
        return;
      }

      window.location.href = payload.url;
    } catch {
      setErrorMsg('Errore di connessione al server di pagamento. Riprova tra poco.');
    } finally {
      setPortalLoading(false);
    }
  };

  const canManageSubscription = profile.plan !== 'free' && profile.billing_mode === 'monthly';
  const isBusy = submitting || portalLoading || oauthLoading !== null;

  return (
    <section
      id="account"
      aria-labelledby="account-heading"
      className="scroll-mt-24 pt-8 border-t border-slate-900/10 dark:border-white/10 space-y-6"
    >
      <div className="max-w-[68ch]">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0066e0]/10 dark:bg-blue-400/15 text-[#0066e0] dark:text-blue-300 text-xs font-semibold mb-2.5">
          <User className="w-3.5 h-3.5" />
          <span>Dashboard Account</span>
        </div>
        <h2
          id="account-heading"
          className="text-[24px] sm:text-[28px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
        >
          Area Personale e Servizi
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Verifica il tuo piano attivo, gestisci le preferenze di sincronizzazione o accedi per collegare in modo sicuro i tuoi servizi cloud preferiti.
        </p>
      </div>

      {!isConfigured && (
        <div
          role="alert"
          data-testid="supabase-missing-warning"
          className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-amber-500/10 dark:bg-amber-400/15 border border-amber-500/30 dark:border-amber-400/30 text-xs text-amber-900 dark:text-amber-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Configurazione autenticazione non disponibile: le variabili d&apos;ambiente Supabase non sono impostate. L&apos;editor PDF resta pienamente funzionante in modalità locale.
          </span>
        </div>
      )}

      {!user && authPromptMessage && (
        <div
          role="status"
          data-testid="auth-plan-prompt"
          className="flex items-start justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[#0066e0]/[0.08] dark:bg-blue-400/[0.12] border border-[#0066e0]/25 dark:border-blue-400/30 text-sm text-slate-900 dark:text-slate-50"
        >
          <div className="flex items-start gap-2.5">
            <Sparkles
              className="w-4 h-4 text-[#0066e0] dark:text-blue-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="font-medium">{authPromptMessage}</span>
          </div>
          <button
            type="button"
            onClick={onDismissPrompt}
            className="text-xs font-semibold text-[#0066e0] dark:text-blue-400 hover:underline shrink-0"
          >
            Chiudi
          </button>
        </div>
      )}

      {loading ? (
        <div
          data-testid="auth-loading"
          className="rounded-[20px] p-8 bg-white/85 dark:bg-[#161c24]/92 border border-slate-900/[0.09] dark:border-white/10 flex items-center justify-center gap-2.5 text-sm text-slate-600 dark:text-slate-300 shadow-sm"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#0066e0]" aria-hidden="true" />
          <span>Verifica della sessione in corso...</span>
        </div>
      ) : user ? (
        <div
          data-testid="account-dashboard"
          className="rounded-[22px] p-5 sm:p-7 bg-white/85 dark:bg-[#161c24]/92 border border-slate-900/[0.09] dark:border-white/10 space-y-6 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className="w-11 h-11 rounded-2xl bg-[#0066e0]/12 dark:bg-blue-400/15 text-[#0066e0] dark:text-blue-300 flex items-center justify-center shrink-0 font-display font-bold text-lg shadow-xs"
                aria-hidden="true"
              >
                {(user.email?.[0] || 'U').toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wide uppercase text-slate-500 dark:text-slate-400">
                  Utente autenticato
                </p>
                <p
                  data-testid="account-user-email"
                  className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate"
                >
                  {user.email}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canManageSubscription && (
                <button
                  type="button"
                  data-testid="manage-subscription-btn"
                  onClick={() => void handleManageSubscription()}
                  disabled={portalLoading || submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[#0066e0] hover:bg-[#0055bd] text-white disabled:opacity-60 disabled:cursor-not-allowed transition-colors active:scale-[0.98] whitespace-nowrap shadow-xs"
                >
                  {portalLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Apertura portale...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Gestisci abbonamento</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => void refreshProfile()}
                disabled={profileLoading || portalLoading}
                aria-label="Aggiorna stato profilo"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-900/[0.06] dark:bg-white/[0.08] hover:bg-slate-900/[0.1] dark:hover:bg-white/[0.12] disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${profileLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Aggiorna</span>
              </button>
              <button
                type="button"
                data-testid="auth-signout-btn"
                onClick={() => void handleSignOut()}
                disabled={submitting || portalLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/20 disabled:opacity-50 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Esci</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-200"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 3 summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div
              data-testid="profile-plan-card"
              className="rounded-[16px] p-4 border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.02] dark:bg-white/[0.02]"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Piano attivo
              </p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                <span>{profileLoading ? 'Caricamento...' : formatPlanLabel(profile.plan)}</span>
              </p>
            </div>
            <div
              data-testid="profile-billing-card"
              className="rounded-[16px] p-4 border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.02] dark:bg-white/[0.02]"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Modalità di pagamento
              </p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                {profileLoading ? 'Caricamento...' : formatBillingModeLabel(profile.billing_mode)}
              </p>
            </div>
            <div
              data-testid="profile-expiry-card"
              className="rounded-[16px] p-4 border border-slate-900/[0.08] dark:border-white/[0.08] bg-slate-900/[0.02] dark:bg-white/[0.02]"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Rinnovo / scadenza
              </p>
              <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                {profileLoading ? 'Caricamento...' : formatPeriodEndIt(profile.current_period_end)}
              </p>
            </div>
          </div>

          <ConnectedCloudsBlock />
        </div>
      ) : (
        <div className="rounded-[22px] p-5 sm:p-8 bg-white/85 dark:bg-[#161c24]/92 border border-slate-900/[0.09] dark:border-white/10 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 space-y-4">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-[#0066e0]/10 text-[#0066e0] dark:bg-blue-400/15 dark:text-blue-300">
                Accesso sicuro
              </span>
              <h3 className="text-[20px] sm:text-[22px] font-display font-semibold tracking-tight text-slate-900 dark:text-white">
                {authMode === 'signin'
                  ? 'Accedi al tuo account Veloce'
                  : authMode === 'signup'
                    ? 'Crea il tuo account gratuito'
                    : authMode === 'magic_link'
                      ? 'Link magico senza password'
                      : 'Recupera la password'}
              </h3>
              <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                {authMode === 'reset'
                  ? 'Inserisci l’email associata al tuo account per ricevere il link di ripristino sicuro.'
                  : authMode === 'magic_link'
                    ? 'Inserisci la tua email: ti invieremo un link monouso per accedere istantaneamente.'
                    : 'Collega il tuo profilo per sincronizzare le preferenze e abilitare in futuro l’accesso ai piani avanzati.'}
              </p>

              <div className="pt-2 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck
                  className="w-4 h-4 text-[#0066e0] dark:text-blue-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Protezione Supabase Auth integrata. Nessun dato bancario richiesto finché non decidi di sottoscrivere un piano.
                </span>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  data-testid="auth-google-btn"
                  disabled={!isConfigured || isBusy}
                  onClick={() => void handleOAuth('google')}
                  className="inline-flex items-center justify-center gap-2.5 w-full min-h-[44px] px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-900/15 dark:border-white/15 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors active:scale-[0.98]"
                >
                  {oauthLoading === 'google' ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#0066e0]" aria-hidden="true" />
                  ) : (
                    <GoogleIcon className="w-4 h-4 shrink-0" />
                  )}
                  <span>Continua con Google</span>
                </button>

                <button
                  type="button"
                  data-testid="auth-apple-btn"
                  disabled={!isConfigured || isBusy}
                  onClick={() => void handleOAuth('apple')}
                  className="inline-flex items-center justify-center gap-2.5 w-full min-h-[44px] px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 border border-slate-950/10 dark:border-white/10 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors active:scale-[0.98]"
                >
                  {oauthLoading === 'apple' ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <AppleIcon className="w-4 h-4 shrink-0" />
                  )}
                  <span>Continua con Apple</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 py-1">
                <span className="h-px flex-1 bg-slate-900/10 dark:bg-white/10" aria-hidden="true" />
                <span className="whitespace-nowrap font-medium">oppure via email</span>
                <span className="h-px flex-1 bg-slate-900/10 dark:bg-white/10" aria-hidden="true" />
              </div>

              <div className="space-y-4 rounded-[18px] p-4 sm:p-5 bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.08] dark:border-white/[0.08]">
                {authMode === 'reset' ? (
                  <button
                    type="button"
                    data-testid="auth-back-signin-btn"
                    onClick={() => handleModeChange('signin')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066e0] dark:text-blue-400 hover:underline"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Torna all&apos;accesso</span>
                  </button>
                ) : (
                  <div
                    role="tablist"
                    aria-label="Modalità di accesso con email"
                    className="grid grid-cols-3 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] border border-slate-900/10 dark:border-white/12 gap-0.5"
                  >
                    {(
                      [
                        { id: 'signin', label: 'Accedi' },
                        { id: 'signup', label: 'Registrati' },
                        { id: 'magic_link', label: 'Link magico' },
                      ] as const
                    ).map((mode) => {
                      const active = authMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`auth-mode-${mode.id}`}
                          onClick={() => handleModeChange(mode.id)}
                          className={`px-2 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[36px] text-center ${
                            active
                              ? 'bg-white dark:bg-[#1e2631] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <form
                  onSubmit={(e) => void handleSubmit(e)}
                  noValidate
                  data-testid="auth-form"
                  className="space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="auth-email-input"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                    >
                      Indirizzo email
                    </label>
                    <input
                      id="auth-email-input"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={!isConfigured || isBusy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@esempio.it"
                      className="w-full h-11 rounded-xl px-3.5 text-sm bg-white dark:bg-slate-950/70 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[#0066e0]/50 focus:border-[#0066e0] disabled:opacity-55 disabled:cursor-not-allowed transition-colors"
                    />
                  </div>

                  {authMode !== 'reset' && authMode !== 'magic_link' && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="auth-password-input"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          Password
                        </label>
                        {authMode === 'signin' && (
                          <button
                            type="button"
                            data-testid="auth-forgot-password-btn"
                            onClick={() => handleModeChange('reset')}
                            className="text-xs font-medium text-[#0066e0] dark:text-blue-400 hover:underline"
                          >
                            Password dimenticata?
                          </button>
                        )}
                      </div>
                      <input
                        id="auth-password-input"
                        name="password"
                        type="password"
                        autoComplete={
                          authMode === 'signup' ? 'new-password' : 'current-password'
                        }
                        required
                        minLength={6}
                        disabled={!isConfigured || isBusy}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          authMode === 'signup'
                            ? 'Almeno 6 caratteri'
                            : 'Inserisci la tua password'
                        }
                        className="w-full h-11 rounded-xl px-3.5 text-sm bg-white dark:bg-slate-950/70 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[#0066e0]/50 focus:border-[#0066e0] disabled:opacity-55 disabled:cursor-not-allowed transition-colors"
                      />
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      role="alert"
                      data-testid="auth-error-msg"
                      className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-800 dark:text-rose-200"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && (
                    <div
                      role="status"
                      data-testid="auth-success-msg"
                      className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-200"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      data-testid="auth-submit-btn"
                      disabled={!isConfigured || isBusy}
                      className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2.5 rounded-xl text-[13.5px] font-semibold bg-[#0066e0] hover:bg-[#0055bd] disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors active:scale-[0.98]"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Attendere...</span>
                        </>
                      ) : authMode === 'signin' ? (
                        <span>Accedi</span>
                      ) : authMode === 'signup' ? (
                        <span>Crea account</span>
                      ) : authMode === 'magic_link' ? (
                        <>
                          <Mail className="w-4 h-4" aria-hidden="true" />
                          <span>Invia link magico</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4" aria-hidden="true" />
                          <span>Invia link di recupero</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

const ConnectedCloudsBlock: React.FC = () => (
  <div className="space-y-3.5 pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
    <div>
      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
        Servizi Cloud Collegati
      </h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
        Integrazioni cloud esterne gratuite per aprire e salvare i tuoi PDF su richiesta esplicita. Nessun file viene caricato automaticamente.
      </p>
    </div>

    <div className="divide-y divide-slate-900/[0.07] dark:divide-white/[0.07]">
      {EXTERNAL_CLOUD_PROVIDERS.map((provider) => (
        <div
          key={provider.id}
          data-testid={`connected-account-${provider.id}`}
          className="py-3.5 first:pt-1 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
                {provider.name}
              </span>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 dark:bg-emerald-400/15 px-2 py-0.5 rounded-md">
                Gratuito · In sviluppo
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {provider.permissionsSummary}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold bg-slate-900/[0.07] dark:bg-white/[0.09] text-slate-500 dark:text-slate-400 border border-slate-900/10 dark:border-white/12 cursor-not-allowed whitespace-nowrap"
            >
              Collega
            </button>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium text-slate-400 dark:text-slate-500 border border-slate-900/[0.08] dark:border-white/10 cursor-not-allowed whitespace-nowrap"
            >
              Scollega
            </button>
          </div>
        </div>
      ))}
    </div>
  </div>
);
