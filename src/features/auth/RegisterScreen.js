import React, { useState } from 'react';
import {
  View,
  Text,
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
  PadelMark,
} from './icons';
import styles from './RegisterScreen.styles';

function friendlyError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
      return 'That email address looks invalid.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.';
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
      await signUpEmail(email, password);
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
            <PadelMark size={64} tint={t.surfaceMuted} glyph={t.accent} />
            <Text style={[styles.brandLabel, { color: t.textSubtle }]}>
              PADEL SCOREBOARD
            </Text>
          </View>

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
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
