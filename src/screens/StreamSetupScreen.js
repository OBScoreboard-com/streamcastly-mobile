import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { saveStreamKey, loadStreamKey } from '../utils/secureStorage';
import { PLATFORMS, getPlatform } from '../modules/platforms';
import { DEFAULT_TEMPLATE_ID } from '../components/scoreboards';

const BITRATE_OPTIONS = [
  { label: '1 Mbps', value: 1000000 },
  { label: '2.5 Mbps', value: 2500000 },
  { label: '4 Mbps', value: 4000000 },
  { label: '6 Mbps', value: 6000000 },
];

const RESOLUTION_OPTIONS = [
  { label: '720p', width: 1280, height: 720 },
  { label: '1080p', width: 1920, height: 1080 },
];

export default function StreamSetupScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const templateId = route?.params?.templateId || DEFAULT_TEMPLATE_ID;
  const [platformId, setPlatformId] = useState('youtube');
  const [inputValue, setInputValue] = useState('');
  const [bitrate, setBitrate] = useState(2500000);
  const [resolution, setResolution] = useState(RESOLUTION_OPTIONS[0]);
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [sport, setSport] = useState('padel');
  const [goldenPoint, setGoldenPoint] = useState(false);

  const platform = useMemo(() => getPlatform(platformId), [platformId]);

  useEffect(() => {
    let cancelled = false;
    if (!platform.persistKey) {
      setInputValue('');
      return;
    }
    loadStreamKey(platformId)
      .then(saved => {
        if (!cancelled) setInputValue(saved || '');
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [platformId, platform.persistKey]);

  const handleGoLive = useCallback(async () => {
    const value = inputValue.trim();
    if (!value) {
      Alert.alert('Missing input', platform.missingMessage);
      return;
    }

    if (platform.persistKey) {
      try {
        await saveStreamKey(platformId, value);
      } catch { }
    }

    const rtmpUrl = platform.buildUrl(value);

    navigation.navigate('Stream', {
      rtmpUrl,
      streamConfig: {
        width: resolution.width,
        height: resolution.height,
        fps: 30,
        bitrate,
        audioSampleRate: 44100,
        audioBitrate: 128000,
      },
      teamA: teamA.trim() || 'TEAM A',
      teamB: teamB.trim() || 'TEAM B',
      sport,
      platform: platformId,
      templateId,
      goldenPoint,
    });
  }, [
    platform,
    platformId,
    inputValue,
    bitrate,
    resolution,
    teamA,
    teamB,
    sport,
    templateId,
    goldenPoint,
    navigation,
  ]);

  return (
    <View style={[styles.root, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">

        <Text style={styles.title}>Livestream Remote Control</Text>

        {/* Platform */}
        <Text style={styles.sectionLabel}>STREAMING PLATFORM</Text>
        <View style={styles.platformRow}>
          {PLATFORMS.map(p => (
            <TouchableOpacity
              key={p.id}
              style={[
                styles.platformBtn,
                platformId === p.id && {
                  backgroundColor: p.color,
                  borderColor: p.color,
                },
              ]}
              onPress={() => setPlatformId(p.id)}>
              <Text
                style={[
                  styles.platformLabel,
                  platformId === p.id && styles.platformLabelActive,
                ]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Destination input — stream key OR full RTMP URL, driven by platform config */}
        <Text style={styles.sectionLabel}>{platform.inputLabel}</Text>
        <TextInput
          style={styles.input}
          placeholder={platform.inputPlaceholder}
          placeholderTextColor="#666"
          secureTextEntry={platform.inputMode === 'streamKey'}
          value={inputValue}
          onChangeText={setInputValue}
          autoCapitalize="none"
          autoCorrect={false}
        />

        {/* Teams & Sport */}
        <View style={styles.row}>
          <View style={styles.halfCol}>
            <Text style={styles.sectionLabel}>TEAM A</Text>
            <TextInput
              style={styles.input}
              placeholder="Team A name"
              placeholderTextColor="#666"
              value={teamA}
              onChangeText={setTeamA}
            />
          </View>
          <View style={styles.halfCol}>
            <Text style={styles.sectionLabel}>TEAM B</Text>
            <TextInput
              style={styles.input}
              placeholder="Team B name"
              placeholderTextColor="#666"
              value={teamB}
              onChangeText={setTeamB}
            />
          </View>
        </View>

        {/* Sport */}
        <Text style={styles.sectionLabel}>SPORT</Text>
        <View style={styles.platformRow}>
          {['padel'].map(s => (
            <TouchableOpacity
              key={s}
              style={[styles.platformBtn, sport === s && styles.sportBtnActive]}
              onPress={() => setSport(s)}>
              <Text
                style={[
                  styles.platformLabel,
                  sport === s && styles.platformLabelActive,
                ]}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Golden Point — padel-specific scoring rule. Only relevant for padel. */}
        {sport === 'padel' && (
          <>
            <Text style={styles.sectionLabel}>GOLDEN POINT</Text>
            <View style={styles.platformRow}>
              <TouchableOpacity
                style={[
                  styles.platformBtn,
                  !goldenPoint && styles.sportBtnActive,
                ]}
                onPress={() => setGoldenPoint(false)}>
                <Text
                  style={[
                    styles.platformLabel,
                    !goldenPoint && styles.platformLabelActive,
                  ]}>
                  Off (Advantage)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.platformBtn,
                  goldenPoint && styles.sportBtnActive,
                ]}
                onPress={() => setGoldenPoint(true)}>
                <Text
                  style={[
                    styles.platformLabel,
                    goldenPoint && styles.platformLabelActive,
                  ]}>
                  On (Sudden Death)
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* Resolution */}
        <Text style={styles.sectionLabel}>RESOLUTION</Text>
        <View style={styles.platformRow}>
          {RESOLUTION_OPTIONS.map(r => (
            <TouchableOpacity
              key={r.label}
              style={[
                styles.platformBtn,
                resolution.label === r.label && styles.sportBtnActive,
              ]}
              onPress={() => setResolution(r)}>
              <Text
                style={[
                  styles.platformLabel,
                  resolution.label === r.label && styles.platformLabelActive,
                ]}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Bitrate */}
        <Text style={styles.sectionLabel}>TARGET BITRATE</Text>
        <View style={styles.platformRow}>
          {BITRATE_OPTIONS.map(b => (
            <TouchableOpacity
              key={b.value}
              style={[
                styles.platformBtn,
                bitrate === b.value && styles.sportBtnActive,
              ]}
              onPress={() => setBitrate(b.value)}>
              <Text
                style={[
                  styles.platformLabel,
                  bitrate === b.value && styles.platformLabelActive,
                ]}>
                {b.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Go Live Button */}
      <View style={[styles.footer, { paddingRight: insets.right + 16 }]}>
        <TouchableOpacity style={styles.goLiveBtn} onPress={handleGoLive}>
          <Text style={styles.goLiveText}>GO LIVE</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    flexDirection: 'row',
  },
  scroll: { flex: 1 },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 24,
  },
  sectionLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 8,
    marginTop: 16,
  },
  platformRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  platformBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    backgroundColor: '#111',
  },
  platformLabel: {
    color: '#aaa',
    fontSize: 13,
    fontWeight: '600',
  },
  platformLabelActive: { color: '#fff' },
  sportBtnActive: {
    backgroundColor: '#1565C0',
    borderColor: '#1565C0',
  },
  input: {
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  halfCol: { flex: 1 },
  footer: {
    justifyContent: 'center',
    padding: 16,
    borderLeftWidth: 1,
    borderLeftColor: '#1a1a1a',
  },
  goLiveBtn: {
    backgroundColor: '#D32F2F',
    borderRadius: 10,
    paddingHorizontal: 32,
    paddingVertical: 16,
    alignItems: 'center',
  },
  goLiveText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
