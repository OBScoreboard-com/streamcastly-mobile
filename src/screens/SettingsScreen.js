import React, {useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAuth} from '../auth/AuthContext';

export default function SettingsScreen({navigation}) {
  const {user, signOut} = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const handleSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await signOut();
          } catch (e) {
            Alert.alert('Error', e?.message || 'Sign-out failed.');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <View
      style={[
        styles.root,
        {paddingLeft: insets.left + 16, paddingRight: insets.right + 16},
      ]}>
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>SIGNED IN AS</Text>
        <View style={styles.row}>
          <Text style={styles.email} numberOfLines={1}>
            {user?.email || user?.user_metadata?.full_name || user?.id || '—'}
          </Text>
        </View>
        {user?.user_metadata?.full_name && user?.email ? (
          <Text style={styles.subtle}>{user.user_metadata.full_name}</Text>
        ) : null}
      </View>

      <TouchableOpacity
        style={[styles.signOutBtn, busy && styles.btnDisabled]}
        onPress={handleSignOut}
        disabled={busy}>
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.signOutText}>SIGN OUT</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0A0A0A', paddingTop: 16},
  headerRow: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 12},
  backBtn: {width: 80},
  backText: {color: '#bbb', fontSize: 14, fontWeight: '600'},
  title: {color: '#fff', fontSize: 18, fontWeight: '800', flex: 1, textAlign: 'center'},
  section: {marginTop: 16, marginHorizontal: 8, backgroundColor: '#161616', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#262626'},
  sectionLabel: {color: '#777', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8},
  row: {flexDirection: 'row', alignItems: 'center'},
  email: {color: '#fff', fontSize: 15, fontWeight: '600', flex: 1},
  subtle: {color: '#888', fontSize: 12, marginTop: 4},
  signOutBtn: {marginTop: 24, marginHorizontal: 8, backgroundColor: '#D32F2F', borderRadius: 10, paddingVertical: 14, alignItems: 'center'},
  signOutText: {color: '#fff', fontWeight: '800', letterSpacing: 2, fontSize: 14},
  btnDisabled: {opacity: 0.5},
});
