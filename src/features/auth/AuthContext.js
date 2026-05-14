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
    console.log('[auth] signUp →', {email: email.trim()});
    const {data, error} = await supabase.auth.signUp({
      email: email.trim(),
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
    if (!data?.session) {
      console.warn(
        '[auth] signUp returned no session — email confirmation is still ON in Supabase. ' +
          'User must click the link in their email before they can log in.',
      );
    }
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
