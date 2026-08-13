import React, {useState} from 'react';
import {
  View,
  Text,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from './AuthContext';
import {useTheme} from '../../theme/ThemeContext';
import {
  Button,
  IconButton,
  TextField,
  Reveal,
  BackIcon,
  MailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
} from '../../components/ui';
import {GoogleGIcon} from './icons';
import {useStartOnboarding} from '../onboarding/OnboardingContext';
import AuthBackdrop from './AuthBackdrop';
import styles from './LoginScreen.styles';

function friendlyError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address looks invalid.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email or password is incorrect.';
    case 'auth/too-many-requests':
      return 'Too many attempts — try again in a moment.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.';
    default:
      return err?.message || 'Sign-in failed.';
  }
}

export default function LoginScreen({navigation}) {
  const {signInEmail, signInGoogle} = useAuth();
  // Creating an account runs the onboarding funnel: it ends on the same signup
  // form, but the new account arrives with its first stream already built.
  const startOnboarding = useStartOnboarding();
  const insets = useSafeAreaInsets();
  const {palette: t} = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!email || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await signInEmail(email, password);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await signInGoogle();
    } catch (e) {
      if (e?.message !== 'Sign-in cancelled') setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, {backgroundColor: t.bg}]}>
      <AuthBackdrop />
      {/* Only when this screen was PUSHED (from Welcome). Reached as the
          logged-out entry point it is the bottom of the stack and there is
          nowhere to go back to. */}
      {navigation?.canGoBack?.() ? (
        <IconButton
          icon={<BackIcon size={22} color={t.textMuted} />}
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={[styles.back, {top: insets.top + 12, left: insets.left + 16}]}
        />
      ) : null}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingLeft: insets.left + 24,
              paddingRight: insets.right + 24,
              paddingTop: insets.top + 24,
              paddingBottom: insets.bottom + 24,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.form}>
            <Reveal delay={0} style={styles.brandWrap}>
              <Image
                source={require('../../assets/images/streamcastly-logo.png')}
                style={[styles.brandLogo, {shadowColor: t.accent}]}
                resizeMode="cover"
              />
            </Reveal>

            <Reveal delay={80}>
              <Text style={[styles.heading, {color: t.text}]}>Welcome back</Text>
              <Text style={[styles.subhead, {color: t.textMuted}]}>
                Sign in to keep streaming your matches.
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
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPw}
                editable={!busy}
                leftIcon={<LockIcon color={t.textMuted} />}
                rightSlot={
                  <TouchableOpacity
                    onPress={() => setShowPw(s => !s)}
                    hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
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

              {error ? (
                <Text style={[styles.errorText, {color: t.danger}]}>
                  {error}
                </Text>
              ) : null}

              <Button
                variant="primary"
                size="lg"
                label="Sign in"
                onPress={handleLogin}
                loading={busy}
                style={styles.cta}
              />
            </Reveal>

            <Reveal delay={220}>
              <View style={styles.divider}>
                <View
                  style={[styles.dividerLine, {backgroundColor: t.border}]}
                />
                <Text style={[styles.dividerText, {color: t.textMuted}]}>
                  or continue with
                </Text>
                <View
                  style={[styles.dividerLine, {backgroundColor: t.border}]}
                />
              </View>

              <TouchableOpacity
                onPress={handleGoogle}
                disabled={busy}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={[
                  styles.googleBtn,
                  {backgroundColor: t.elevated, borderColor: t.border},
                  busy && styles.disabled,
                ]}>
                <GoogleGIcon size={20} />
                <Text style={[styles.googleLabel, {color: t.text}]}>
                  Continue with Google
                </Text>
              </TouchableOpacity>
            </Reveal>

            <Reveal delay={290}>
              <TouchableOpacity
                style={styles.linkBtn}
                onPress={() => startOnboarding('Login')}
                disabled={busy}>
                <Text style={[styles.linkText, {color: t.textMuted}]}>
                  Don't have an account?{' '}
                  <Text style={[styles.linkStrong, {color: t.accent}]}>
                    Create one
                  </Text>
                </Text>
              </TouchableOpacity>
            </Reveal>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
