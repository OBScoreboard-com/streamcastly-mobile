import React, {useEffect, useRef} from 'react';
import {View, Text, StyleSheet, Animated} from 'react-native';
import {STREAM_STATUS} from './useStreaming';
import {ChevronDownIcon} from '../../components/ui';

const STATUS_CONFIG = {
  [STREAM_STATUS.IDLE]: {color: '#8A929C', label: 'OFFLINE'},
  [STREAM_STATUS.CONNECTING]: {color: '#F59E0B', label: 'CONNECTING'},
  [STREAM_STATUS.LIVE]: {color: '#F23B47', label: 'LIVE'},
  [STREAM_STATUS.RECONNECTING]: {color: '#F59E0B', label: 'RECONNECTING'},
  [STREAM_STATUS.ERROR]: {color: '#EF4444', label: 'ERROR'},
};

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatBitrate(bps) {
  if (bps >= 1000000) return `${(bps / 1000000).toFixed(1)} Mbps`;
  if (bps >= 1000) return `${(bps / 1000).toFixed(0)} kbps`;
  return `${bps} bps`;
}

// Live HUD status chip — PRISM-style (3322): a prominent red "REC" pill
// (pulsing dot + LIVE + timer) followed by a slim, muted metrics row
// (bitrate · resolution · health). When not live it collapses to a single
// status dot + label.
export default function StreamStatusIndicator({
  status,
  duration,
  bitrate,
  thermalThrottle,
  videoHeight,
  health,
  reconnectAttempt = 0,
  reconnectMax = 0,
}) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const config = STATUS_CONFIG[status] || STATUS_CONFIG[STREAM_STATUS.IDLE];
  const isLive = status === STREAM_STATUS.LIVE;
  const isReconnecting = status === STREAM_STATUS.RECONNECTING;
  const label =
    isReconnecting && reconnectAttempt > 0
      ? `RECONNECTING ${reconnectAttempt}/${reconnectMax}`
      : config.label;

  useEffect(() => {
    if (isLive || isReconnecting) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {toValue: 0.3, duration: 600, useNativeDriver: true}),
          Animated.timing(pulseAnim, {toValue: 1, duration: 600, useNativeDriver: true}),
        ]),
      );
      pulse.start();
      return () => pulse.stop();
    }
    pulseAnim.setValue(1);
  }, [isLive, isReconnecting, pulseAnim]);

  return (
    <View style={styles.container}>
      {/* Status chip — tinted red when live for the REC look. */}
      <View
        style={[styles.statusChip, isLive && styles.statusChipLive]}>
        <Animated.View style={[styles.dot, {backgroundColor: config.color, opacity: pulseAnim}]} />
        <Text style={[styles.label, {color: config.color}]}>{label}</Text>
        {isLive && (
          <Text style={styles.duration}>{formatDuration(duration)}</Text>
        )}
      </View>

      {/* Slim metrics — only while live. */}
      {isLive && (bitrate > 0 || videoHeight || (health && health !== 'good')) ? (
        <View style={styles.metrics}>
          {bitrate > 0 ? <Text style={styles.bitrate}>{formatBitrate(bitrate)}</Text> : null}
          {videoHeight ? (
            <View style={styles.resBadge}>
              <Text style={styles.resText}>{`${videoHeight}p`}</Text>
              {thermalThrottle ? (
                <ChevronDownIcon size={11} color="#fff" strokeWidth={2.5} />
              ) : null}
            </View>
          ) : null}
          {health && health !== 'good' ? (
            <View style={[styles.healthBadge, health === 'poor' ? styles.healthPoor : styles.healthFair]}>
              <Text style={styles.healthText}>{health === 'poor' ? 'POOR' : 'FAIR'}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10,13,18,0.72)',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 8,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  statusChipLive: {
    backgroundColor: 'rgba(242,59,71,0.16)',
    borderColor: 'rgba(242,59,71,0.45)',
  },
  dot: {width: 8, height: 8, borderRadius: 4},
  label: {fontSize: 11, fontWeight: '700', letterSpacing: 0.3},
  duration: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginLeft: 1,
  },
  metrics: {flexDirection: 'row', alignItems: 'center', gap: 7, paddingRight: 6},
  bitrate: {color: '#9AA2AC', fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums']},
  resBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  resText: {color: '#fff', fontSize: 10, fontWeight: '700'},
  healthBadge: {borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1},
  healthFair: {backgroundColor: '#FFA000'},
  healthPoor: {backgroundColor: '#DC2626'},
  healthText: {color: '#fff', fontSize: 10, fontWeight: '700', letterSpacing: 0.5},
});
