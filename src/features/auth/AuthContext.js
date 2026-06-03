import React, {createContext, useContext, useEffect, useMemo, useState, useCallback} from 'react';
import {GoogleSignin, statusCodes} from '@react-native-google-signin/google-signin';
import {supabase, configureGoogleSignIn} from './supabase';

const AuthContext = createContext(null);

export function AuthProvider({children}) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    configureGoogleSignIn();

    supabase.auth.getSession().then(({data: {session}}) => {
      setUser(session?.user ?? null);
      setInitializing(false);
    });

    const {data: subscription} = supabase.auth.onAuthStateChange((event, session) => {
      console.log('[auth] onAuthStateChange', {
        event,
        userId: session?.user?.id ?? null,
        email: session?.user?.email ?? null,
      });
      setUser(session?.user ?? null);
    });

    return () => subscription?.subscription?.unsubscribe?.();
  }, []);

  const signInEmail = useCallback(async (email, password) => {
    console.log('[auth] signInWithPassword →', {email: email.trim()});
    const {data, error} = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    console.log('[auth] signInWithPassword ←', {
      userId: data?.user?.id ?? null,
      email: data?.user?.email ?? null,
      hasSession: !!data?.session,
      error: error ? {message: error.message, status: error.status, code: error.code} : null,
    });
    if (error) throw error;
  }, []);

  const signUpEmail = useCallback(async (email, password) => {
    const trimmed = email.trim();
    console.log('[auth] signUp →', {email: trimmed});
    const {data, error} = await supabase.auth.signUp({
      email: trimmed,
      password,
    });
    console.log('[auth] signUp ←', {
      userId: data?.user?.id ?? null,
      email: data?.user?.email ?? null,
      emailConfirmedAt: data?.user?.email_confirmed_at ?? null,
      identities: data?.user?.identities?.length ?? 0,
      hasSession: !!data?.session,
      error: error ? {message: error.message, status: error.status, code: error.code} : null,
    });
    if (error) throw error;

    // Supabase returns a user with an EMPTY identities array (and no error) when
    // the email is already registered — a deliberate anti-enumeration behaviour.
    // Surface it as a normal "already in use" error so the UI can react.
    const identityCount = data?.user?.identities?.length ?? 0;
    if (!data?.session && identityCount === 0) {
      const err = new Error('An account with this email already exists.');
      err.code = 'auth/email-already-in-use';
      throw err;
    }

    // No session means email confirmation is ON in Supabase: the account is
    // created but the user must click the link in their email before they can
    // sign in. Return that so the caller can show a "check your email" state
    // instead of silently doing nothing. If a session IS returned, the
    // onAuthStateChange listener will navigate the user in automatically.
    return {needsConfirmation: !data?.session, email: trimmed};
  }, []);

  const signInGoogle = useCallback(async () => {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    const res = await GoogleSignin.signIn();
    const idToken = res?.data?.idToken ?? res?.idToken;
    if (!idToken) {
      const cancelled =
        res?.type === 'cancelled' || res?.type === statusCodes?.SIGN_IN_CANCELLED;
      throw new Error(cancelled ? 'Sign-in cancelled' : 'Google did not return an ID token');
    }
    const {error} = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    try {
      const isSignedInGoogle = await GoogleSignin.isSignedIn?.();
      if (isSignedInGoogle) {
        await GoogleSignin.signOut();
      }
    } catch {
      // Supabase sign-out is the source of truth
    }
    await supabase.auth.signOut();
  }, []);

  const value = useMemo(
    () => ({user, initializing, signInEmail, signUpEmail, signInGoogle, signOut}),
    [user, initializing, signInEmail, signUpEmail, signInGoogle, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
