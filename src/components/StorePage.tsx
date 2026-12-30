import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Minus,
  Moon,
  Shield,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  BILLING_MODE_META,
  EXTERNAL_CLOUD_PROVIDERS,
  FEATURE_COMPARISON_ROWS,
  PERMANENT_ADDONS,
  PREMIUM_PLANS,
  type BillingMode,
  type PlanId,
} from '../config/premiumCatalog';
import { useAuth } from '../context/AuthContext';
import { AccountSection } from './AccountSection';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface StorePageProps {
  isDark: boolean;
  hasOpenPdf: boolean;
  onToggleDark: () => void;
  onNavigateEditor: () => void;
  sampleProviderRef?: React.RefObject<MapSampleProvider | null>;
  focusAccountSignal?: number;
}

const NAV_SECTIONS = [
  { id: 'piani', label: 'Piani' },
  { id: 'confronto', label: 'Confronto' },
  { id: 'cloud', label: 'Cloud gratuiti' },
  { id: 'moduli', label: 'Moduli singoli' },
  { id: 'account', label: 'Account' },
  { id: 'faq', label: 'FAQ' },
] as const;

const STORE_FAQS = [
  {
    q: "L'editor PDF base rimarrà davvero gratuito per sempre?",
    a: "Sì, al 100%. Tutte le funzioni base attuali (scrittura, evidenziazione, disegno, firme, forme, unione PDF e gestione pagine) non richiederanno mai un abbonamento e potrai usarle liberamente anche senza account.",
  },
  {
    q: "Che differenza c'è tra Abbonamento mensile e Pass 30 giorni?",
    a: "L'abbonamento mensile prevede un rinnovo automatico disattivabile in qualsiasi momento con un clic. Il Pass 30 giorni è invece un pagamento unico senza rinnovo automatico: si attiva subito e scade automaticamente dopo 30 giorni esatti.",
  },
  {
    q: "I miei PDF vengono salvati sui server di PDF Editor Veloce?",
    a: "No. L'intera elaborazione (inclusi OCR, compressione, filigrane e automazioni) avviene 100% in locale nel tuo browser. Nessun file PDF viene caricato o archiviato sui nostri server.",
  },
  {
    q: "Posso usare Google Drive, OneDrive e Dropbox senza pagare?",
    a: "Sì, tutte le integrazioni con i cloud esterni saranno gratuite per tutti gli utenti, inclusi coloro che usano il piano Free, senza alcun abbonamento richiesto.",
  },
];

export const StorePage: React.FC<StorePageProps> = ({
  isDark,
  hasOpenPdf,
  onToggleDark,
  onNavigateEditor,
  sampleProviderRef,
  focusAccountSignal = 0,
}) => {
  const { user, profile, refreshProfile, getFreshSession } = useAuth();
  const [billingMode, setBillingMode] = useState<BillingMode>('monthly');
  const [selectedPlanId, setSelectedPlanId] = useState<PlanId>('bright');
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const [checkoutLoadingKey, setCheckoutLoadingKey] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<{ planId: PlanId; message: string } | null>(
    null
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    planId: PlanId;
    planName: string;
    priceId: string;
    optionLabel: string;
    formattedPrice: string;
  } | null>(null);

  const [checkoutReturnStatus, setCheckoutReturnStatus] = useState<'success' | 'cancel' | null>(
    () => {
      if (typeof window === 'undefined') return null;
      const status = new URLSearchParams(window.location.search).get('checkout');
      return status === 'success' || status === 'cancel' ? status : null;
    }
  );
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (checkoutReturnStatus !== 'success') return;
    void refreshProfile();
    const retryTimer = window.setTimeout(() => {
      void refreshProfile();
    }, 2500);
    return () => window.clearTimeout(retryTimer);
  }, [checkoutReturnStatus, refreshProfile]);

  useEffect(() => {
    if (focusAccountSignal > 0) {
      const id = window.setTimeout(() => {
        document.getElementById('account')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [focusAccountSignal]);

  const dismissCheckoutReturnBanner = () => {
    setCheckoutReturnStatus(null);
    if (typeof window !== 'undefined' && window.location.search.includes('checkout=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('checkout');
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', next);
    }
  };

  const isTester = user?.email?.trim().toLowerCase() === 'roccozemari08@gmail.com';

  const handlePlanButtonClick = (
    e: React.MouseEvent,
    planId: PlanId,
    planName: string,
    priceId: string,
    checkoutEnabled: boolean,
    optionLabel: string,
    formattedPrice: string
  ) => {
    e.stopPropagation();
    setSelectedPlanId(planId);
    setCheckoutError(null);

    if (!checkoutEnabled) {
      return;
    }

    if (!user) {
      setAuthPromptMessage(
        `Per procedere con il piano ${planName}, accedi o registrati nell'Area Personale sottostante.`
      );
      scrollToSection('account');
      return;
    }

    if (!isTester) {
      setAuthPromptMessage(
        `I test di pagamento sono consentiti esclusivamente all'account tester autorizzato (roccozemari08@gmail.com).`
      );
      scrollToSection('account');
      return;
    }

    setAuthPromptMessage(null);
    setPendingCheckout({
      planId,
      planName,
      priceId,
      optionLabel,
      formattedPrice,
    });
  };

  const executeCheckout = async () => {
    if (!pendingCheckout) return;
    const { planId, planName, priceId } = pendingCheckout;
    setPendingCheckout(null);
    const loadingKey = `${planId}:${billingMode}`;
    setCheckoutLoadingKey(loadingKey);

    try {
      const requestCheckoutSession = async (accessToken: string, activeUser: typeof user) => {
        const response = await fetch('/api/create-checkout-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            priceId,
            userId: activeUser?.id ?? user?.id,
            userEmail: activeUser?.email ?? user?.email,
          }),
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
        setCheckoutError({
          planId,
          message: 'Sessione non valida o scaduta. Effettua nuovamente l’accesso.',
        });
        setAuthPromptMessage(
          `La sessione è scaduta. Accedi nuovamente per completare l’acquisto di ${planName}.`
        );
        scrollToSection('account');
        return;
      }

      let { response, payload } = await requestCheckoutSession(
        freshSession.access_token,
        freshSession.user
      );

      if (
        response.status === 401 &&
        (payload.code === 'AUTH_SESSION_INVALID' || payload.code === 'AUTH_SESSION_MISSING')
      ) {
        const refreshedSession = await getFreshSession({ forceRefresh: true });
        if (refreshedSession?.access_token) {
          ({ response, payload } = await requestCheckoutSession(
            refreshedSession.access_token,
            refreshedSession.user
          ));
        }
      }

      if (!response.ok || !payload.url) {
        setCheckoutError({
          planId,
          message: payload.error || 'Pagamento attualmente non disponibile.',
        });
        return;
      }

      window.location.href = payload.url;
    } catch {
      setCheckoutError({
        planId,
        message: 'Errore di connessione al server di pagamento.',
      });
    } finally {
      setCheckoutLoadingKey(null);
    }
  };

  const billingMeta = BILLING_MODE_META[billingMode];

  const handleBillingKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setBillingMode((prev) =>
        prev === 'monthly' ? 'pass_30d' : prev === 'pass_30d' ? 'annual' : 'monthly'
      );
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="relative z-10 w-full h-full flex flex-col overflow-hidden text-slate-900 dark:text-slate-50 bg-slate-100/90 dark:bg-[#0f141c]">
      {/* Top Navigation Bar */}
      <header className="fixed top-2.5 left-2.5 right-2.5 sm:left-3 sm:right-3 md:top-3.5 md:left-4 md:right-4 z-30 pointer-events-none">
        <LiquidGlass
          sampleProviderRef={sampleProviderRef}
          className="pointer-events-auto mx-auto max-w-[1200px] rounded-[18px] px-3 sm:px-4 py-2 flex items-center justify-between gap-2 md:gap-6 shadow-lg shadow-black/5"
        >
          {/* Left: Brand + Back to Editor */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/"
              aria-label="PDF Editor Veloce — Torna all'editor"
              onClick={(e) => {
                e.preventDefault();
                onNavigateEditor();
              }}
              className="flex items-center gap-2 text-sm sm:text-[15px] font-display font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
            >
              <span
                className="w-7 h-7 rounded-[9px] bg-[#0066e0] text-white flex items-center justify-center shrink-0 shadow-xs"
                aria-hidden="true"
              >
                <FileText className="w-4 h-4" />
              </span>
              <span className="hidden sm:inline">PDF Editor Veloce</span>
              <span className="sm:hidden">Veloce</span>
            </a>

            <span className="h-4 w-px bg-slate-900/15 dark:bg-white/15 hidden md:inline-block" aria-hidden="true" />

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateEditor();
              }}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Torna all&apos;editor</span>
            </a>
          </div>

          {/* Center: Anchor Nav */}
          <nav
            aria-label="Sezioni Store Premium"
            className="hidden lg:flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            {NAV_SECTIONS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(sec.id);
                }}
                className="px-3 py-1.5 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap"
              >
                {sec.label}
              </a>
            ))}
          </nav>

          {/* Right: User Status Pill + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div
                onClick={() => scrollToSection('account')}
                className="cursor-pointer flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.08] border border-slate-900/10 dark:border-white/12 hover:border-[#0066e0] transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 hidden sm:inline max-w-[140px] truncate">
                  {user.email}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#0066e0]/12 text-[#0066e0] dark:bg-blue-400/20 dark:text-blue-300 text-[11px] font-bold uppercase">
                  {profile.plan === 'free' ? 'Gratuito' : profile.plan === 'ultra_light' ? 'Ultra Light' : profile.plan === 'bright' ? 'Bright' : 'Luminous'}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => scrollToSection('account')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] text-slate-800 dark:text-slate-100 transition-colors"
              >
                Accedi / Registrati
              </button>
            )}

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={isDark ? 'Passa a tema chiaro' : 'Passa a tema scuro'}
              className="p-2 rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] transition-colors text-slate-700 dark:text-slate-200"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </LiquidGlass>
      </header>

      {/* Main scrollable Store content */}
      <main
        ref={mainRef}
        id="store-top"
        className="w-full h-full overflow-y-auto overflow-x-hidden glass-scroll pt-24 sm:pt-28 pb-20 px-3 sm:px-6"
      >
        <div className="mx-auto w-full max-w-[1140px] space-y-16 sm:space-y-20">
          {/* Mobile section jump strip */}
          <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 glass-scroll">
            {NAV_SECTIONS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(sec.id);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap bg-white/80 dark:bg-slate-900/85 border border-slate-900/10 dark:border-white/12 text-slate-700 dark:text-slate-200 shadow-xs shrink-0"
              >
                {sec.label}
              </a>
            ))}
          </div>

          {/* Checkout Return Banners */}
          {checkoutReturnStatus === 'success' && (
            <div
              role="status"
              data-testid="checkout-return-success"
              className="flex items-start justify-between gap-3 px-4 py-3.5 rounded-2xl bg-emerald-500/12 dark:bg-emerald-400/15 border border-emerald-500/30 text-sm text-emerald-900 dark:text-emerald-100 shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Pagamento completato! Il tuo piano è ora attivo.</span>
              </div>
              <button
                type="button"
                onClick={dismissCheckoutReturnBanner}
                className="p-0.5 rounded-md hover:bg-emerald-900/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {checkoutReturnStatus === 'cancel' && (
            <div
              role="status"
              data-testid="checkout-return-cancel"
              className="flex items-start justify-between gap-3 px-4 py-3.5 rounded-2xl bg-white/85 dark:bg-slate-900/85 border border-slate-900/12 dark:border-white/15 text-sm text-slate-800 dark:text-slate-100 shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
                <span>Pagamento annullato. Nessun addebito è stato effettuato.</span>
              </div>
              <button
                type="button"
                onClick={dismissCheckoutReturnBanner}
                className="p-0.5 rounded-md hover:bg-slate-900/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Hero Section */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="text-center max-w-[800px] mx-auto space-y-4 pt-2"
          >
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#0066e0]/10 text-[#0066e0] dark:bg-blue-400/15 dark:text-blue-300 border border-[#0066e0]/20">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Piani e funzionalità extra · Editor base sempre gratuito</span>
            </span>

            <h1 className="text-[32px] sm:text-[46px] font-display font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              Potenzia il tuo lavoro con i PDF, senza abbonamenti forzati.
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-[70ch] mx-auto">
              Tutto ciò che usi oggi nell&apos;editor resta gratuito per sempre. Scegli un piano solo se ti servono automazioni, OCR, batch o personalizzazioni avanzate.
            </p>

            {/* 3 Trust Badges Inline */}
            <div className="pt-3 flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/12 shadow-2xs">
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Nessun vincolo (disdici o usa il Pass 30g)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/12 shadow-2xs">
                <Shield className="w-3.5 h-3.5 text-[#0066e0] dark:text-blue-400" />
                <span>Privacy totale (elaborazione in browser)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/12 shadow-2xs">
                <Cloud className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                <span>Cloud gratuiti (Drive, OneDrive, Dropbox)</span>
              </span>
            </div>
          </motion.section>

          {/* Section: Subscriptions (3 Cards + Billing Switch) */}
          <section id="piani" aria-labelledby="piani-heading" className="scroll-mt-28 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2
                  id="piani-heading"
                  className="text-[24px] sm:text-[30px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
                >
                  Scegli il piano ideale
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-[62ch]">
                  Soluzioni trasparenti progettate per professionisti e team. Nessun costo nascosto, zero upload sui server.
                </p>
              </div>

              {/* Billing Mode Switcher */}
              <div
                role="tablist"
                aria-label="Modalità di acquisto"
                onKeyDown={handleBillingKeyDown}
                className="inline-flex p-1 rounded-2xl bg-slate-900/[0.06] dark:bg-white/[0.08] border border-slate-900/10 dark:border-white/12 self-start md:self-auto shadow-xs"
              >
                {(['monthly', 'pass_30d', 'annual'] as const).map((mode) => {
                  const active = billingMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="tab"
                      id={`billing-tab-${mode}`}
                      aria-selected={active}
                      aria-controls="plans-grid"
                      data-testid={`billing-toggle-${mode}`}
                      onClick={() => setBillingMode(mode)}
                      className={`px-4 py-2 rounded-xl text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap min-h-[40px] ${
                        active
                          ? 'bg-white dark:bg-[#1e2631] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {BILLING_MODE_META[mode].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active billing summary note */}
            <div
              data-testid="billing-mode-summary"
              className="px-4 py-3 rounded-2xl bg-white/80 dark:bg-[#161c24]/85 border border-slate-900/[0.08] dark:border-white/10 flex items-center gap-3 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 shadow-2xs"
            >
              <CalendarClock className="w-4 h-4 text-[#0066e0] dark:text-blue-400 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-semibold">{billingMeta.badge}:</span>{' '}
                <span className="text-slate-600 dark:text-slate-300">{billingMeta.summary}</span>
              </div>
            </div>

            {/* Griglia 3 Piani */}
            <div
              id="plans-grid"
              role="tabpanel"
              aria-labelledby={`billing-tab-${billingMode}`}
              className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch"
            >
              {PREMIUM_PLANS.map((plan) => {
                const option = plan.billing[billingMode];
                const isCheckoutAvailable: boolean = option.checkoutEnabled && isTester;
                const isSelected = selectedPlanId === plan.id;
                const isBright = plan.id === 'bright';
                const isLuminous = plan.id === 'luminous';

                return (
                  <div
                    key={plan.id}
                    data-testid={`plan-card-${plan.id}`}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`rounded-[24px] p-6 sm:p-7 flex flex-col justify-between cursor-pointer transition-all bg-white/90 dark:bg-[#161c24]/95 border backdrop-blur-md relative ${
                      isBright
                        ? 'ring-2 ring-[#0066e0]/40 dark:ring-blue-400/40 shadow-xl shadow-blue-500/[0.06]'
                        : isSelected
                          ? 'ring-2 ring-slate-900/20 dark:ring-white/30 shadow-lg'
                          : ''
                    } ${
                      isSelected
                        ? `${plan.accentBorderLight} ${plan.accentBorderDark}`
                        : 'border-slate-900/[0.09] dark:border-white/10 shadow-sm hover:border-slate-900/20 dark:hover:border-white/20'
                    }`}
                  >
                    {/* Top badge for Bright / Luminous */}
                    {isBright && (
                      <span className="absolute -top-3.5 left-7 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#0066e0] text-white shadow-sm">
                        Più scelto · Intermedio
                      </span>
                    )}
                    {isLuminous && (
                      <span className="absolute -top-3.5 left-7 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-violet-700 text-white shadow-sm">
                        Completo · OCR & Automazioni
                      </span>
                    )}

                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2 pt-1">
                        <div>
                          <h3 className="text-[22px] font-display font-semibold tracking-tight text-slate-900 dark:text-white">
                            {plan.name}
                          </h3>
                          <p className="mt-1 text-[13.5px] leading-snug text-slate-600 dark:text-slate-300">
                            {plan.tagline}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 ${plan.accentSoftLight} ${plan.accentSoftDark}`}
                        >
                          {plan.tierLabel}
                        </span>
                      </div>

                      {/* Price */}
                      <div className="pb-4 border-b border-slate-900/[0.08] dark:border-white/10">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[36px] font-display font-semibold tracking-tight font-mono text-slate-900 dark:text-white leading-none">
                            {option.formattedPrice}
                          </span>
                          <span className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                            {option.periodSuffix}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                          {option.isRecurring && billingMode === 'annual'
                            ? 'Rinnovo annuale ogni 365 giorni, disdici quando vuoi.'
                            : option.isRecurring
                              ? 'Rinnovo automatico mensile, disdici quando vuoi.'
                              : 'Pagamento singolo, nessuna carta salvata, durata 30 giorni.'}
                        </p>
                        {billingMode === 'annual' && (
                          <div className="mt-2.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                              {plan.id === 'ultra_light'
                                ? '-8% · Risparmia 1,88 € (da 23,88 € a 22,00 €)'
                                : plan.id === 'bright'
                                  ? '-8% · Risparmia 3,88 € (da 47,88 € a 44,00 €)'
                                  : '-8% · Risparmia 5,88 € (da 71,88 € a 66,00 €)'}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Features */}
                      <div className="space-y-3">
                        {plan.includesFrom && (
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {plan.includesFrom}
                          </p>
                        )}
                        <ul className="space-y-2.5 text-[13px] text-slate-700 dark:text-slate-200">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2.5">
                              <Check
                                className="w-4 h-4 shrink-0 mt-0.5"
                                style={{ color: plan.accentHex }}
                                aria-hidden="true"
                              />
                              <span className="leading-snug">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="mt-8 pt-4 border-t border-slate-900/[0.06] dark:border-white/[0.08]">
                      <button
                        type="button"
                        data-testid={`buy-btn-${plan.id}`}
                        disabled={!isCheckoutAvailable || checkoutLoadingKey !== null}
                        aria-disabled={!isCheckoutAvailable ? 'true' : undefined}
                        onClick={(e) =>
                          void handlePlanButtonClick(
                            e,
                            plan.id,
                            plan.name,
                            option.stripePriceId,
                            isCheckoutAvailable,
                            option.label,
                            option.formattedPrice
                          )
                        }
                        className={`inline-flex items-center justify-center gap-2 w-full py-3 px-4 min-h-[44px] rounded-xl text-[13.5px] font-semibold transition-all ${
                          !isCheckoutAvailable
                            ? 'bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-slate-400 border border-slate-900/10 dark:border-white/10 cursor-not-allowed'
                            : isSelected
                              ? 'bg-[#0066e0] hover:bg-[#0055bd] text-white shadow-md shadow-blue-500/20 active:scale-[0.98]'
                              : 'bg-slate-900/[0.07] hover:bg-slate-900/[0.12] dark:bg-white/[0.09] dark:hover:bg-white/[0.15] text-slate-900 dark:text-white border border-slate-900/10 dark:border-white/12 active:scale-[0.98]'
                        }`}
                      >
                        {!option.checkoutEnabled ? (
                          <span>In attesa Product ID</span>
                        ) : !user ? (
                          `Accedi per ${plan.name}`
                        ) : !isTester ? (
                          <span>Riservato al tester</span>
                        ) : checkoutLoadingKey === `${plan.id}:${billingMode}` ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Elaborazione...</span>
                          </>
                        ) : (
                          `Scegli ${plan.name}`
                        )}
                      </button>
                      {checkoutError?.planId === plan.id ? (
                        <p
                          role="alert"
                          data-testid={`checkout-error-${plan.id}`}
                          className="mt-2 text-xs font-medium text-center text-rose-700 dark:text-rose-300"
                        >
                          {checkoutError.message}
                        </p>
                      ) : (
                        <p className="mt-2 text-[11.5px] text-center text-slate-500 dark:text-slate-400">
                          {isCheckoutAvailable
                            ? `Sandbox Stripe · ${option.label}`
                            : `Pagamento non disponibile · ${option.label}`}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Free Tier Summary Banner */}
            <div className="rounded-[20px] p-5 sm:p-6 bg-white/80 dark:bg-[#161c24]/85 border border-slate-900/[0.09] dark:border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3.5">
                <span className="w-10 h-10 rounded-2xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 font-bold">
                  ✓
                </span>
                <div>
                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    Piano Gratuito (Sempre incluso)
                  </h4>
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Editor PDF completo, firme, annotazioni, gestione pagine, unione PDF e cloud esterni sono gratuiti e senza account.
                  </p>
                </div>
              </div>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateEditor();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-900/[0.07] dark:bg-white/[0.1] hover:bg-slate-900/[0.12] dark:hover:bg-white/[0.16] text-slate-900 dark:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span>Apri l&apos;editor gratis</span>
                <ArrowLeft className="w-3.5 h-3.5 rotate-180" aria-hidden="true" />
              </a>
            </div>
          </section>

          {/* Section: Comparison Table */}
          <section id="confronto" aria-labelledby="confronto-heading" className="scroll-mt-28 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2
                  id="confronto-heading"
                  className="text-[24px] sm:text-[28px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
                >
                  Confronto dettagliato dei piani
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Tutte le funzionalità elencate nella tabella sono già sviluppate e operative nell&apos;editor.
                </p>
              </div>
            </div>

            <div className="rounded-[22px] bg-white/90 dark:bg-[#161c24]/95 border border-slate-900/[0.09] dark:border-white/10 overflow-x-auto glass-scroll shadow-sm">
              <table className="w-full text-left border-collapse min-w-[700px] text-[13px]">
                <thead>
                  <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.02]">
                    <th className="py-4 px-5 font-semibold text-slate-900 dark:text-white w-[42%]">
                      Funzionalità
                    </th>
                    <th className="py-4 px-3 font-semibold text-center text-slate-600 dark:text-slate-300">
                      Gratuito
                    </th>
                    <th className="py-4 px-3 font-semibold text-center text-sky-700 dark:text-sky-300">
                      Ultra Light
                    </th>
                    <th className="py-4 px-3 font-semibold text-center text-[#0066e0] dark:text-blue-400">
                      Bright
                    </th>
                    <th className="py-4 px-3 font-semibold text-center text-violet-700 dark:text-violet-300">
                      Luminous
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.07]">
                  {FEATURE_COMPARISON_ROWS.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-medium text-slate-800 dark:text-slate-200">
                        {row.label}
                      </td>
                      {(['free', 'ultra_light', 'bright', 'luminous'] as const).map((col) => {
                        const val = row[col];
                        return (
                          <td key={col} className="py-3.5 px-3 text-center whitespace-nowrap">
                            {typeof val === 'boolean' ? (
                              val ? (
                                <Check
                                  className="w-4 h-4 mx-auto text-[#0066e0] dark:text-blue-400"
                                  aria-label="Incluso"
                                />
                              ) : (
                                <Minus
                                  className="w-4 h-4 mx-auto text-slate-300 dark:text-slate-600"
                                  aria-label="Non incluso"
                                />
                              )
                            ) : (
                              <span className="text-xs font-semibold font-mono text-slate-700 dark:text-slate-200">
                                {val}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section: External Cloud Integrations */}
          <section id="cloud" aria-labelledby="cloud-heading" className="scroll-mt-28 space-y-6">
            <div className="max-w-[70ch]">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 mb-2.5">
                Gratuito per tutti · Anche senza account
              </span>
              <h2
                id="cloud-heading"
                className="text-[24px] sm:text-[28px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                I tuoi PDF, dove vuoi tu.
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Apri e salva i tuoi documenti con Google Drive, Microsoft OneDrive e Dropbox utilizzando lo spazio che hai già. Nessun server intermedio.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {EXTERNAL_CLOUD_PROVIDERS.map((provider) => (
                <div
                  key={provider.id}
                  data-testid={`cloud-card-${provider.id}`}
                  className="rounded-[22px] p-6 bg-white/90 dark:bg-[#161c24]/95 border border-slate-900/[0.09] dark:border-white/10 flex flex-col justify-between gap-5 shadow-sm"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold text-base">
                        <Cloud className="w-5 h-5 text-[#0066e0] dark:text-blue-400" aria-hidden="true" />
                        <span>{provider.name}</span>
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 dark:bg-emerald-400/15 px-2.5 py-0.5 rounded-full">
                        Gratuito
                      </span>
                    </div>

                    <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {provider.description}
                    </p>

                    <ul className="space-y-2 pt-1 text-[13px] text-slate-700 dark:text-slate-200">
                      {provider.capabilities.map((cap) => (
                        <li key={cap} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-[#0066e0] dark:text-blue-400 shrink-0 mt-0.5" />
                          <span className="leading-snug">{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-slate-900/[0.06] dark:border-white/[0.08] space-y-2">
                    <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <KeyRound className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{provider.permissionsSummary}</span>
                    </div>
                    <span className="inline-block text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                      Stato: in sviluppo (OAuth non attivo)
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[78ch]">
              PDF Editor Veloce non offre un proprio archivio cloud e non applica quote di archiviazione aggiuntive: si applicano i limiti e le condizioni dei rispettivi fornitori. Nessun file viene caricato automaticamente; il salvataggio avviene soltanto su richiesta esplicita dell&apos;utente.
            </p>
          </section>

          {/* Section: Permanent Purchases */}
          <section id="moduli" aria-labelledby="moduli-heading" className="scroll-mt-28 space-y-6">
            <div className="max-w-[70ch]">
              <h2
                id="moduli-heading"
                className="text-[24px] sm:text-[28px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Acquisti permanenti (Moduli singoli)
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Preferisci non abbonarti? Al lancio potrai sbloccare permanentemente singoli strumenti sul tuo account con un unico pagamento.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {PERMANENT_ADDONS.map((addon) => (
                <div
                  key={addon.id}
                  className="rounded-[18px] p-5 bg-white/90 dark:bg-[#161c24]/95 border border-slate-900/[0.09] dark:border-white/10 flex flex-col justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1.5">
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                      {addon.name}
                    </h3>
                    <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {addon.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {addon.priceLabel}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Al lancio
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section: Account & Auth (AccountSection component) */}
          <AccountSection
            authPromptMessage={authPromptMessage}
            onDismissPrompt={() => setAuthPromptMessage(null)}
          />

          {/* Section: FAQ */}
          <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-28 space-y-6 pt-6 border-t border-slate-900/10 dark:border-white/10">
            <div>
              <h2
                id="faq-heading"
                className="text-[24px] sm:text-[28px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Domande frequenti (FAQ)
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Tutto ciò che c&apos;è da sapere sui piani, la sicurezza e le funzioni di PDF Editor Veloce.
              </p>
            </div>

            <div className="space-y-3">
              {STORE_FAQS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-[18px] bg-white/90 dark:bg-[#161c24]/95 border border-slate-900/[0.09] dark:border-white/10 overflow-hidden shadow-sm transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-slate-900 dark:text-white text-sm sm:text-[15px] hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-900/[0.05] dark:border-white/[0.05]">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Footer */}
          <footer className="pt-8 border-t border-slate-900/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                PDF Editor Veloce
              </span>{' '}
              — Store Premium e Area Personale.
            </div>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateEditor();
              }}
              className="font-semibold text-[#0066e0] dark:text-blue-400 hover:underline"
            >
              Torna all&apos;editor PDF principale →
            </a>
          </footer>
        </div>
      </main>

      {/* Checkout Confirmation Modal */}
      {pendingCheckout && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            className="w-full max-w-[440px] rounded-[24px] bg-white dark:bg-[#161c24] border border-slate-900/10 dark:border-white/12 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#0066e0]/10 text-[#0066e0] dark:bg-blue-400/15 dark:text-blue-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Conferma acquisto (Test Stripe)</span>
                </span>
                <h3
                  id="checkout-confirm-title"
                  className="text-xl font-display font-semibold tracking-tight text-slate-900 dark:text-white pt-1"
                >
                  Procedere con {pendingCheckout.planName}?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingCheckout(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
                aria-label="Chiudi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl p-4 bg-slate-900/[0.03] dark:bg-white/[0.03] border border-slate-900/[0.06] dark:border-white/[0.08] space-y-2 text-sm text-slate-700 dark:text-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Piano:</span>
                <span className="font-semibold">{pendingCheckout.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Modalità:</span>
                <span className="font-semibold">{pendingCheckout.optionLabel}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.08]">
                <span className="font-medium text-slate-900 dark:text-white">Totale:</span>
                <span className="font-mono font-bold text-base text-[#0066e0] dark:text-blue-400">
                  {pendingCheckout.formattedPrice}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Stai per essere reindirizzato al sistema di pagamento di test Stripe sandbox. Nessun addebito reale verrà effettuato.
            </p>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingCheckout(null)}
                className="flex-1 px-4 py-3 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-900/[0.06] dark:bg-white/[0.08] hover:bg-slate-900/[0.1] dark:hover:bg-white/[0.12] transition-colors"
              >
                Annulla
              </button>
              <button
                type="button"
                data-testid="confirm-checkout-btn"
                onClick={() => void executeCheckout()}
                className="flex-1 px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#0066e0] hover:bg-[#0055bd] shadow-md shadow-blue-500/20 transition-all active:scale-[0.98]"
              >
                Procedi al pagamento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
