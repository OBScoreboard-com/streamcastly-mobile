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
import {
  Button,
  TextField,
  Reveal,
  MailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  CheckIcon,
} from '../../components/ui';
import AuthBackdrop from './AuthBackdrop';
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
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <AuthBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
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
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.form}>
            <Reveal delay={0} style={styles.brandWrap}>
              <Image
                source={require('../../assets/images/streamcastly-logo.png')}
                style={[styles.brandLogo, { shadowColor: t.accent }]}
                resizeMode="cover"
              />
            </Reveal>

            {sentTo ? (
              <Reveal delay={60}>
                <View
                  style={[
                    styles.confirmCard,
                    { backgroundColor: t.elevated, borderColor: t.hairline },
                  ]}>
                  <View
                    style={[
                      styles.confirmIconWrap,
                      { backgroundColor: t.glowSoft },
                    ]}>
                    <CheckIcon size={30} color={t.accent} strokeWidth={2.25} />
                  </View>
                  <Text style={[styles.heading, { color: t.text }]}>
                    Check your email
                  </Text>
                  <Text style={[styles.confirmBody, { color: t.textMuted }]}>
                    We sent a confirmation link to
                  </Text>
                  <Text style={[styles.confirmEmail, { color: t.text }]}>
                    {sentTo}
                  </Text>
                  <Text style={[styles.confirmBody, { color: t.textMuted }]}>
                    Tap the link to activate your account, then come back and
                    sign in.
                  </Text>
                  <Button
                    variant="primary"
                    size="lg"
                    label="Back to sign in"
                    onPress={() => navigation.goBack()}
                    style={styles.cta}
                  />
                </View>
              </Reveal>
            ) : (
              <>
                <Reveal delay={80}>
                  <Text style={[styles.heading, { color: t.text }]}>
                    Create account
                  </Text>
                  <Text style={[styles.subhead, { color: t.textMuted }]}>
                    Start streaming your matches in minutes.
                  </Text>
                </Reveal>

                <Reveal delay={150}>
                  <TextField
                    style={styles.field}
                    placeholder="Email address"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    editable={!busy}
                    leftIcon={<MailIcon color={t.textMuted} />}
                  />
                  <TextField
                    style={styles.field}
                    placeholder="Password (min 6 characters)"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPw}
                    editable={!busy}
                    leftIcon={<LockIcon color={t.textMuted} />}
                    rightSlot={
                      <TouchableOpacity
                        onPress={() => setShowPw(s => !s)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel={
                          showPw ? 'Hide password' : 'Show password'
                        }>
                        {showPw ? (
                          <EyeOffIcon color={t.textMuted} />
                        ) : (
                          <EyeIcon color={t.textMuted} />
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
                    leftIcon={<LockIcon color={t.textMuted} />}
                  />

                  {error ? (
                    <Text style={[styles.errorText, { color: t.danger }]}>
                      {error}
                    </Text>
                  ) : null}

                  <Button
                    variant="primary"
                    size="lg"
                    label="Create account"
                    onPress={handleRegister}
                    loading={busy}
                    style={styles.cta}
                  />
                </Reveal>

                <Reveal delay={220}>
                  <Text style={[styles.legal, { color: t.textMuted }]}>
                    By creating an account you agree to our Terms and Privacy
                    Policy.
                  </Text>

                  <TouchableOpacity
                    style={styles.linkBtn}
                    onPress={() => navigation.goBack()}
                    disabled={busy}>
                    <Text style={[styles.linkText, { color: t.textMuted }]}>
                      Already have an account?{' '}
                      <Text style={[styles.linkStrong, { color: t.accent }]}>
                        Sign in
                      </Text>
                    </Text>
                  </TouchableOpacity>
                </Reveal>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
