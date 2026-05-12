import React, {createContext, useContext, useEffect, useMemo, useState, useCallback} from 'react';
import auth from '@react-native-firebase/auth';
import {GoogleSignin, statusCodes} from '@react-native-google-signin/google-signin';
import {configureGoogleSignIn} from './firebase';

const AuthContext = createContext(null);

export function AuthProvider({children}) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    configureGoogleSignIn();
    const unsub = auth().onAuthStateChanged(u => {
      setUser(u);
      if (initializing) setInitializing(false);
    });
    return unsub;
    // initializing intentionally read once at mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInEmail = useCallback(async (email, password) => {
    await auth().signInWithEmailAndPassword(email.trim(), password);
  }, []);

  const signUpEmail = useCallback(async (email, password) => {
    await auth().createUserWithEmailAndPassword(email.trim(), password);
  }, []);

  const signInGoogle = useCallback(async () => {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    const res = await GoogleSignin.signIn();
    // google-signin v14 returns { type, data: { idToken, user, ... } }
    const idToken = res?.data?.idToken ?? res?.idToken;
    if (!idToken) {
      const cancelled = res?.type === 'cancelled' || res?.type === statusCodes?.SIGN_IN_CANCELLED;
      throw new Error(cancelled ? 'Sign-in cancelled' : 'Google did not return an ID token');
    }
    const credential = auth.GoogleAuthProvider.credential(idToken);
    await auth().signInWithCredential(credential);
  }, []);

  const signOut = useCallback(async () => {
    try {
      const isSignedInGoogle = await GoogleSignin.isSignedIn?.();
      if (isSignedInGoogle) {
        await GoogleSignin.signOut();
      }
    } catch {
      // ignore — Firebase sign-out is the source of truth
    }
    await auth().signOut();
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
