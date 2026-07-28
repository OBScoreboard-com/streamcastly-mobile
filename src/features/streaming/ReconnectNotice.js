import React from 'react';
import {View, Text, TouchableOpacity, ActivityIndicator, StyleSheet} from 'react-native';
import {STREAM_STATUS} from './useStreaming';
import {CheckIcon, WifiOffIcon} from '../../components/ui';

// Center overlay for the reconnect lifecycle on the live screen:
//   • RECONNECTING        → spinner + "Reconnecting…  attempt n of N"
//   • connectionResult === 'connected' → brief green "Connected" confirmation
//   • connectionResult === 'failed'    → "Failed to connect" + Retry / Stop
//
// Dark glass card matching the live-screen aesthetic. Pointer events pass
// through except on the failed state (which has buttons).
export default function ReconnectNotice({
  status,
  reconnectAttempt,
  reconnectMax,
  connectionResult,
  onRetry,
  onStop,
}) {
  const reconnecting = status === STREAM_STATUS.RECONNECTING;
  const connected = connectionResult === 'connected';
  const failed = connectionResult === 'failed';

  if (!reconnecting && !connected && !failed) return null;

  return (
    <View style={styles.wrap} pointerEvents={failed ? 'auto' : 'none'}>
      {failed ? (
        <View style={[styles.card, styles.cardFailed]}>
          <View style={[styles.iconBadge, styles.badgeFailed]}>
            <WifiOffIcon size={22} color="#F23B47" />
          </View>
          <Text style={styles.title}>Failed to connect</Text>
          <Text style={styles.sub}>We couldn't restore the stream.</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={onRetry} activeOpacity={0.85}>
              <Text style={styles.btnText}>RETRY</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={onStop} activeOpacity={0.85}>
              <Text style={styles.btnText}>STOP</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : connected ? (
        <View style={[styles.pill, styles.pillConnected]}>
          <View style={[styles.iconBadge, styles.badgeConnected]}>
            <CheckIcon size={20} color="#22C55E" strokeWidth={2.5} />
          </View>
          <View>
            <Text style={[styles.pillTitle, styles.titleConnected]}>CONNECTED</Text>
            <Text style={styles.pillSub}>Stream restored</Text>
          </View>
        </View>
      ) : (
        <View style={[styles.pill, styles.pillReconnecting]}>
          <ActivityIndicator color="#F59E0B" />
          <View>
            <Text style={[styles.pillTitle, styles.titleReconnecting]}>RECONNECTING…</Text>
            <Text style={styles.pillSub}>
              {reconnectAttempt > 0
                ? `Attempt ${reconnectAttempt} of ${reconnectMax}`
                : 'Restoring the stream'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 80,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(16,22,30,0.96)',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    minWidth: 220,
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: {width: 0, height: 8},
    elevation: 14,
  },
  card: {
    alignItems: 'center',
    backgroundColor: 'rgba(16,22,30,0.97)',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 26,
    paddingVertical: 22,
    maxWidth: 320,
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: {width: 0, height: 10},
    elevation: 18,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 0,
  },
  cardFailed: {borderColor: 'rgba(242,59,71,0.4)', shadowColor: '#F23B47'},
  badgeFailed: {backgroundColor: 'rgba(242,59,71,0.16)'},
  pillConnected: {borderColor: 'rgba(34,197,94,0.4)', shadowColor: '#22C55E'},
  badgeConnected: {backgroundColor: 'rgba(34,197,94,0.16)'},
  titleConnected: {color: '#22C55E'},
  pillReconnecting: {borderColor: 'rgba(245,158,11,0.4)', shadowColor: '#F59E0B'},
  titleReconnecting: {color: '#F59E0B'},
  title: {color: '#F4F2EE', fontSize: 17, fontWeight: '700', letterSpacing: 0.3, marginTop: 12},
  sub: {color: '#99A1AB', fontSize: 13, marginTop: 4, textAlign: 'center'},
  pillTitle: {fontSize: 13, fontWeight: '700', letterSpacing: 0.5},
  pillSub: {color: '#C5CFD9', fontSize: 12, fontWeight: '600', marginTop: 2},
  actions: {flexDirection: 'row', gap: 10, marginTop: 18},
  btn: {paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999},
  btnPrimary: {backgroundColor: '#F23B47'},
  btnSecondary: {backgroundColor: '#1B232E', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)'},
  btnText: {color: '#fff', fontSize: 15, fontWeight: '700', letterSpacing: 0.3},
});
