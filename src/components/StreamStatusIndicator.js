import React, {useEffect, useRef} from 'react';
import {View, Text, StyleSheet, Animated} from 'react-native';
import {STREAM_STATUS} from '../hooks/useStreaming';

const STATUS_CONFIG = {
  [STREAM_STATUS.IDLE]: {color: '#666', label: 'OFFLINE'},
  [STREAM_STATUS.CONNECTING]: {color: '#FFA000', label: 'CONNECTING'},
  [STREAM_STATUS.LIVE]: {color: '#D32F2F', label: 'LIVE'},
  [STREAM_STATUS.RECONNECTING]: {color: '#FFA000', label: 'RECONNECTING'},
  [STREAM_STATUS.ERROR]: {color: '#B71C1C', label: 'ERROR'},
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

export default function StreamStatusIndicator({
  status,
  duration,
  bitrate,
  thermalThrottle,
  videoHeight,
  health,
}) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const config = STATUS_CONFIG[status] || STATUS_CONFIG[STREAM_STATUS.IDLE];
  const isLive = status === STREAM_STATUS.LIVE;

  useEffect(() => {
    if (isLive) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.3,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ]),
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isLive, pulseAnim]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.dot,
          {backgroundColor: config.color, opacity: pulseAnim},
        ]}
      />
      <Text style={[styles.label, {color: config.color}]}>{config.label}</Text>

      {isLive && (
        <>
          <View style={styles.separator} />
          <Text style={styles.duration}>{formatDuration(duration)}</Text>
          {bitrate > 0 && (
            <>
              <View style={styles.separator} />
              <Text style={styles.bitrate}>{formatBitrate(bitrate)}</Text>
            </>
          )}
        </>
      )}

      {isLive && videoHeight ? (
        <View style={styles.resBadge}>
          <Text style={styles.resText}>
            {`${videoHeight}p${thermalThrottle ? ' ↓' : ''}`}
          </Text>
        </View>
      ) : null}

      {isLive && health && health !== 'good' ? (
        <View
          style={[
            styles.healthBadge,
            health === 'poor' ? styles.healthPoor : styles.healthFair,
          ]}>
          <Text style={styles.healthText}>
            {health === 'poor' ? 'POOR' : 'FAIR'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  separator: {
    width: 1,
    height: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  duration: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bitrate: {
    color: '#aaa',
    fontSize: 11,
  },
  resBadge: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 4,
  },
  resText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  healthBadge: {
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 4,
  },
  healthFair: {
    backgroundColor: '#FFA000',
  },
  healthPoor: {
    backgroundColor: '#D32F2F',
  },
  healthText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
