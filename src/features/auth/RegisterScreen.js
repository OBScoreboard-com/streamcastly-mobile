import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from './AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import { Button, TextField } from '../../components/ui';
import {
  MailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
} from './icons';
import styles from './RegisterScreen.styles';

function friendlyError(err) {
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
    // Hit when several confirmation emails go out in quick succession.
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many sign-ups in a short time. Please wait a bit and try again, or use a different email.';
    default:
      return err?.message || 'Registration failed.';
  }
}

export default function RegisterScreen({ navigation }) {
  const { signUpEmail } = useAuth();
  const insets = useSafeAreaInsets();
  const { palette: t } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Set to the signup email once the account is created but still needs email
  // confirmation. Switches the screen to the "check your email" state.
  const [sentTo, setSentTo] = useState('');

  const handleRegister = async () => {
    if (!email || !password) {
      setError('Enter an email and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await signUpEmail(email, password);
      // No session yet → Supabase needs the user to confirm via email. Show the
      // confirmation state. If a session was created, the auth listener routes
      // the user straight into the app, so there's nothing to do here.
      if (res?.needsConfirmation) {
        setSentTo(res.email || email.trim());
      }
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: t.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingLeft: insets.left + 24,
            paddingRight: insets.right + 24,
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + 24,
          },
        ]}
        keyboardShouldPersistTaps="handled">
        {/* <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          disabled={busy}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <Text style={[styles.backText, {color: t.textMuted}]}>← Back</Text>
        </TouchableOpacity> */}

        <View style={styles.form}>
          <View style={styles.brandWrap}>
            <Image
              source={require('../../assets/courtcast-logo.png')}
              style={styles.brandLogo}
              resizeMode="contain"
            />
          </View>

          {sentTo ? (
            <>
              <Text style={[styles.heading, { color: t.text }]}>
                Check your email
              </Text>
              <Text style={[styles.confirmBody, { color: t.textSubtle }]}>
                We sent a confirmation link to
              </Text>
              <Text style={[styles.confirmEmail, { color: t.text }]}>
                {sentTo}
              </Text>
              <Text style={[styles.confirmBody, { color: t.textSubtle }]}>
                Tap the link to activate your account, then come back and sign in.
              </Text>
              <Button
                size="lg"
                label="Back to sign in"
                onPress={() => navigation.goBack()}
                style={styles.cta}
              />
            </>
          ) : (
          <>
          <Text style={[styles.heading, { color: t.text }]}>Create account</Text>
          <Text style={[styles.subhead, { color: t.textSubtle }]}>
            Start streaming your matches in minutes.
          </Text>

          <TextField
            style={styles.field}
            placeholder="Email address"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!busy}
            leftIcon={<MailIcon color={t.textSubtle} />}
          />
          <TextField
            style={styles.field}
            placeholder="Password (min 6 characters)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPw}
            editable={!busy}
            leftIcon={<LockIcon color={t.textSubtle} />}
            rightSlot={
              <TouchableOpacity
                onPress={() => setShowPw(s => !s)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={showPw ? 'Hide password' : 'Show password'}>
                {showPw ? (
                  <EyeOffIcon color={t.textSubtle} />
                ) : (
                  <EyeIcon color={t.textSubtle} />
                )}
              </TouchableOpacity>
            }
          />
          <TextField
            style={styles.field}
            placeholder="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry={!showPw}
            editable={!busy}
            leftIcon={<LockIcon color={t.textSubtle} />}
          />

          {error ? (
            <Text style={[styles.errorText, { color: t.danger }]}>{error}</Text>
          ) : null}

          <Button
            size="lg"
            label="Create account"
            onPress={handleRegister}
            loading={busy}
            style={styles.cta}
          />

          <Text style={[styles.legal, { color: t.textSubtle }]}>
            By creating an account you agree to our Terms and Privacy Policy.
          </Text>

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => navigation.goBack()}
            disabled={busy}>
            <Text style={[styles.linkText, { color: t.textSubtle }]}>
              Already have an account?{' '}
              <Text style={{ color: t.accent, fontWeight: '700' }}>Sign in</Text>
            </Text>
          </TouchableOpacity>
          </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
