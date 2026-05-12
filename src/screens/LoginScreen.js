import React, {useState} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from '../auth/AuthContext';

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
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {paddingLeft: insets.left + 24, paddingRight: insets.right + 24},
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.brand}>LIVESTREAM<Text style={styles.brandAccent}>RC</Text></Text>
          <Text style={styles.title}>Sign in</Text>

          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#666"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!busy}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#666"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!busy}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.primaryBtn, busy && styles.btnDisabled]}
            onPress={handleLogin}
            disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>SIGN IN</Text>
            )}
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={[styles.googleBtn, busy && styles.btnDisabled]}
            onPress={handleGoogle}
            disabled={busy}>
            <Text style={styles.googleBtnText}>Continue with Google</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => navigation.navigate('Register')}
            disabled={busy}>
            <Text style={styles.linkText}>
              Don't have an account? <Text style={styles.linkAccent}>Create one</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0A0A0A'},
  scroll: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 24},
  card: {width: '100%', maxWidth: 480, backgroundColor: '#161616', borderRadius: 14, padding: 24, borderWidth: 1, borderColor: '#262626'},
  brand: {color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: 2, textAlign: 'center'},
  brandAccent: {color: '#D32F2F'},
  title: {color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 14, marginBottom: 16, textAlign: 'center'},
  input: {backgroundColor: '#0F0F0F', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, color: '#fff', fontSize: 14, borderWidth: 1, borderColor: '#262626', marginBottom: 10},
  primaryBtn: {backgroundColor: '#D32F2F', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 6},
  primaryBtnText: {color: '#fff', fontWeight: '800', letterSpacing: 2, fontSize: 14},
  btnDisabled: {opacity: 0.5},
  divider: {flexDirection: 'row', alignItems: 'center', marginVertical: 14},
  dividerLine: {flex: 1, height: 1, backgroundColor: '#262626'},
  dividerText: {color: '#666', marginHorizontal: 10, fontSize: 12},
  googleBtn: {backgroundColor: '#fff', borderRadius: 10, paddingVertical: 13, alignItems: 'center'},
  googleBtnText: {color: '#202124', fontWeight: '700', fontSize: 14},
  linkBtn: {marginTop: 16, alignItems: 'center'},
  linkText: {color: '#888', fontSize: 13},
  linkAccent: {color: '#D32F2F', fontWeight: '700'},
  error: {color: '#ff6b6b', fontSize: 13, marginBottom: 8, textAlign: 'center'},
});
