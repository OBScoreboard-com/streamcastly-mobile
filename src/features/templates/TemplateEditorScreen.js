import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {DEFAULT_TEMPLATE_ID} from '../../components/scoreboards';
import {createTemplate, updateTemplate, getTemplate} from './data';
import {uploadLogo, deleteLogo} from './logos';
import TeamPicker from '../teams/TeamPicker';
import {PLATFORMS} from '../streaming/platforms';
import {PlatformGlyph} from '../streaming/platformIcons';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  TextField,
  SectionLabel,
  HelperText,
  Button,
  Reveal,
  ListRow,
  OptionPickerSheet,
  CheckIcon,
  TrophyIcon,
  LayersIcon,
  ResolutionIcon,
  BitrateIcon,
  dialog,
} from '../../components/ui';
import styles from './TemplateEditorScreen.styles';

// Curated swatches — keeps the UI simple without pulling in a full colour
// picker. `null` means "no colour" (fall back to overlay default).
const COLOR_SWATCHES = [
  null,
  '#D32F2F', '#1565C0', '#2E7D32', '#F9A825',
  '#6A1B9A', '#00838F', '#E91E63', '#FFFFFF', '#212121',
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

// Picker option lists (label + value) for the list-row sheets.
const SCORING_OPTIONS = [
  {label: 'Advantage', value: false, sublabel: 'Win by two at deuce'},
  {label: 'Golden Point', value: true, sublabel: 'Sudden death at deuce'},
];
const SETS_OPTIONS = [1, 2, 3].map(n => ({label: `Best of ${n * 2 - 1}`, value: n}));
const PLATFORM_PICKER = [
  {label: 'None', value: null},
  ...PLATFORMS.map(p => ({label: p.label, value: p.id})),
];
const RESOLUTION_PICKER = [
  {label: 'None', value: null},
  ...RESOLUTION_OPTIONS.map(r => ({label: r.label, value: r.label})),
];
const BITRATE_PICKER = [{label: 'None', value: null}, ...BITRATE_OPTIONS];

function pickerLabel(options, value, fallback = 'None') {
  return options.find(o => o.value === value)?.label ?? fallback;
}

export default function TemplateEditorScreen({route, navigation}) {
  const {palette: t} = useTheme();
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

  // Which team column's picker is open ('A' | 'B' | null).
  const [teamPicker, setTeamPicker] = useState(null);
  const [teamALogoUrl, setTeamALogoUrl] = useState(null);
  const [teamBLogoUrl, setTeamBLogoUrl] = useState(null);
  const [teamAColor, setTeamAColor] = useState(null);
  const [teamBColor, setTeamBColor] = useState(null);
  const [uploadingA, setUploadingA] = useState(false);
  const [uploadingB, setUploadingB] = useState(false);

  const [streamPlatform, setStreamPlatform] = useState(null);
  const [streamHandle, setStreamHandle] = useState('');
  const [resolutionLabel, setResolutionLabel] = useState(null);
  const [bitrate, setBitrate] = useState(null);

  // Which option-picker sheet is open: 'scoring'|'sets'|'platform'|'resolution'|'bitrate'|null
  const [editorPicker, setEditorPicker] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    getTemplate(templateId)
      .then(tpl => {
        if (cancelled || !tpl) return;
        setName(tpl.name);
        setTeamA(tpl.teamA);
        setTeamB(tpl.teamB);
        setScoreboardId(tpl.scoreboardId);
        setGoldenPoint(tpl.goldenPoint);
        setSetsToWin(tpl.setsToWin);
        setTeamALogoUrl(tpl.teamALogoUrl);
        setTeamBLogoUrl(tpl.teamBLogoUrl);
        setTeamAColor(tpl.teamAColor);
        setTeamBColor(tpl.teamBColor);
        setStreamPlatform(tpl.streamPlatform);
        setStreamHandle(tpl.streamHandle ?? '');
        const r = RESOLUTION_OPTIONS.find(
          o => o.width === tpl.videoWidth && o.height === tpl.videoHeight,
        );
        setResolutionLabel(r?.label ?? null);
        setBitrate(tpl.videoBitrate ?? null);
      })
      .catch(e => dialog.alert('Load failed', e?.message || 'Could not load template.'))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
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
          // Ask for base64 directly — RN's fetch.blob() is unreliable for
          // local file URIs and the Supabase upload path needs the bytes.
          includeBase64: true,
        });
      } catch (e) {
        dialog.alert('Picker failed', e?.message || 'Could not open photo library.');
        return;
      }
      if (res?.didCancel) return;
      if (res?.errorCode) {
        dialog.alert('Picker error', res.errorMessage || `Photo picker returned: ${res.errorCode}`);
        return;
      }
      const asset = res?.assets?.[0];
      if (!asset?.uri && !asset?.base64) {
        dialog.alert('No image', 'The picker returned no image. Check Photos access in iOS Settings.');
        return;
      }

      setUploading(true);
      try {
        const url = await uploadLogo({base64: asset.base64, uri: asset.uri, type: asset.type});
        setUrl(url);
        if (oldUrl && oldUrl !== url) deleteLogo(oldUrl);
      } catch (e) {
        dialog.alert('Upload failed', e?.message || 'Could not upload logo.');
      } finally {
        setUploading(false);
      }
    },
    [teamALogoUrl, teamBLogoUrl],
  );

  const clearLogo = useCallback(side => {
    const oldUrl = side === 'A' ? teamALogoUrl : teamBLogoUrl;
    (side === 'A' ? setTeamALogoUrl : setTeamBLogoUrl)(null);
    if (oldUrl) deleteLogo(oldUrl);
  }, [teamALogoUrl, teamBLogoUrl]);

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      dialog.alert('Missing name', 'Give your template a name.');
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
      if (isEdit) await updateTemplate(templateId, payload);
      else await createTemplate(payload);
      navigation.goBack();
    } catch (e) {
      dialog.alert('Save failed', e?.message || 'Could not save template.');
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
      <Screen backdrop>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen backdrop>
      <ScreenHeader
        title={isEdit ? 'Edit Template' : 'New Template'}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <Reveal delay={0}>
        <Card>
          <SectionLabel>TEMPLATE NAME</SectionLabel>
          <TextField
            placeholder="e.g. Tuesday Club Match"
            value={name}
            onChangeText={setName}
          />
        </Card>
        </Reveal>

        <Reveal delay={60}>
        <Card style={styles.row}>
          <TeamColumn
            title="TEAM A"
            name={teamA}
            onChangeName={setTeamA}
            logoUrl={teamALogoUrl}
            color={teamAColor}
            uploading={uploadingA}
            onPickLogo={() => pickLogo('A')}
            onClearLogo={() => clearLogo('A')}
            onColor={setTeamAColor}
            onPickTeam={() => setTeamPicker('A')}
          />
          <TeamColumn
            title="TEAM B"
            name={teamB}
            onChangeName={setTeamB}
            logoUrl={teamBLogoUrl}
            color={teamBColor}
            uploading={uploadingB}
            onPickLogo={() => pickLogo('B')}
            onClearLogo={() => clearLogo('B')}
            onColor={setTeamBColor}
            onPickTeam={() => setTeamPicker('B')}
          />
        </Card>
        </Reveal>

        <Reveal delay={120}>
        <Card>
          <SectionLabel>MATCH FORMAT</SectionLabel>
          <ListRow
            icon={<TrophyIcon size={19} color={t.accent} />}
            label="Scoring"
            value={goldenPoint ? 'Golden Point' : 'Advantage'}
            onPress={() => setEditorPicker('scoring')}
          />
          <ListRow
            icon={<LayersIcon size={19} color={t.accent} />}
            label="Match length"
            value={`Best of ${setsToWin * 2 - 1}`}
            onPress={() => setEditorPicker('sets')}
          />
        </Card>
        </Reveal>

        {/* Stream preset — optional; when set, it pre-fills StreamSetup */}
        <Reveal delay={180}>
        <Card>
          <SectionLabel>STREAM PRESET (OPTIONAL)</SectionLabel>
          <HelperText>
            Picking these here means starting from this template jumps you straight into
            your usual platform and quality. Stream keys stay in the device Keychain.
          </HelperText>

          <ListRow
            icon={<PlatformGlyph id={streamPlatform} size={20} accent={t.accent} />}
            label="Platform"
            value={pickerLabel(PLATFORM_PICKER, streamPlatform)}
            onPress={() => setEditorPicker('platform')}
          />

          {streamPlatform ? (
            <>
              <SectionLabel tone="sub">Channel handle</SectionLabel>
              <TextField
                placeholder="@your-channel"
                value={streamHandle}
                onChangeText={setStreamHandle}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </>
          ) : null}

          <ListRow
            icon={<ResolutionIcon size={19} color={t.accent} />}
            label="Resolution"
            value={resolutionLabel ?? 'None'}
            onPress={() => setEditorPicker('resolution')}
          />
          <ListRow
            icon={<BitrateIcon size={19} color={t.accent} />}
            label="Bitrate"
            value={pickerLabel(BITRATE_PICKER, bitrate)}
            onPress={() => setEditorPicker('bitrate')}
          />
        </Card>
        </Reveal>
      </ScrollView>

      {/* Sticky bottom save bar. */}
      <View style={[styles.footer, {borderTopColor: t.hairline, backgroundColor: t.bg}]}>
        <Button
          variant="primary"
          size="lg"
          label={isEdit ? 'Save Changes' : 'Create Template'}
          loading={busy}
          onPress={handleSave}
        />
      </View>

      <OptionPickerSheet
        visible={editorPicker === 'scoring'}
        title="Scoring"
        options={SCORING_OPTIONS}
        selectedValue={!!goldenPoint}
        onSelect={v => {
          setGoldenPoint(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />
      <OptionPickerSheet
        visible={editorPicker === 'sets'}
        title="Match length"
        options={SETS_OPTIONS}
        selectedValue={setsToWin}
        onSelect={v => {
          setSetsToWin(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />
      <OptionPickerSheet
        visible={editorPicker === 'platform'}
        title="Stream platform"
        options={PLATFORM_PICKER.map(o => ({
          ...o,
          icon: <PlatformGlyph id={o.value} size={20} accent={t.accent} />,
        }))}
        selectedValue={streamPlatform}
        onSelect={v => {
          setStreamPlatform(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />
      <OptionPickerSheet
        visible={editorPicker === 'resolution'}
        title="Resolution"
        options={RESOLUTION_PICKER}
        selectedValue={resolutionLabel}
        onSelect={v => {
          setResolutionLabel(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />
      <OptionPickerSheet
        visible={editorPicker === 'bitrate'}
        title="Bitrate"
        options={BITRATE_PICKER}
        selectedValue={bitrate}
        onSelect={v => {
          setBitrate(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />

      <TeamPicker
        visible={!!teamPicker}
        title={`Select Team ${teamPicker || ''}`}
        onClose={() => setTeamPicker(null)}
        onSelect={team => {
          if (teamPicker === 'A') {
            setTeamA(team.name);
            setTeamALogoUrl(team.crestUrl ?? null);
          } else if (teamPicker === 'B') {
            setTeamB(team.name);
            setTeamBLogoUrl(team.crestUrl ?? null);
          }
          setTeamPicker(null);
        }}
      />
    </Screen>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────
// Kept in-file because they're tightly coupled to the parent's state shape
// and aren't useful anywhere else.

function TeamColumn({title, name, onChangeName, logoUrl, color, uploading, onPickLogo, onClearLogo, onColor, onPickTeam}) {
  return (
    <View style={styles.col}>
      <SectionLabel>{title}</SectionLabel>
      <TextField placeholder={title} value={name} onChangeText={onChangeName} />
      <Button
        variant="secondary"
        size="sm"
        label="Choose team"
        onPress={onPickTeam}
        style={styles.pickTeamBtn}
      />
      <SectionLabel tone="sub">Logo</SectionLabel>
      <LogoControl url={logoUrl} uploading={uploading} onPick={onPickLogo} onClear={onClearLogo} />
      <SectionLabel tone="sub">Colour</SectionLabel>
      <ColorRow selected={color} onSelect={onColor} />
    </View>
  );
}

function LogoControl({url, uploading, onPick, onClear}) {
  const {palette: t} = useTheme();
  return (
    <View style={styles.logoRow}>
      <View style={[styles.logoPreview, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
        {uploading ? (
          <ActivityIndicator color={t.accent} />
        ) : url ? (
          <Image source={{uri: url}} style={styles.logoImage} />
        ) : (
          <Text style={[styles.logoPlaceholder, {color: t.textFaint}]}>No logo</Text>
        )}
      </View>
      <View style={styles.logoActions}>
        <Button
          variant="secondary"
          size="sm"
          label={url ? 'Replace' : 'Upload logo'}
          onPress={onPick}
          disabled={uploading}
        />
        {url ? (
          <Button variant="danger" size="sm" label="Remove" onPress={onClear} disabled={uploading} />
        ) : null}
      </View>
    </View>
  );
}

function ColorRow({selected, onSelect}) {
  const {palette: t} = useTheme();
  return (
    <View style={styles.swatchRow}>
      {COLOR_SWATCHES.map((c, i) => {
        const isSelected = selected === c;
        return (
          <TouchableOpacity
            key={i}
            onPress={() => onSelect(c)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{selected: isSelected}}
            style={[
              styles.swatch,
              {borderColor: t.hairline},
              c ? {backgroundColor: c} : [styles.swatchEmpty, {backgroundColor: t.surfaceMuted}],
              isSelected && {borderColor: t.accent, ...styles.swatchSelected},
            ]}>
            {isSelected && c ? (
              <CheckIcon size={14} color={c === '#FFFFFF' ? '#000' : '#fff'} strokeWidth={3} />
            ) : !c ? (
              <Text style={[styles.swatchSlash, {color: t.textFaint}]}>∅</Text>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
