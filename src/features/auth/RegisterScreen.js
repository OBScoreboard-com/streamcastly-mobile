import React, {useState} from 'react';
import {
  Text,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from './AuthContext';
import {useTheme} from '../../theme/ThemeContext';
import {Button, Card, TextField} from '../../components/ui';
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

export default function RegisterScreen({navigation}) {
  const {signUpEmail} = useAuth();
  const insets = useSafeAreaInsets();
  const {palette: t} = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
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
      style={[styles.root, {backgroundColor: t.bg}]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {paddingLeft: insets.left + 24, paddingRight: insets.right + 24},
        ]}
        keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            disabled={busy}
            hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
            <Text style={[styles.backText, {color: t.textMuted}]}>← Back</Text>
          </TouchableOpacity>
          <Text style={[styles.brand, {color: t.text}]}>
            LIVESTREAM<Text style={{color: t.accent}}>RC</Text>
          </Text>
          <Text style={[styles.title, {color: t.text}]}>Create account</Text>

          <TextField
            style={styles.field}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!busy}
          />
          <TextField
            style={styles.field}
            placeholder="Password (min 6 characters)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!busy}
          />
          <TextField
            style={styles.field}
            placeholder="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            editable={!busy}
          />

          {error ? (
            <Text style={[styles.errorText, {color: t.danger}]}>{error}</Text>
          ) : null}

          <Button label="CREATE ACCOUNT" onPress={handleRegister} loading={busy} />

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => navigation.goBack()}
            disabled={busy}>
            <Text style={[styles.linkText, {color: t.textSubtle}]}>
              Already have an account?{' '}
              <Text style={{color: t.accent, fontWeight: '700'}}>Sign in</Text>
            </Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
