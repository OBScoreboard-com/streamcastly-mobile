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
      // onAuthStateChanged will switch the navigator to the app stack.
    } catch (e) {
      setError(friendlyError(e));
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
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            disabled={busy}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.brand}>LIVESTREAM<Text style={styles.brandAccent}>RC</Text></Text>
          <Text style={styles.title}>Create account</Text>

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
            placeholder="Password (min 6 characters)"
            placeholderTextColor="#666"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!busy}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm password"
            placeholderTextColor="#666"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            editable={!busy}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.primaryBtn, busy && styles.btnDisabled]}
            onPress={handleRegister}
            disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>CREATE ACCOUNT</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => navigation.goBack()}
            disabled={busy}>
            <Text style={styles.linkText}>
              Already have an account? <Text style={styles.linkAccent}>Sign in</Text>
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
  backBtn: {alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 4},
  backText: {color: '#bbb', fontSize: 13, fontWeight: '600'},
  brand: {color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: 2, textAlign: 'center'},
  brandAccent: {color: '#D32F2F'},
  title: {color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 14, marginBottom: 16, textAlign: 'center'},
  input: {backgroundColor: '#0F0F0F', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, color: '#fff', fontSize: 14, borderWidth: 1, borderColor: '#262626', marginBottom: 10},
  primaryBtn: {backgroundColor: '#D32F2F', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 6},
  primaryBtnText: {color: '#fff', fontWeight: '800', letterSpacing: 2, fontSize: 14},
  btnDisabled: {opacity: 0.5},
  linkBtn: {marginTop: 16, alignItems: 'center'},
  linkText: {color: '#888', fontSize: 13},
  linkAccent: {color: '#D32F2F', fontWeight: '700'},
  error: {color: '#ff6b6b', fontSize: 13, marginBottom: 8, textAlign: 'center'},
});
