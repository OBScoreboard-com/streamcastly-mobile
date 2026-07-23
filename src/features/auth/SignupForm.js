import React, {useState} from 'react';
import {View, Text, TouchableOpacity} from 'react-native';
import {useAuth} from './AuthContext';
import {useTheme} from '../../theme/ThemeContext';
import {Button, TextField, dialog} from '../../components/ui';
import {GoogleGIcon} from './icons';
import styles from './SignupForm.styles';

export function friendlyAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
    case 'user_already_exists':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
    case 'email_address_invalid':
      return 'That email address looks invalid.';
    case 'auth/weak-password':
    case 'weak_password':
      return 'Password must be at least 6 characters.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.';
    // Supabase's built-in email service is rate-limited (a few sends/hour).
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many sign-ups in a short time. Please wait a bit and try again, or use a different email.';
    default:
      return err?.message || 'Registration failed.';
  }
}

/**
 * The one account-creation form — Google button, "or" divider, email +
 * password. Used by the onboarding signup step AND the standalone Register
 * screen so creating an account looks and behaves identically everywhere.
 *
 *   onAuthed()                 signed in (Google, or signup with a session)
 *   onNeedsConfirmation(email) account created, email confirmation pending.
 *                              Default: friendly dialog, then onAuthed().
 *   onSkip / skipLabel         optional ghost "later" action under the CTA
 */
export default function SignupForm({onAuthed, onNeedsConfirmation, onSkip, skipLabel}) {
  const {palette: t} = useTheme();
  const {signInGoogle, signUpEmail} = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await signInGoogle();
      onAuthed?.();
    } catch (e) {
      if (e?.message !== 'Sign-in cancelled') {
        dialog.alert('Google sign-in failed', friendlyAuthError(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!email.trim() || !password) {
      dialog.alert('Missing details', 'Enter an email and password to create your account.');
      return;
    }
    if (password.length < 6) {
      dialog.alert('Weak password', 'Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await signUpEmail(email, password);
      if (res?.needsConfirmation) {
        if (onNeedsConfirmation) {
          onNeedsConfirmation(res.email || email.trim());
        } else {
          dialog.alert(
            'Confirm your email',
            `We sent a confirmation link to ${res.email || email.trim()}. Confirm any time — let's keep going.`,
          );
          onAuthed?.();
        }
      } else {
        onAuthed?.();
      }
    } catch (e) {
      dialog.alert('Sign up failed', friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        onPress={handleGoogle}
        disabled={busy}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        style={[styles.googleBtn, {backgroundColor: t.elevated, borderColor: t.border}, busy && styles.dim]}>
        <GoogleGIcon size={20} />
        <Text style={[styles.googleLabel, {color: t.text}]}>Continue with Google</Text>
      </TouchableOpacity>
      <View style={styles.orRow}>
        <View style={[styles.orLine, {backgroundColor: t.border}]} />
        <Text style={[styles.orText, {color: t.textFaint}]}>or</Text>
        <View style={[styles.orLine, {backgroundColor: t.border}]} />
      </View>
      <View style={styles.formCol}>
        <TextField
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
        />
        <TextField
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          secureTextEntry
          editable={!busy}
        />
      </View>
      <Button
        variant="primary"
        size="lg"
        label="Create my account"
        onPress={handleCreate}
        loading={busy}
        style={styles.cta}
      />
      {onSkip ? (
        <Button
          variant="ghost"
          size="md"
          label={skipLabel || "I'll do this later"}
          onPress={onSkip}
          style={styles.laterBtn}
        />
      ) : null}
    </>
  );
}
