import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import {Switch} from 'react-native';
import {templatesForSport} from '../../components/scoreboards';
import {isImageFlag} from '../../components/scoreboards/FlagMark';
import {SPORT_LIST, getSport} from '../streaming/scoring';
import {COMMON_OVERLAYS, defaultCommonConfig} from '../../components/overlays';
import {createTemplate, updateTemplate, getTemplate} from './data';
import MediaPickerSheet from '../media/MediaPickerSheet';
import TeamPicker from '../teams/TeamPicker';
import {PLATFORMS} from '../streaming/platforms';
import {PlatformGlyph} from '../streaming/platformIcons';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  Chip,
  ChipRow,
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
  PaletteIcon,
  ColorPickerSheet,
  isLightColor,
  PlusIcon,
  TrashIcon,
  ChevronRightIcon,
  dialog,
} from '../../components/ui';
import {OverlayLibrarySheet} from '../streaming/overlays';
import {getCatalogItem, createOverlayInstance} from '../../components/overlays/catalog';
import ScoreboardPreview from '../../components/ScoreboardPreview';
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
  const [streamType, setStreamType] = useState('sports');
  const [sport, setSport] = useState('padel');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [scoreboardId, setScoreboardId] = useState(getSport('padel').defaultScoreboardId);
  const [goldenPoint, setGoldenPoint] = useState(false);
  const [setsToWin, setSetsToWin] = useState(2);
  // Sport extras + common-overlay config.
  const [flagA, setFlagA] = useState('');
  const [flagB, setFlagB] = useState('');
  const [seedA, setSeedA] = useState('');
  const [seedB, setSeedB] = useState('');
  const [sponsorLogos, setSponsorLogos] = useState([]);
  const [sponsorPickerOpen, setSponsorPickerOpen] = useState(false);
  const [commonConfig, setCommonConfig] = useState(() => defaultCommonConfig());

  const isCommon = streamType === 'common';
  const scoreboardOptions = templatesForSport(sport).map(s => ({label: s.name, value: s.id}));

  // Which team column's picker is open ('A' | 'B' | null).
  const [teamPicker, setTeamPicker] = useState(null);
  const [teamALogoUrl, setTeamALogoUrl] = useState(null);
  const [teamBLogoUrl, setTeamBLogoUrl] = useState(null);
  const [teamAColor, setTeamAColor] = useState(null);
  const [teamBColor, setTeamBColor] = useState(null);
  const [logoPicker, setLogoPicker] = useState(null); // 'A' | 'B' | null
  const [flagPicker, setFlagPicker] = useState(null); // 'A' | 'B' | null

  const [streamPlatform, setStreamPlatform] = useState(null);
  const [streamHandle, setStreamHandle] = useState('');
  const [resolutionLabel, setResolutionLabel] = useState(null);
  const [bitrate, setBitrate] = useState(null);

  // Which option-picker sheet is open: 'scoring'|'sets'|'platform'|'resolution'|'bitrate'|null
  const [editorPicker, setEditorPicker] = useState(null);

  // The template's overlay STACK (scoreboard + lower thirds/sponsors/titles).
  // Loaded and saved here so editing a template no longer wipes overlays added
  // from the stream hub.
  const [overlays, setOverlays] = useState([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  // Sport-driven scoring config owned by the stream hub — carried through the
  // save so the editor's goldenPoint/setsToWin merge into it instead of
  // replacing it.
  const [scoringConfigBase, setScoringConfigBase] = useState({});

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    getTemplate(templateId)
      .then(tpl => {
        if (cancelled || !tpl) return;
        setName(tpl.name);
        setStreamType(tpl.streamType ?? 'sports');
        setSport(tpl.sport ?? 'padel');
        setTeamA(tpl.teamA);
        setTeamB(tpl.teamB);
        setScoreboardId(tpl.scoreboardId);
        setGoldenPoint(tpl.goldenPoint);
        setSetsToWin(tpl.setsToWin);
        setFlagA(tpl.flagA ?? '');
        setFlagB(tpl.flagB ?? '');
        setSeedA(tpl.seedA ?? '');
        setSeedB(tpl.seedB ?? '');
        setSponsorLogos(Array.isArray(tpl.sponsorLogos) ? tpl.sponsorLogos : []);
        setOverlays(Array.isArray(tpl.overlays) ? tpl.overlays : []);
        setScoringConfigBase(tpl.scoringConfig ?? {});
        if (tpl.commonConfig && Object.keys(tpl.commonConfig).length) {
          setCommonConfig(prev => {
            const base = defaultCommonConfig();
            for (const id of Object.keys(base)) {
              if (tpl.commonConfig[id]) base[id] = {...base[id], ...tpl.commonConfig[id]};
            }
            return base;
          });
        }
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
      .catch(e => dialog.alert('Load failed', e?.message || 'Could not load stream.'))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isEdit, templateId]);

  // Team logos + sponsors now come from the central Media Library (pick existing
  // or upload). Removing only clears this template's reference — the asset stays
  // in the library for reuse (delete it from the Media tab). See MediaPickerSheet.
  const onPickLogo = useCallback(item => {
    if (logoPicker === 'A') setTeamALogoUrl(item.url);
    else if (logoPicker === 'B') setTeamBLogoUrl(item.url);
  }, [logoPicker]);

  const clearLogo = useCallback(side => {
    (side === 'A' ? setTeamALogoUrl : setTeamBLogoUrl)(null);
  }, []);

  const onPickFlag = useCallback(item => {
    if (flagPicker === 'A') setFlagA(item.url);
    else if (flagPicker === 'B') setFlagB(item.url);
  }, [flagPicker]);

  // Changing sport resets the scoreboard to that sport's default (the old one
  // may not be valid for the new sport).
  const changeSport = useCallback(s => {
    setSport(s);
    setScoreboardId(getSport(s).defaultScoreboardId);
  }, []);

  const setCommonField = useCallback((id, key, value) => {
    setCommonConfig(prev => ({...prev, [id]: {...prev[id], [key]: value}}));
  }, []);

  const onPickSponsor = useCallback(item => {
    // Append without duplicates; keep the picker open so several can be added.
    setSponsorLogos(prev => (prev.includes(item.url) ? prev : [...prev, item.url]));
  }, []);

  const removeSponsorLogo = useCallback(url => {
    setSponsorLogos(prev => prev.filter(u => u !== url));
  }, []);

  // Adding from the library: scoreboards swap the board; everything else
  // appends a layer. The first non-board add materialises the stack with the
  // current scoreboard so the board always renders on stream.
  const addOverlayFromLibrary = useCallback(
    id => {
      const item = getCatalogItem(id);
      if (!item) return;
      if (item.category === 'scoreboard') {
        setScoreboardId(id);
        setOverlays(prev => prev.map(o => (o.category === 'scoreboard' ? {...o, catalogId: id} : o)));
        return;
      }
      setOverlays(prev => {
        const inst = createOverlayInstance(id);
        if (!inst) return prev;
        if (prev.length) return [...prev, inst];
        const sb = createOverlayInstance(scoreboardId);
        return sb ? [sb, inst] : [inst];
      });
    },
    [scoreboardId],
  );

  const removeOverlayLayer = useCallback(instanceId => {
    setOverlays(prev => prev.filter(o => o.instanceId !== instanceId));
  }, []);

  const extraOverlays = overlays.filter(o => o.category !== 'scoreboard');

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      dialog.alert('Missing name', 'Give your stream a name.');
      return;
    }
    setBusy(true);
    try {
      const resolution = RESOLUTION_OPTIONS.find(r => r.label === resolutionLabel);
      // Keep the stack's scoreboard layer in lockstep with the picked board.
      let syncedOverlays = isCommon
        ? overlays
        : overlays.map(o => (o.category === 'scoreboard' ? {...o, catalogId: scoreboardId} : o));
      if (!isCommon && syncedOverlays.length && !syncedOverlays.some(o => o.category === 'scoreboard')) {
        const sb = createOverlayInstance(scoreboardId);
        if (sb) syncedOverlays = [sb, ...syncedOverlays];
      }
      const payload = {
        overlays: syncedOverlays,
        scoringConfig: isCommon ? {} : {...scoringConfigBase, goldenPoint, setsToWin},
        name: name.trim(),
        streamType,
        sport: isCommon ? null : sport,
        teamA: teamA.trim(),
        teamB: teamB.trim(),
        scoreboardId: isCommon ? null : scoreboardId,
        goldenPoint,
        setsToWin,
        teamALogoUrl,
        teamBLogoUrl,
        teamAColor,
        teamBColor,
        flagA: isCommon ? null : flagA.trim() || null,
        flagB: isCommon ? null : flagB.trim() || null,
        seedA: isCommon ? null : seedA.trim() || null,
        seedB: isCommon ? null : seedB.trim() || null,
        sponsorLogos: isCommon ? [] : sponsorLogos,
        commonConfig: isCommon ? commonConfig : {},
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
      dialog.alert('Save failed', e?.message || 'Could not save stream.');
    } finally {
      setBusy(false);
    }
  }, [
    isEdit, templateId, name, streamType, sport, isCommon, teamA, teamB, scoreboardId,
    goldenPoint, setsToWin, flagA, flagB, seedA, seedB, sponsorLogos, commonConfig,
    teamALogoUrl, teamBLogoUrl, teamAColor, teamBColor,
    streamPlatform, streamHandle, resolutionLabel, bitrate, overlays, scoringConfigBase,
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
        title={isEdit ? 'Stream Settings' : 'New Stream'}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <Reveal delay={0}>
        <Card>
          <SectionLabel>STREAM NAME</SectionLabel>
          <TextField
            placeholder="e.g. Tuesday Club Match"
            value={name}
            onChangeText={setName}
          />
        </Card>
        </Reveal>

        <Reveal delay={30}>
        <Card>
          <SectionLabel>STREAM TYPE</SectionLabel>
          <ChipRow>
            <Chip label="Sport" active={!isCommon} onPress={() => setStreamType('sports')} />
            <Chip label="Common" active={isCommon} onPress={() => setStreamType('common')} />
          </ChipRow>
          {!isCommon ? (
            <>
              <SectionLabel tone="sub">Sport</SectionLabel>
              <ChipRow>
                {SPORT_LIST.map(s => (
                  <Chip key={s.id} label={s.label} active={sport === s.id} onPress={() => changeSport(s.id)} />
                ))}
              </ChipRow>
              <SectionLabel tone="sub">Overlays</SectionLabel>
              <TouchableOpacity
                onPress={() => setEditorPicker('scoreboard')}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Change scoreboard"
                style={[styles.sbCard, {backgroundColor: t.surfaceMuted, borderColor: t.border}]}>
                <View style={styles.sbThumb} pointerEvents="none">
                  <ScoreboardPreview scoreboardId={scoreboardId} sport={sport} width={230} />
                </View>
                <View style={styles.sbMetaRow}>
                  <View style={styles.sbMetaText}>
                    <Text style={[styles.sbName, {color: t.text}]}>
                      {scoreboardOptions.find(o => o.value === scoreboardId)?.label ?? 'Scoreboard'}
                    </Text>
                    <Text style={[styles.sbSub, {color: t.textSubtle}]}>Scoreboard</Text>
                  </View>
                  <Text style={[styles.sbChange, {color: t.accent}]}>Change</Text>
                  <ChevronRightIcon size={17} color={t.accent} />
                </View>
              </TouchableOpacity>

              {extraOverlays.map(o => {
                const item = getCatalogItem(o.catalogId);
                return (
                  <View
                    key={o.instanceId}
                    style={[styles.layerRow, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
                    <LayersIcon size={17} color={t.accent} />
                    <View style={styles.layerText}>
                      <Text style={[styles.layerName, {color: t.text}]} numberOfLines={1}>
                        {item?.name ?? o.catalogId}
                      </Text>
                      <Text style={[styles.layerCat, {color: t.textSubtle}]}>
                        {(item?.category ?? 'overlay').toUpperCase()}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => removeOverlayLayer(o.instanceId)}
                      accessibilityRole="button"
                      accessibilityLabel="Remove overlay"
                      hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                      <TrashIcon size={17} color={t.danger} />
                    </TouchableOpacity>
                  </View>
                );
              })}

              <TouchableOpacity
                onPress={() => setLibraryOpen(true)}
                activeOpacity={0.85}
                accessibilityRole="button"
                style={[styles.addOverlayBtn, {borderColor: t.accent, backgroundColor: t.glowSoft}]}>
                <PlusIcon size={18} color={t.accent} strokeWidth={2.4} />
                <Text style={[styles.addOverlayText, {color: t.accent}]}>Add Overlay</Text>
              </TouchableOpacity>
              <HelperText>
                Lower thirds, sponsor cards and titles are composited into your stream along with the
                scoreboard.
              </HelperText>
            </>
          ) : (
            <HelperText>Common streams skip teams and scoring — pick the broadcast graphics below.</HelperText>
          )}
        </Card>
        </Reveal>

        {!isCommon && (
        <>
        <Reveal delay={60}>
        <Card style={styles.row}>
          <TeamColumn
            title="TEAM A"
            name={teamA}
            onChangeName={setTeamA}
            logoUrl={teamALogoUrl}
            color={teamAColor}
            onPickLogo={() => setLogoPicker('A')}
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
            onPickLogo={() => setLogoPicker('B')}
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
        </>
        )}

        {/* Player flags/seeds + sponsor logos — sports only. */}
        {!isCommon && (
        <Reveal delay={150}>
        <Card>
          <SectionLabel>PLAYER DETAILS (OPTIONAL)</SectionLabel>
          <View style={styles.row}>
            <View style={styles.col}>
              <SectionLabel tone="sub">A flag</SectionLabel>
              <FlagControl flag={flagA} onChoose={() => setFlagPicker('A')} onClear={() => setFlagA('')} />
              <SectionLabel tone="sub">A seed</SectionLabel>
              <TextField placeholder="1" value={seedA} onChangeText={setSeedA} />
            </View>
            <View style={styles.col}>
              <SectionLabel tone="sub">B flag</SectionLabel>
              <FlagControl flag={flagB} onChoose={() => setFlagPicker('B')} onClear={() => setFlagB('')} />
              <SectionLabel tone="sub">B seed</SectionLabel>
              <TextField placeholder="2" value={seedB} onChangeText={setSeedB} />
            </View>
          </View>

          <SectionLabel tone="sub">Sponsor logos</SectionLabel>
          <HelperText>Shown on the sponsor bar of boards that support it (Padel Premium).</HelperText>
          <View style={styles.sponsorRow}>
            {sponsorLogos.map(url => (
              <TouchableOpacity key={url} onPress={() => removeSponsorLogo(url)} style={[styles.sponsorThumb, {borderColor: t.hairline, backgroundColor: t.surfaceMuted}]}>
                <Image source={{uri: url}} style={styles.sponsorImg} resizeMode="contain" />
              </TouchableOpacity>
            ))}
            <Button variant="secondary" size="sm" label="+ Sponsor" onPress={() => setSponsorPickerOpen(true)} />
          </View>
        </Card>
        </Reveal>
        )}

        {/* Common-overlay configuration — common streams only. */}
        {isCommon && (
        <Reveal delay={90}>
        <View style={styles.commonList}>
          {COMMON_OVERLAYS.map(o => {
            const c = commonConfig[o.id] || {};
            return (
              <Card key={o.id}>
                <View style={styles.commonHeader}>
                  <Text style={[styles.commonName, {color: t.text}]}>{o.name}</Text>
                  <Switch
                    value={!!c.enabled}
                    onValueChange={v => setCommonField(o.id, 'enabled', v)}
                    trackColor={{true: t.accent, false: t.surfaceMuted}}
                  />
                </View>
                {c.enabled ? (
                  <>
                    {o.themes.length ? (
                      <>
                        <SectionLabel tone="sub">Theme</SectionLabel>
                        <ChipRow>
                          {o.themes.map(th => (
                            <Chip key={th} label={th} active={c.theme === th} onPress={() => setCommonField(o.id, 'theme', th)} />
                          ))}
                        </ChipRow>
                      </>
                    ) : null}
                    {o.fields.map(f => (
                      <View key={f.key}>
                        <SectionLabel tone="sub">{f.label}</SectionLabel>
                        <TextField
                          value={String(c[f.key] ?? '')}
                          onChangeText={v => setCommonField(o.id, f.key, f.type === 'number' ? v.replace(/[^0-9]/g, '') : v)}
                          keyboardType={f.type === 'number' ? 'number-pad' : 'default'}
                          multiline={f.type === 'multiline'}
                          style={f.type === 'multiline' ? styles.multiline : null}
                        />
                      </View>
                    ))}
                  </>
                ) : null}
              </Card>
            );
          })}
        </View>
        </Reveal>
        )}

        {/* Stream preset — optional; when set, it pre-fills StreamSetup */}
        <Reveal delay={180}>
        <Card>
          <SectionLabel>STREAM PRESET (OPTIONAL)</SectionLabel>
          <HelperText>
            Picking these here means starting from this stream jumps you straight into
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
          label={isEdit ? 'Save Changes' : 'Create Stream'}
          loading={busy}
          onPress={handleSave}
        />
      </View>

      <OptionPickerSheet
        visible={editorPicker === 'scoreboard'}
        title="Scoreboard"
        options={scoreboardOptions}
        selectedValue={scoreboardId}
        onSelect={v => {
          setScoreboardId(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />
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

      <MediaPickerSheet
        visible={logoPicker !== null}
        onClose={() => setLogoPicker(null)}
        category="crest"
        title={`Team ${logoPicker || ''} Logo`}
        selectedUrl={logoPicker === 'A' ? teamALogoUrl : teamBLogoUrl}
        onSelect={onPickLogo}
      />

      <MediaPickerSheet
        visible={sponsorPickerOpen}
        onClose={() => setSponsorPickerOpen(false)}
        category="sponsor"
        title="Add Sponsors"
        multiple
        selectedUrl={sponsorLogos}
        onSelect={onPickSponsor}
      />

      <MediaPickerSheet
        visible={flagPicker !== null}
        onClose={() => setFlagPicker(null)}
        category="flag"
        title={`Team ${flagPicker || ''} Flag`}
        selectedUrl={flagPicker === 'A' ? flagA : flagB}
        onSelect={onPickFlag}
      />

      <OverlayLibrarySheet
        visible={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        sport={sport}
        addedIds={[scoreboardId, ...overlays.map(o => o.catalogId)]}
        onAdd={addOverlayFromLibrary}
      />
    </Screen>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────
// Kept in-file because they're tightly coupled to the parent's state shape
// and aren't useful anywhere else.

function TeamColumn({title, name, onChangeName, logoUrl, color, onPickLogo, onClearLogo, onColor, onPickTeam}) {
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
      <LogoControl url={logoUrl} onPick={onPickLogo} onClear={onClearLogo} />
      <SectionLabel tone="sub">Colour</SectionLabel>
      <ColorRow selected={color} onSelect={onColor} />
    </View>
  );
}

function LogoControl({url, onPick, onClear}) {
  const {palette: t} = useTheme();
  return (
    <View style={styles.logoRow}>
      <View style={[styles.logoPreview, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
        {url ? (
          <Image source={{uri: url}} style={styles.logoImage} />
        ) : (
          <Text style={[styles.logoPlaceholder, {color: t.textFaint}]}>No logo</Text>
        )}
      </View>
      <View style={styles.logoActions}>
        <Button variant="secondary" size="sm" label={url ? 'Replace' : 'Choose logo'} onPress={onPick} />
        {url ? <Button variant="danger" size="sm" label="Remove" onPress={onClear} /> : null}
      </View>
    </View>
  );
}

// Flag is now picked from the Media Library (category 'flag'). Legacy emoji
// values still render here (and on boards via FlagMark) for backward compat.
function FlagControl({flag, onChoose, onClear}) {
  const {palette: t} = useTheme();
  const isImage = isImageFlag(flag);
  return (
    <View style={styles.logoRow}>
      <View style={[styles.logoPreview, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
        {isImage ? (
          <Image source={{uri: flag}} style={styles.logoImage} resizeMode="contain" />
        ) : flag ? (
          <Text style={styles.flagEmoji}>{flag}</Text>
        ) : (
          <Text style={[styles.logoPlaceholder, {color: t.textFaint}]}>No flag</Text>
        )}
      </View>
      <View style={styles.logoActions}>
        <Button variant="secondary" size="sm" label={flag ? 'Replace' : 'Choose flag'} onPress={onChoose} />
        {flag ? <Button variant="danger" size="sm" label="Remove" onPress={onClear} /> : null}
      </View>
    </View>
  );
}

function ColorRow({selected, onSelect}) {
  const {palette: t} = useTheme();
  const [pickerOpen, setPickerOpen] = useState(false);
  // A colour set via the picker that isn't in the curated set lives on the
  // palette swatch itself, which doubles as the "open picker" button.
  const isCustom = !!selected && !COLOR_SWATCHES.includes(selected);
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
      <TouchableOpacity
        onPress={() => setPickerOpen(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Custom colour"
        accessibilityState={{selected: isCustom}}
        style={[
          styles.swatch,
          isCustom
            ? [{backgroundColor: selected, borderColor: t.accent}, styles.swatchSelected]
            : [styles.swatchEmpty, {backgroundColor: t.surfaceMuted, borderColor: t.borderStrong}],
        ]}>
        {isCustom ? (
          <CheckIcon size={14} color={isLightColor(selected) ? '#000' : '#fff'} strokeWidth={3} />
        ) : (
          <PaletteIcon size={15} color={t.textMuted} />
        )}
      </TouchableOpacity>
      <ColorPickerSheet
        visible={pickerOpen}
        initialColor={selected || t.accent}
        onClose={() => setPickerOpen(false)}
        onConfirm={c => {
          onSelect(c);
          setPickerOpen(false);
        }}
      />
    </View>
  );
}
