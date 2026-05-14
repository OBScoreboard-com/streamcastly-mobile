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
import {Button, Card, TextField} from '../../components/ui';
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
          {paddingLeft: insets.left + 24, paddingRight: insets.right + 24},
        ]}
        keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <Text style={[styles.brand, {color: t.text}]}>
            LIVESTREAM<Text style={{color: t.accent}}>RC</Text>
          </Text>
          <Text style={[styles.title, {color: t.text}]}>Sign in</Text>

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
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!busy}
          />

          {error ? (
            <Text style={[styles.errorText, {color: t.danger}]}>{error}</Text>
          ) : null}

          <Button label="SIGN IN" onPress={handleLogin} loading={busy} />

          <View style={styles.divider}>
            <View style={[styles.dividerLine, {backgroundColor: t.border}]} />
            <Text style={[styles.dividerText, {color: t.textSubtle}]}>or</Text>
            <View style={[styles.dividerLine, {backgroundColor: t.border}]} />
          </View>

          <Button
            variant="solid"
            color="#FFFFFF"
            textColor="#202124"
            label="Continue with Google"
            onPress={handleGoogle}
            disabled={busy}
          />

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => navigation.navigate('Register')}
            disabled={busy}>
            <Text style={[styles.linkText, {color: t.textSubtle}]}>
              Don't have an account?{' '}
              <Text style={{color: t.accent, fontWeight: '700'}}>Create one</Text>
            </Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
