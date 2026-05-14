import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TEMPLATES, DEFAULT_TEMPLATE_ID} from '../components/scoreboards';
import ScoreboardPreview from '../components/ScoreboardPreview';
import {createTemplate, updateTemplate, getTemplate} from '../data/templates';
import {uploadLogo, deleteLogo} from '../data/logos';
import {PLATFORMS} from '../modules/platforms';

const SETS_TO_WIN_OPTIONS = [1, 2, 3];

// Curated swatches — keeps the UI simple (taps) without pulling in a full
// colour picker. Users who really need a custom shade can edit the DB row.
const COLOR_SWATCHES = [
  null,         // "no colour" — falls back to scoreboard skin defaults
  '#D32F2F',
  '#1565C0',
  '#2E7D32',
  '#F9A825',
  '#6A1B9A',
  '#00838F',
  '#E91E63',
  '#FFFFFF',
  '#212121',
];

const RESOLUTION_OPTIONS = [
  {label: '720p', width: 1280, height: 720},
  {label: '1080p', width: 1920, height: 1080},
];

const BITRATE_OPTIONS = [
  {label: '1 Mbps', value: 1000000},
  {label: '2.5 Mbps', value: 2500000},
  {label: '4 Mbps', value: 4000000},
  {label: '6 Mbps', value: 6000000},
];

export default function TemplateEditorScreen({route, navigation}) {
  const insets = useSafeAreaInsets();
  const templateId = route?.params?.templateId ?? null;
  const isEdit = !!templateId;

  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [scoreboardId, setScoreboardId] = useState(DEFAULT_TEMPLATE_ID);
  const [goldenPoint, setGoldenPoint] = useState(false);
  const [setsToWin, setSetsToWin] = useState(2);

  const [teamALogoUrl, setTeamALogoUrl] = useState(null);
  const [teamBLogoUrl, setTeamBLogoUrl] = useState(null);
  const [teamAColor, setTeamAColor] = useState(null);
  const [teamBColor, setTeamBColor] = useState(null);
  const [uploadingA, setUploadingA] = useState(false);
  const [uploadingB, setUploadingB] = useState(false);

  // Stream preset
  const [streamPlatform, setStreamPlatform] = useState(null);
  const [streamHandle, setStreamHandle] = useState('');
  const [resolutionLabel, setResolutionLabel] = useState(null);
  const [bitrate, setBitrate] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    getTemplate(templateId)
      .then(t => {
        if (cancelled || !t) return;
        setName(t.name);
        setTeamA(t.teamA);
        setTeamB(t.teamB);
        setScoreboardId(t.scoreboardId);
        setGoldenPoint(t.goldenPoint);
        setSetsToWin(t.setsToWin);
        setTeamALogoUrl(t.teamALogoUrl);
        setTeamBLogoUrl(t.teamBLogoUrl);
        setTeamAColor(t.teamAColor);
        setTeamBColor(t.teamBColor);
        setStreamPlatform(t.streamPlatform);
        setStreamHandle(t.streamHandle ?? '');
        // Map width/height back to a label so the chip selection survives a round trip.
        const r = RESOLUTION_OPTIONS.find(
          o => o.width === t.videoWidth && o.height === t.videoHeight,
        );
        setResolutionLabel(r?.label ?? null);
        setBitrate(t.videoBitrate ?? null);
      })
      .catch(e => Alert.alert('Load failed', e?.message || 'Could not load template.'))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, templateId]);

  const pickLogo = useCallback(
    async side => {
      const setUploading = side === 'A' ? setUploadingA : setUploadingB;
      const setUrl = side === 'A' ? setTeamALogoUrl : setTeamBLogoUrl;
      const oldUrl = side === 'A' ? teamALogoUrl : teamBLogoUrl;

      let res;
      try {
        res = await launchImageLibrary({
          mediaType: 'photo',
          selectionLimit: 1,
          // Ask for base64 directly — fetching the URI and converting to a
          // Blob in RN is unreliable (zero-byte Blobs are a known footgun).
          includeBase64: true,
        });
      } catch (e) {
        Alert.alert('Picker failed', e?.message || 'Could not open photo library.');
        return;
      }
      if (res?.didCancel) return;
      if (res?.errorCode) {
        Alert.alert(
          'Picker error',
          res.errorMessage || `Photo picker returned: ${res.errorCode}`,
        );
        return;
      }
      const asset = res?.assets?.[0];
      if (!asset?.uri && !asset?.base64) {
        Alert.alert(
          'No image',
          'The picker returned no image. Make sure the app has Photos access in iOS Settings.',
        );
        return;
      }

      setUploading(true);
      try {
        const url = await uploadLogo({
          base64: asset.base64,
          uri: asset.uri,
          type: asset.type,
        });
        setUrl(url);
        // Fire-and-forget cleanup of the previous logo to keep the bucket tidy.
        if (oldUrl && oldUrl !== url) deleteLogo(oldUrl);
      } catch (e) {
        Alert.alert('Upload failed', e?.message || 'Could not upload logo.');
      } finally {
        setUploading(false);
      }
    },
    [teamALogoUrl, teamBLogoUrl],
  );

  const clearLogo = useCallback(
    side => {
      const oldUrl = side === 'A' ? teamALogoUrl : teamBLogoUrl;
      if (side === 'A') setTeamALogoUrl(null);
      else setTeamBLogoUrl(null);
      if (oldUrl) deleteLogo(oldUrl);
    },
    [teamALogoUrl, teamBLogoUrl],
  );

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      Alert.alert('Missing name', 'Give your template a name.');
      return;
    }
    setBusy(true);
    try {
      const resolution = RESOLUTION_OPTIONS.find(r => r.label === resolutionLabel);
      const payload = {
        name: name.trim(),
        teamA: teamA.trim(),
        teamB: teamB.trim(),
        scoreboardId,
        goldenPoint,
        setsToWin,
        teamALogoUrl,
        teamBLogoUrl,
        teamAColor,
        teamBColor,
        streamPlatform: streamPlatform ?? null,
        streamHandle: streamHandle.trim() || null,
        videoWidth: resolution?.width ?? null,
        videoHeight: resolution?.height ?? null,
        videoFps: resolution ? 30 : null,
        videoBitrate: bitrate ?? null,
      };
      if (isEdit) {
        await updateTemplate(templateId, payload);
      } else {
        await createTemplate(payload);
      }
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e?.message || 'Could not save template.');
    } finally {
      setBusy(false);
    }
  }, [
    isEdit, templateId, name, teamA, teamB, scoreboardId, goldenPoint, setsToWin,
    teamALogoUrl, teamBLogoUrl, teamAColor, teamBColor,
    streamPlatform, streamHandle, resolutionLabel, bitrate,
    navigation,
  ]);

  if (loading) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color="#D32F2F" />
      </View>
    );
  }

  const renderColorRow = (selected, onSelect) => (
    <View style={styles.swatchRow}>
      {COLOR_SWATCHES.map((c, i) => {
        const isSelected = selected === c;
        return (
          <TouchableOpacity
            key={i}
            onPress={() => onSelect(c)}
            style={[
              styles.swatch,
              c ? {backgroundColor: c} : styles.swatchEmpty,
              isSelected && styles.swatchSelected,
            ]}>
            {!c ? <Text style={styles.swatchSlash}>∅</Text> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderLogoControl = (side) => {
    const url = side === 'A' ? teamALogoUrl : teamBLogoUrl;
    const uploading = side === 'A' ? uploadingA : uploadingB;
    return (
      <View style={styles.logoRow}>
        <View style={styles.logoPreview}>
          {uploading ? (
            <ActivityIndicator color="#D32F2F" />
          ) : url ? (
            <Image source={{uri: url}} style={styles.logoImage} />
          ) : (
            <Text style={styles.logoPlaceholder}>No logo</Text>
          )}
        </View>
        <View style={{flex: 1, gap: 6}}>
          <TouchableOpacity
            style={styles.logoBtn}
            onPress={() => pickLogo(side)}
            disabled={uploading}>
            <Text style={styles.logoBtnText}>{url ? 'Replace' : 'Upload logo'}</Text>
          </TouchableOpacity>
          {url ? (
            <TouchableOpacity
              style={[styles.logoBtn, styles.logoBtnGhost]}
              onPress={() => clearLogo(side)}
              disabled={uploading}>
              <Text style={[styles.logoBtnText, {color: '#ff6b6b'}]}>Remove</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.root, {paddingLeft: insets.left, paddingRight: insets.right}]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
            <Text style={styles.cancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{isEdit ? 'Edit Template' : 'New Template'}</Text>
          <TouchableOpacity onPress={handleSave} disabled={busy} hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
            {busy ? <ActivityIndicator color="#D32F2F" /> : <Text style={styles.save}>Save</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>TEMPLATE NAME</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Tuesday Club Match"
          placeholderTextColor="#666"
          value={name}
          onChangeText={setName}
        />

        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={styles.label}>TEAM A</Text>
            <TextInput style={styles.input} placeholder="Team A" placeholderTextColor="#666" value={teamA} onChangeText={setTeamA} />
            <Text style={styles.subLabel}>Logo</Text>
            {renderLogoControl('A')}
            <Text style={styles.subLabel}>Colour</Text>
            {renderColorRow(teamAColor, setTeamAColor)}
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>TEAM B</Text>
            <TextInput style={styles.input} placeholder="Team B" placeholderTextColor="#666" value={teamB} onChangeText={setTeamB} />
            <Text style={styles.subLabel}>Logo</Text>
            {renderLogoControl('B')}
            <Text style={styles.subLabel}>Colour</Text>
            {renderColorRow(teamBColor, setTeamBColor)}
          </View>
        </View>

        <Text style={styles.label}>SCOREBOARD SKIN</Text>
        <ScoreboardPreview
          scoreboardId={scoreboardId}
          teamA={teamA}
          teamB={teamB}
          width={340}
          style={styles.preview}
        />
        <View style={styles.chipRow}>
          {TEMPLATES.map(t => (
            <TouchableOpacity
              key={t.id}
              style={[styles.chip, scoreboardId === t.id && {backgroundColor: t.accent, borderColor: t.accent}]}
              onPress={() => setScoreboardId(t.id)}>
              <Text style={[styles.chipText, scoreboardId === t.id && styles.chipTextActive]}>{t.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>GOLDEN POINT</Text>
        <View style={styles.chipRow}>
          <TouchableOpacity style={[styles.chip, !goldenPoint && styles.chipActive]} onPress={() => setGoldenPoint(false)}>
            <Text style={[styles.chipText, !goldenPoint && styles.chipTextActive]}>Off (Advantage)</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.chip, goldenPoint && styles.chipActive]} onPress={() => setGoldenPoint(true)}>
            <Text style={[styles.chipText, goldenPoint && styles.chipTextActive]}>On (Sudden Death)</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>SETS TO WIN</Text>
        <View style={styles.chipRow}>
          {SETS_TO_WIN_OPTIONS.map(n => (
            <TouchableOpacity
              key={n}
              style={[styles.chip, setsToWin === n && styles.chipActive]}
              onPress={() => setSetsToWin(n)}>
              <Text style={[styles.chipText, setsToWin === n && styles.chipTextActive]}>
                Best of {n * 2 - 1}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Stream preset — optional; when set, it pre-fills StreamSetup */}
        <Text style={styles.label}>STREAM PRESET (OPTIONAL)</Text>
        <Text style={styles.helperText}>
          Picking these here means starting from this template jumps you straight into
          your usual platform and quality. Stream keys stay in the device Keychain.
        </Text>
        <Text style={styles.subLabel}>Platform</Text>
        <View style={styles.chipRow}>
          <TouchableOpacity
            style={[styles.chip, streamPlatform == null && styles.chipActive]}
            onPress={() => setStreamPlatform(null)}>
            <Text style={[styles.chipText, streamPlatform == null && styles.chipTextActive]}>None</Text>
          </TouchableOpacity>
          {PLATFORMS.map(p => (
            <TouchableOpacity
              key={p.id}
              style={[
                styles.chip,
                streamPlatform === p.id && {backgroundColor: p.color, borderColor: p.color},
              ]}
              onPress={() => setStreamPlatform(p.id)}>
              <Text style={[styles.chipText, streamPlatform === p.id && styles.chipTextActive]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {streamPlatform ? (
          <>
            <Text style={styles.subLabel}>Channel handle</Text>
            <TextInput
              style={styles.input}
              placeholder="@your-channel"
              placeholderTextColor="#666"
              value={streamHandle}
              onChangeText={setStreamHandle}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </>
        ) : null}

        <Text style={styles.subLabel}>Resolution</Text>
        <View style={styles.chipRow}>
          <TouchableOpacity
            style={[styles.chip, resolutionLabel == null && styles.chipActive]}
            onPress={() => setResolutionLabel(null)}>
            <Text style={[styles.chipText, resolutionLabel == null && styles.chipTextActive]}>None</Text>
          </TouchableOpacity>
          {RESOLUTION_OPTIONS.map(r => (
            <TouchableOpacity
              key={r.label}
              style={[styles.chip, resolutionLabel === r.label && styles.chipActive]}
              onPress={() => setResolutionLabel(r.label)}>
              <Text style={[styles.chipText, resolutionLabel === r.label && styles.chipTextActive]}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.subLabel}>Bitrate</Text>
        <View style={styles.chipRow}>
          <TouchableOpacity
            style={[styles.chip, bitrate == null && styles.chipActive]}
            onPress={() => setBitrate(null)}>
            <Text style={[styles.chipText, bitrate == null && styles.chipTextActive]}>None</Text>
          </TouchableOpacity>
          {BITRATE_OPTIONS.map(b => (
            <TouchableOpacity
              key={b.value}
              style={[styles.chip, bitrate === b.value && styles.chipActive]}
              onPress={() => setBitrate(b.value)}>
              <Text style={[styles.chipText, bitrate === b.value && styles.chipTextActive]}>
                {b.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0A0A0A'},
  center: {justifyContent: 'center', alignItems: 'center'},
  content: {padding: 20, paddingBottom: 40},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24},
  cancel: {color: '#888', fontSize: 14},
  save: {color: '#D32F2F', fontSize: 14, fontWeight: '800', letterSpacing: 1},
  title: {color: '#fff', fontSize: 17, fontWeight: '700'},
  label: {color: '#888', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginBottom: 8, marginTop: 14},
  subLabel: {color: '#777', fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginTop: 10, marginBottom: 6},
  helperText: {color: '#666', fontSize: 11, marginBottom: 4, lineHeight: 16},
  input: {backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#333', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, color: '#fff', fontSize: 14},
  row: {flexDirection: 'row', gap: 12},
  col: {flex: 1},
  preview: {marginBottom: 10},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6, borderWidth: 1, borderColor: '#333', backgroundColor: '#111'},
  chipActive: {backgroundColor: '#1565C0', borderColor: '#1565C0'},
  chipText: {color: '#aaa', fontSize: 13, fontWeight: '600'},
  chipTextActive: {color: '#fff'},
  logoRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  logoPreview: {
    width: 56, height: 56, borderRadius: 8, backgroundColor: '#1A1A1A',
    borderWidth: 1, borderColor: '#333', justifyContent: 'center', alignItems: 'center',
    overflow: 'hidden',
  },
  logoImage: {width: '100%', height: '100%', resizeMode: 'contain'},
  logoPlaceholder: {color: '#555', fontSize: 10},
  logoBtn: {
    backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#333',
    paddingVertical: 8, paddingHorizontal: 10, borderRadius: 6, alignItems: 'center',
  },
  logoBtnGhost: {backgroundColor: 'transparent'},
  logoBtnText: {color: '#ddd', fontSize: 12, fontWeight: '600'},
  swatchRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  swatch: {
    width: 28, height: 28, borderRadius: 14,
    borderWidth: 2, borderColor: '#333',
  },
  swatchEmpty: {
    backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center',
  },
  swatchSlash: {color: '#666', fontSize: 14},
  swatchSelected: {borderColor: '#fff'},
});
