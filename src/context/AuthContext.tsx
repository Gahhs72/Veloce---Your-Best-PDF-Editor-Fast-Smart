import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  DEFAULT_FREE_PROFILE,
  mapSupabaseAuthError,
  normalizeUserProfile,
  type UserProfile,
} from '../lib/authHelpers';
import {
  normalizeEditorPreferences,
  type EditorPreferences,
} from '../lib/ultraLightFeatures';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile;
  loading: boolean;
  profileLoading: boolean;
  isConfigured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signInWithMagicLink: (email: string) => Promise<AuthActionResult>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithApple: () => Promise<AuthActionResult>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  getFreshSession: (options?: { forceRefresh?: boolean }) => Promise<Session | null>;
  remoteEditorPreferences: EditorPreferences | null;
  saveEditorPreferences: (prefs: EditorPreferences) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const NOT_CONFIGURED_MESSAGE =
  'Il servizio di autenticazione non è ancora configurato in questo ambiente.';

function getStoreRedirectUrl(): string {
  if (typeof window === 'undefined') return 'https://velocepdf.ai.studio/store';
  return `${window.location.origin}/store`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>({ ...DEFAULT_FREE_PROFILE });
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);

  const loadProfileForUser = useCallback(async (userId: string) => {
    if (!supabase) {
      setProfile({ ...DEFAULT_FREE_PROFILE });
      return;
    }

    setProfileLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('plan, billing_mode, current_period_end')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        setProfile({ ...DEFAULT_FREE_PROFILE });
        return;
      }

      setProfile(normalizeUserProfile(data));
    } catch {
      setProfile({ ...DEFAULT_FREE_PROFILE });
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setSession(null);
          setUser(null);
          setProfile({ ...DEFAULT_FREE_PROFILE });
          setLoading(false);
          return;
        }
        const currentSession = data.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        setLoading(false);
        if (currentSession?.user) {
          void loadProfileForUser(currentSession.user.id);
        } else {
          setProfile({ ...DEFAULT_FREE_PROFILE });
        }
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setUser(null);
        setProfile({ ...DEFAULT_FREE_PROFILE });
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);

      if (nextSession?.user) {
        // Defer DB fetch outside the auth callback to avoid deadlocks in supabase-js v2
        const uid = nextSession.user.id;
        window.setTimeout(() => {
          if (active) void loadProfileForUser(uid);
        }, 0);
      } else {
        setProfile({ ...DEFAULT_FREE_PROFILE });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) return { ok: false, error: NOT_CONFIGURED_MESSAGE };
      const cleanEmail = email.trim();
      if (!cleanEmail || !password) {
        return { ok: false, error: 'Inserisci sia l’email che la password.' };
      }

      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error.message) };
        }
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Errore di connessione al servizio di autenticazione. Riprova tra poco.',
        };
      }
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) return { ok: false, error: NOT_CONFIGURED_MESSAGE };
      const cleanEmail = email.trim();
      if (!cleanEmail || !password) {
        return { ok: false, error: 'Inserisci un indirizzo email e una password.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'La password deve contenere almeno 6 caratteri.' };
      }

      try {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: getStoreRedirectUrl(),
          },
        });
        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error.message) };
        }
        const needsEmailConfirmation = !data.session;
        return { ok: true, needsEmailConfirmation };
      } catch {
        return {
          ok: false,
          error: 'Errore di connessione al servizio di autenticazione. Riprova tra poco.',
        };
      }
    },
    []
  );

  const signInWithMagicLink = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!supabase) return { ok: false, error: NOT_CONFIGURED_MESSAGE };
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { ok: false, error: 'Inserisci il tuo indirizzo email.' };
    }

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: getStoreRedirectUrl(),
        },
      });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error.message) };
      }
      return { ok: true, needsEmailConfirmation: true };
    } catch {
      return {
        ok: false,
        error: 'Errore di connessione al servizio di autenticazione. Riprova tra poco.',
      };
    }
  }, []);

  const signInWithOAuthProvider = useCallback(
    async (provider: 'google' | 'apple'): Promise<AuthActionResult> => {
      if (!supabase) return { ok: false, error: NOT_CONFIGURED_MESSAGE };
      const providerName = provider === 'google' ? 'Google' : 'Apple';

      try {
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: getStoreRedirectUrl(),
          },
        });
        if (error) {
          return {
            ok: false,
            error: mapSupabaseAuthError(error.message, providerName),
          };
        }
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: `Errore di connessione durante l’accesso con ${providerName}. Riprova tra poco.`,
        };
      }
    },
    []
  );

  const signInWithGoogle = useCallback(
    () => signInWithOAuthProvider('google'),
    [signInWithOAuthProvider]
  );

  const signInWithApple = useCallback(
    () => signInWithOAuthProvider('apple'),
    [signInWithOAuthProvider]
  );

  const resetPassword = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!supabase) return { ok: false, error: NOT_CONFIGURED_MESSAGE };
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { ok: false, error: 'Inserisci il tuo indirizzo email.' };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: getStoreRedirectUrl(),
      });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error.message) };
      }
      return { ok: true, needsEmailConfirmation: true };
    } catch {
      return {
        ok: false,
        error: 'Errore di connessione al servizio di autenticazione. Riprova tra poco.',
      };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    if (!supabase) return { ok: false, error: NOT_CONFIGURED_MESSAGE };
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error.message) };
      }
      setProfile({ ...DEFAULT_FREE_PROFILE });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Impossibile uscire in questo momento. Riprova tra poco.',
      };
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await loadProfileForUser(user.id);
      return;
    }
    if (!supabase) return;
    try {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id;
      if (uid) {
        await loadProfileForUser(uid);
      }
    } catch {
      // Ignore refresh errors safely
    }
  }, [user, loadProfileForUser]);

  const getFreshSession = useCallback(
    async (options?: { forceRefresh?: boolean }): Promise<Session | null> => {
      if (!supabase) return null;
      try {
        const forceRefresh = Boolean(options?.forceRefresh);
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        let activeSession = sessionError ? null : (sessionData.session ?? null);

        const nowSeconds = Math.floor(Date.now() / 1000);
        const isExpiringSoon =
          typeof activeSession?.expires_at === 'number' &&
          activeSession.expires_at - nowSeconds < 30;

        if (forceRefresh || !activeSession?.access_token || isExpiringSoon) {
          const { data: refreshedData, error: refreshError } =
            await supabase.auth.refreshSession();
          if (!refreshError && refreshedData.session?.access_token) {
            activeSession = refreshedData.session;
          } else if (forceRefresh || isExpiringSoon) {
            activeSession = null;
          }
        }

        setSession(activeSession);
        setUser(activeSession?.user ?? null);
        return activeSession;
      } catch {
        return null;
      }
    },
    []
  );

  const remoteEditorPreferences = useMemo<EditorPreferences | null>(() => {
    const meta = user?.user_metadata as Record<string, unknown> | undefined;
    if (!meta || !meta.editor_preferences) return null;
    return normalizeEditorPreferences(meta.editor_preferences);
  }, [user]);

  const saveEditorPreferences = useCallback(
    async (prefs: EditorPreferences): Promise<boolean> => {
      if (!supabase || !user) return false;
      try {
        const normalized = normalizeEditorPreferences(prefs);
        const { data, error } = await supabase.auth.updateUser({
          data: { editor_preferences: normalized },
        });
        if (error) return false;
        if (data?.user) {
          setUser(data.user);
        }
        return true;
      } catch {
        return false;
      }
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      loading,
      profileLoading,
      isConfigured: isSupabaseConfigured,
      signInWithEmail,
      signUpWithEmail,
      signInWithMagicLink,
      signInWithGoogle,
      signInWithApple,
      resetPassword,
      signOut,
      refreshProfile,
      getFreshSession,
      remoteEditorPreferences,
      saveEditorPreferences,
    }),
    [
      user,
      session,
      profile,
      loading,
      profileLoading,
      signInWithEmail,
      signUpWithEmail,
      signInWithMagicLink,
      signInWithGoogle,
      signInWithApple,
      resetPassword,
      signOut,
      refreshProfile,
      getFreshSession,
      remoteEditorPreferences,
      saveEditorPreferences,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve essere usato all’interno di AuthProvider.');
  }
  return ctx;
}
