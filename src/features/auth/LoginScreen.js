import React, {useState} from 'react';
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from './AuthContext';
import {useTheme} from '../../theme/ThemeContext';
import {Button, TextField} from '../../components/ui';
import {
  MailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  GoogleGIcon,
  PadelMark,
} from './icons';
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
    <KeyboardAvoidingView
      style={[styles.root, {backgroundColor: t.bg}]}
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
        keyboardShouldPersistTaps="handled">
        <View style={styles.form}>
          <View style={styles.brandWrap}>
            <PadelMark size={64} tint={t.surfaceMuted} glyph={t.accent} />
            <Text style={[styles.brandLabel, {color: t.textSubtle}]}>
              PADEL SCOREBOARD
            </Text>
          </View>

          <Text style={[styles.heading, {color: t.text}]}>Welcome back</Text>
          <Text style={[styles.subhead, {color: t.textSubtle}]}>
            Sign in to keep streaming your matches.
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
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPw}
            editable={!busy}
            leftIcon={<LockIcon color={t.textSubtle} />}
            rightSlot={
              <TouchableOpacity
                onPress={() => setShowPw(s => !s)}
                hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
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

          {error ? (
            <Text style={[styles.errorText, {color: t.danger}]}>{error}</Text>
          ) : null}

          <Button
            size="lg"
            label="Sign in"
            onPress={handleLogin}
            loading={busy}
            style={styles.cta}
          />

          <View style={styles.divider}>
            <View style={[styles.dividerLine, {backgroundColor: t.border}]} />
            <Text style={[styles.dividerText, {color: t.textSubtle}]}>
              or continue with
            </Text>
            <View style={[styles.dividerLine, {backgroundColor: t.border}]} />
          </View>

          <TouchableOpacity
            onPress={handleGoogle}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            style={[
              styles.googleBtn,
              {backgroundColor: t.surface, borderColor: t.border},
              busy && styles.disabled,
            ]}>
            <GoogleGIcon size={20} />
            <Text style={[styles.googleLabel, {color: t.text}]}>
              Continue with Google
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => navigation.navigate('Register')}
            disabled={busy}>
            <Text style={[styles.linkText, {color: t.textSubtle}]}>
              Don't have an account?{' '}
              <Text style={{color: t.accent, fontWeight: '700'}}>
                Create one
              </Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
