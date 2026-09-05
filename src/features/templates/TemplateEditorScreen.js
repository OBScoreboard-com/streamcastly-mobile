import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
  ImageBackground,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {Switch} from 'react-native';
import {templatesForSport} from '../../components/scoreboards';
import {isImageFlag} from '../../components/scoreboards/FlagMark';
import {SPORT_LIST, getSport, formatControls, formatValue, sampleScoreContext} from '../streaming/scoring';
import {COMMON_OVERLAYS, defaultCommonConfig} from '../../components/overlays';
import {mediaPickerCategory} from '../../components/overlays/catalog';
import {createTemplate, updateTemplate, getTemplate} from './data';
import MediaPickerSheet from '../media/MediaPickerSheet';
import TeamPicker from '../teams/TeamPicker';
import {PLATFORMS, getPlatform, buildRtmpUrl} from '../streaming/platforms';
import PlatformPicker from '../streaming/PlatformPicker';
import StreamConfigSheet from '../streaming/StreamConfigSheet';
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
  FrameRateIcon,
  QualityIcon,
  ColorSwatchRow,
  ChevronRightIcon,
  dialog,
} from '../../components/ui';
import {
  OverlayLibrarySheet,
  OverlayStackCanvas,
  OverlayManager,
  useOverlayStack,
} from '../streaming/overlays';
import CameraPreviewView from '../streaming/CameraPreviewView';
import useStreaming from '../streaming/useStreaming';
import {ensureStreamPermissions} from '../streaming/permissions';
import grassBg from '../../assets/images/padel-court-grass.jpg';
import {getCatalogItem, createOverlayInstance} from '../../components/overlays/catalog';
import {loadStreamKey, saveStreamKey} from '../../utils/secureStorage';
import {getConnection} from '../streaming/connections';
import ScoreboardPreview from '../../components/ScoreboardPreview';
import SportGlyph from '../onboarding/SportGlyph';
import styles from './TemplateEditorScreen.styles';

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
// (The old two-way Advantage/Golden list is gone — point mode is now one of the
// sport-driven controls from scoring/index.formatControls, which also offers
// padel's Star mode.)
// Best of 1/3/5/7 — the web's own padel list (lib/_settings/padel.tsx offers
// [1, 3, 5, 7]); mobile stopped at best-of-5 and could not reach the longest
// format the web can be set to.
const SETS_OPTIONS = [1, 2, 3, 4].map(n => ({label: `Best of ${n * 2 - 1}`, value: n}));
const PLATFORM_PICKER = [
  {label: 'None', value: null},
  ...PLATFORMS.map(p => ({label: p.label, value: p.id})),
];
const RESOLUTION_PICKER = [
  {label: 'None', value: null},
  ...RESOLUTION_OPTIONS.map(r => ({label: r.label, value: r.label})),
];
const BITRATE_PICKER = [{label: 'None', value: null}, ...BITRATE_OPTIONS];
const QUALITY_PICKER = [
  {label: 'Adaptive', value: true, sublabel: 'Drops bitrate automatically on a weak network'},
  {label: 'Constant', value: false, sublabel: 'Holds the target bitrate'},
];
const FPS_PICKER = [
  {label: '30 fps', value: 30, sublabel: 'Smaller upload, best for most streams'},
  {label: '60 fps', value: 60, sublabel: 'Smoother motion, needs more bandwidth'},
];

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
  const [description, setDescription] = useState('');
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
  const [commonImageField, setCommonImageField] = useState(null); // {id, key, category, label}

  const [streamPlatform, setStreamPlatform] = useState(null);
  const [streamHandle, setStreamHandle] = useState('');
  const [resolutionLabel, setResolutionLabel] = useState(null);
  const [bitrate, setBitrate] = useState(null);
  const [fps, setFps] = useState(30);
  const [adaptive, setAdaptive] = useState(true);
  // Destination key for the chosen platform, so the wizard can hand off
  // straight to the camera. Loaded from / saved to the device Keychain.
  const [destKey, setDestKey] = useState('');
  const [destSheetOpen, setDestSheetOpen] = useState(false);

  // Which option-picker sheet is open: 'scoring'|'sets'|'platform'|'resolution'|'bitrate'|null
  const [editorPicker, setEditorPicker] = useState(null);

  // ── New-stream wizard ────────────────────────────────────────────────
  // Creating walks through Basics → Players → Setup → Overlays; editing keeps
  // the single settings scroll below.
  const [step, setStep] = useState(0);
  const wizardSteps = isCommon
    ? [
        {key: 'basics', label: 'Basics'},
        {key: 'setup', label: 'Setup'},
        {key: 'overlays', label: 'Graphics'},
      ]
    : [
        {key: 'basics', label: 'Basics'},
        {key: 'players', label: 'Players'},
        {key: 'setup', label: 'Setup'},
        {key: 'overlays', label: 'Overlays'},
      ];
  const stepKey = wizardSteps[Math.min(step, wizardSteps.length - 1)]?.key;
  const isLastStep = step >= wizardSteps.length - 1;

  // Live camera behind the overlay preview on the final step — same 16:9 stage
  // as the stream hub, so what you compose is what you'll broadcast.
  const {startPreview, stopStream} = useStreaming();
  const [cameraOn, setCameraOn] = useState(false);
  const wantCamera = !isEdit && stepKey === 'overlays';
  useFocusEffect(
    useCallback(() => {
      if (!wantCamera) return undefined;
      let cancelled = false;
      (async () => {
        const {granted} = await ensureStreamPermissions();
        if (cancelled || !granted) return;
        try {
          await startPreview();
          if (!cancelled) setCameraOn(true);
        } catch {
          // Falls back to the court image.
        }
      })();
      return () => {
        cancelled = true;
        setCameraOn(false);
        stopStream();
      };
    }, [wantCamera, startPreview, stopStream]),
  );

  useEffect(() => {
    let cancelled = false;
    if (!streamPlatform) {
      setDestKey('');
      return undefined;
    }
    loadStreamKey(streamPlatform)
      .then(k => { if (!cancelled) setDestKey(k || ''); })
      .catch(() => { if (!cancelled) setDestKey(''); });
    return () => { cancelled = true; };
  }, [streamPlatform]);

  const destPlatform = streamPlatform ? getPlatform(streamPlatform) : null;
  const destConfigured = !!destKey.trim();
  const destSummary = !streamPlatform
    ? 'Choose a platform first'
    : destConfigured
    ? `Stream key ••••${destKey.trim().slice(-4)}`
    : 'Not set up — tap to add your key';

  const {width: winW} = useWindowDimensions();
  const previewW = winW - 64; // screen padding + card padding
  const previewH = Math.round((previewW * 9) / 16);
  const wizardPreviewContext = useMemo(
    () => ({
      // Sample score straight from the sport's own engine, so the preview's
      // score boxes are the ones the live board will actually draw.
      ...sampleScoreContext(sport),
      teamA: teamA || 'Team A',
      teamB: teamB || 'Team B',
      flagA,
      flagB,
      teamAColor,
      teamBColor,
      logoA: teamALogoUrl,
      logoB: teamBLogoUrl,
      seedA,
      seedB,
    }),
    [sport, teamA, teamB, flagA, flagB, teamAColor, teamBColor, teamALogoUrl, teamBLogoUrl, seedA, seedB],
  );

  const goNext = useCallback(() => {
    if (step === 0 && !name.trim()) {
      dialog.alert('Missing name', 'Give your stream a name.');
      return;
    }
    if (isLastStep) {
      handleSaveRef.current();
      return;
    }
    setStep(s => s + 1);
  }, [step, name, isLastStep]);

  const goBack = useCallback(() => {
    if (step === 0) {
      navigation.goBack();
      return;
    }
    setStep(s => s - 1);
  }, [step, navigation]);

  // The template's overlay STACK (scoreboard + lower thirds/sponsors/titles).
  // Loaded and saved here so editing a template no longer wipes overlays added
  // from the stream hub.
  // Overlay STACK via the shared store — same one the stream hub uses, so the
  // wizard gets drag-reorder, per-layer edit and visibility for free.
  const overlayStore = useOverlayStack({initialStack: [], staged: false});
  const {stack: overlays, setStack: setOverlays} = overlayStore;
  const [libraryOpen, setLibraryOpen] = useState(false);
  // Freezes the page scroll while a layer row is being dragged.
  const [layersDragging, setLayersDragging] = useState(false);
  // Sport-driven scoring config owned by the stream hub — carried through the
  // save so the editor's goldenPoint/setsToWin merge into it instead of
  // replacing it.
  const [scoringConfigBase, setScoringConfigBase] = useState({});

  // Sport-driven match-format controls (see scoring/index.formatControls).
  const formatRows = useMemo(
    () =>
      isCommon
        ? []
        : formatControls(sport).map(c => ({
            ...c,
            value: formatValue(sport, scoringConfigBase, c.key),
          })),
    [isCommon, sport, scoringConfigBase],
  );
  const setFormatValue = useCallback((key, value) => {
    setScoringConfigBase(prev => {
      const next = {...prev, [key]: value};
      // Keep the legacy boolean in step: `golden_point` is still a column and
      // still what an older stream reads, so a pointMode change has to mirror.
      if (key === 'pointMode') next.goldenPoint = value === 'golden';
      return next;
    });
    if (key === 'pointMode') setGoldenPoint(value === 'golden');
  }, []);


  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    getTemplate(templateId)
      .then(tpl => {
        if (cancelled || !tpl) return;
        setName(tpl.name);
        setDescription(tpl.description ?? '');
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
        setFps(tpl.videoFps ?? 30);
      })
      .catch(e => dialog.alert('Load failed', e?.message || 'Could not load stream.'))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isEdit, templateId, setOverlays]);

  // Team logos come from the central Media Library (pick existing or upload).
  // Removing only clears this template's reference — the asset stays in the
  // library for reuse (delete it from the Media tab). See MediaPickerSheet.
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

  // Adding from the library: scoreboards swap the board; everything else
  // appends a layer. The first non-board add materialises the stack with the
  // current scoreboard so the board always renders on stream.
  // Counterpart to addOverlayFromLibrary, for the library's Add/Remove toggle.
  // The library withholds Remove on the last scoreboard, so this only ever
  // clears non-board layers or a board that has a sibling.
  const removeOverlayFromLibrary = useCallback(
    id => setOverlays(prev => prev.filter(o => o.catalogId !== id)),
    [setOverlays],
  );

  const addOverlayFromLibrary = useCallback(
    id => {
      const item = getCatalogItem(id);
      if (!item) return;

      if (item.category === 'scoreboard') {
        setScoreboardId(id);
        setOverlays(prev => {
          const existing = prev.find(o => o.category === 'scoreboard');
          // Swap the board when the stack already has one; otherwise CREATE it
          // — a new stream starts with an empty stack, so mapping alone left
          // nothing to show (the bug: picking a board added no layer).
          if (existing) {
            return prev.map(o => (o.category === 'scoreboard' ? {...o, catalogId: id} : o));
          }
          const inst = createOverlayInstance(id);
          return inst ? [inst, ...prev] : prev;
        });
        return;
      }

      setOverlays(prev => {
        const inst = createOverlayInstance(id);
        if (!inst) return prev;
        if (prev.length) return [...prev, inst];
        // First layer on a fresh stream: seed the scoreboard beneath it so the
        // board still renders on stream.
        const sb = createOverlayInstance(scoreboardId);
        return sb ? [sb, inst] : [inst];
      });
    },
    [scoreboardId, setOverlays],
  );

  // Resolves a ready-to-broadcast param bundle when the stream's platform has
  // a key saved in the Keychain; returns null when the setup step is needed
  // (no platform, OAuth-only destination, or no stored key).
  const buildDirectStreamParams = useCallback(async created => {
    const platformId = created.streamPlatform;
    if (!platformId) return null;
    const platformMeta = getPlatform(platformId);
    if (!platformMeta?.persistKey) return null;

    // Only an ACTIVE OAuth connection needs the setup step (it mints a
    // broadcast through the platform API). A platform that merely *supports*
    // OAuth is still fine to go direct when a manual key is saved.
    if (platformMeta.oauth) {
      try {
        if (await getConnection(platformId)) return null;
      } catch {
        return null;
      }
    }

    let key = null;
    try {
      key = await loadStreamKey(platformId);
    } catch {
      return null;
    }
    if (!key) return null;

    const rtmpUrl = buildRtmpUrl(platformId, key);
    if (!rtmpUrl) return null;

    const width = created.videoWidth ?? 1280;
    const height = created.videoHeight ?? 720;
    const handle = (created.streamHandle || '').trim();
    const scoreboard = created.scoreboardId ?? getSport(created.sport).defaultScoreboardId;

    return {
      rtmpUrl,
      watchUrl: handle && platformMeta.buildWatchUrl ? platformMeta.buildWatchUrl(handle) : null,
      streamConfig: {
        width,
        height,
        fps: created.videoFps ?? 30,
        bitrate: created.videoBitrate ?? 2500000,
        adaptive,
        audioSampleRate: 44100,
        audioBitrate: 128000,
        secondaryUrls: [],
      },
      teamA: created.teamA?.trim() || 'TEAM A',
      teamB: created.teamB?.trim() || 'TEAM B',
      sport: created.sport,
      streamType: 'sports',
      platform: platformId,
      goldenPoint: created.goldenPoint,
      setsToWin: created.setsToWin,
      sourceTemplateId: created.id,
      teamALogoUrl: created.teamALogoUrl ?? null,
      teamBLogoUrl: created.teamBLogoUrl ?? null,
      teamAColor: created.teamAColor ?? null,
      teamBColor: created.teamBColor ?? null,
      flagA: created.flagA ?? null,
      flagB: created.flagB ?? null,
      seedA: created.seedA ?? null,
      seedB: created.seedB ?? null,
      sponsors: created.sponsorLogos ?? [],
      scoreboardId: scoreboard,
      templateId: scoreboard,
      overlayPosition: created.overlayPosition || 'bottom-left',
      overlays: created.overlays ?? null,
      scoringConfig: created.scoringConfig ?? null,
    };
  }, [adaptive]);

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
        description: description.trim() || null,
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
        commonConfig: isCommon ? commonConfig : {},
        streamPlatform: streamPlatform ?? null,
        streamHandle: streamHandle.trim() || null,
        videoWidth: resolution?.width ?? null,
        videoHeight: resolution?.height ?? null,
        videoFps: resolution ? fps : null,
        videoBitrate: bitrate ?? null,
      };
      if (isEdit) {
        await updateTemplate(templateId, payload);
        navigation.goBack();
        return;
      }
      // Creating drops the user straight into their new stream (replace, so
      // Back returns to Home rather than re-opening the wizard).
      const created = await createTemplate(payload);
      if (isCommon) {
        navigation.replace('CommonOverlays', {
          streamType: 'common',
          sourceTemplateId: created.id,
          prefill: {
            name: created.name,
            commonConfig: created.commonConfig,
            streamPlatform: created.streamPlatform,
            streamHandle: created.streamHandle,
            videoWidth: created.videoWidth,
            videoHeight: created.videoHeight,
            videoFps: created.videoFps,
            videoBitrate: created.videoBitrate,
          },
        });
      } else {
        // Everything needed to broadcast was collected here, so if the chosen
        // platform already has a saved key we can resolve the ingest URL and
        // drop the user straight onto the camera. OAuth destinations (which
        // create a broadcast) and missing keys still go via the setup step.
        const direct = await buildDirectStreamParams(created);
        if (direct) {
          navigation.replace('Stream', direct);
          return;
        }
        navigation.replace('StreamSetup', {
          streamType: 'sports',
          sport: created.sport,
          prefill: {
            name: created.name,
            sport: created.sport,
            sourceTemplateId: created.id,
            scoreboardId: created.scoreboardId,
            overlays: created.overlays,
            scoringConfig: created.scoringConfig,
            goldenPoint: created.goldenPoint,
            setsToWin: created.setsToWin,
            teamA: created.teamA,
            teamB: created.teamB,
            teamALogoUrl: created.teamALogoUrl,
            teamBLogoUrl: created.teamBLogoUrl,
            teamAColor: created.teamAColor,
            teamBColor: created.teamBColor,
            flagA: created.flagA,
            flagB: created.flagB,
            seedA: created.seedA,
            seedB: created.seedB,
            streamPlatform: created.streamPlatform,
            streamHandle: created.streamHandle,
            videoWidth: created.videoWidth,
            videoHeight: created.videoHeight,
            videoFps: created.videoFps,
            videoBitrate: created.videoBitrate,
          },
        });
      }
    } catch (e) {
      dialog.alert('Save failed', e?.message || 'Could not save stream.');
    } finally {
      setBusy(false);
    }
  }, [
    isEdit, templateId, name, description, streamType, sport, isCommon, teamA, teamB, scoreboardId,
    goldenPoint, setsToWin, flagA, flagB, seedA, seedB, commonConfig,
    teamALogoUrl, teamBLogoUrl, teamAColor, teamBColor,
    streamPlatform, streamHandle, resolutionLabel, bitrate, fps, overlays, scoringConfigBase,
    buildDirectStreamParams,
    navigation,
  ]);

  // All pickers/sheets, shared by the wizard and the settings screen.
  const renderEditorSheets = () => (
    <>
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
      {formatRows.map(c => (
        <OptionPickerSheet
          key={c.key}
          visible={editorPicker === `fmt:${c.key}`}
          title={c.label}
          options={c.options}
          selectedValue={c.value}
          onSelect={v => {
            setFormatValue(c.key, v);
            setEditorPicker(null);
          }}
          onClose={() => setEditorPicker(null)}
        />
      ))}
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
      <StreamConfigSheet
        visible={destSheetOpen}
        platform={destPlatform}
        initial={{value: destKey, handle: streamHandle}}
        onCancel={() => setDestSheetOpen(false)}
        onSave={draft => {
          const v = String(draft.value || '').trim();
          setDestKey(v);
          if (destPlatform?.persistKey && v) saveStreamKey(streamPlatform, v).catch(() => {});
          if (draft.handle !== undefined) setStreamHandle(String(draft.handle || '').trim());
          setDestSheetOpen(false);
        }}
      />
      <OptionPickerSheet
        visible={editorPicker === 'quality'}
        title="Video quality"
        options={QUALITY_PICKER}
        selectedValue={adaptive}
        onSelect={v => {
          setAdaptive(v);
          setEditorPicker(null);
        }}
        onClose={() => setEditorPicker(null)}
      />
      <OptionPickerSheet
        visible={editorPicker === 'fps'}
        title="Frame rate"
        options={FPS_PICKER}
        selectedValue={fps}
        onSelect={v => {
          setFps(v);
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
        visible={flagPicker !== null}
        onClose={() => setFlagPicker(null)}
        category="flag"
        title={`Team ${flagPicker || ''} Flag`}
        selectedUrl={flagPicker === 'A' ? flagA : flagB}
        onSelect={onPickFlag}
      />

      <MediaPickerSheet
        visible={commonImageField !== null}
        onClose={() => setCommonImageField(null)}
        category={commonImageField ? mediaPickerCategory(commonImageField.category) : undefined}
        title={commonImageField?.label || 'Choose image'}
        selectedUrl={
          commonImageField ? commonConfig[commonImageField.id]?.[commonImageField.key] : null
        }
        onSelect={item => {
          if (commonImageField) setCommonField(commonImageField.id, commonImageField.key, item.url);
        }}
      />

      <OverlayLibrarySheet
        visible={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        sport={sport}
        // Reflect the ACTUAL stack only — a new stream has a default
        // scoreboardId but no layer yet, and marking it "Added" made the
        // library look like everything was already in.
        addedIds={overlays.map(o => o.catalogId)}
        onAdd={addOverlayFromLibrary}
        onRemove={removeOverlayFromLibrary}
      />
    </>
  );

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  // ── New-stream wizard render ─────────────────────────────────────────
  if (!isEdit) {
    return (
      <Screen backdrop>
        <ScreenHeader title="New Stream" onBack={goBack} />

        {/* Step rail */}
        <View style={styles.stepRail}>
          {wizardSteps.map((w, i) => (
            <View key={w.key} style={styles.stepRailItem}>
              <View
                style={[
                  styles.stepDot,
                  {backgroundColor: i <= step ? t.accent : t.surfaceMuted, borderColor: t.hairline},
                ]}>
                {i < step ? (
                  <CheckIcon size={12} color={t.accentOn} strokeWidth={3} />
                ) : (
                  <Text style={[styles.stepDotText, {color: i === step ? t.accentOn : t.textFaint}]}>
                    {i + 1}
                  </Text>
                )}
              </View>
              <Text
                style={[styles.stepDotLabel, {color: i === step ? t.text : t.textFaint}]}
                numberOfLines={1}>
                {w.label}
              </Text>
              {i < wizardSteps.length - 1 ? (
                <View style={[styles.stepConnector, {backgroundColor: i < step ? t.accent : t.hairline}]} />
              ) : null}
            </View>
          ))}
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!layersDragging}>

          {/* 1 — Basics: name + what kind of stream */}
          {stepKey === 'basics' ? (
            <>
              <Reveal>
                <Card style={styles.basicsCard}>
                  <View>
                    <SectionLabel>STREAM NAME</SectionLabel>
                    <TextField
                      placeholder="e.g. Tuesday Club Match"
                      value={name}
                      onChangeText={setName}
                      autoCapitalize="words"
                    />
                  </View>
                  <View>
                    <SectionLabel>DESCRIPTION (OPTIONAL)</SectionLabel>
                    <TextField
                      placeholder="What's this stream for?"
                      value={description}
                      onChangeText={setDescription}
                    />
                  </View>
                </Card>
              </Reveal>

              <Reveal delay={60}>
                <Card style={styles.basicsCard}>
                  <View>
                    <SectionLabel>STREAM TYPE</SectionLabel>
                    <View style={styles.typeRow}>
                      <TypeCard
                        t={t}
                        icon={<TrophyIcon size={22} color={!isCommon ? t.accent : t.textSubtle} />}
                        title="Sport"
                        sub="Live scoreboard, teams and scoring"
                        active={!isCommon}
                        onPress={() => setStreamType('sports')}
                      />
                      <TypeCard
                        t={t}
                        icon={<LayersIcon size={22} color={isCommon ? t.accent : t.textSubtle} />}
                        title="Common"
                        sub="Broadcast graphics only"
                        active={isCommon}
                        onPress={() => setStreamType('common')}
                      />
                    </View>
                  </View>

                  {!isCommon ? (
                    <View>
                      <SectionLabel>SPORT</SectionLabel>
                      <View style={styles.sportGrid}>
                        {SPORT_LIST.map(sp => {
                          const on = sport === sp.id;
                          return (
                            <TouchableOpacity
                              key={sp.id}
                              activeOpacity={0.85}
                              accessibilityRole="button"
                              accessibilityState={{selected: on}}
                              onPress={() => changeSport(sp.id)}
                              style={[
                                styles.sportTile,
                                {
                                  backgroundColor: on ? t.glowSoft : t.surfaceMuted,
                                  borderColor: on ? t.accent : t.border,
                                },
                              ]}>
                              <SportGlyph
                                sport={sp.id}
                                size={26}
                                color={on ? t.accent : t.textSubtle}
                              />
                              <Text
                                style={[styles.sportTileText, {color: on ? t.text : t.textMuted}]}
                                numberOfLines={1}>
                                {sp.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                </Card>
              </Reveal>
            </>
          ) : null}

          {/* 2 — Players (sport only) */}
          {stepKey === 'players' ? (
            <Reveal>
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
          ) : null}

          {/* 3 — Setup: preset (+ scoring for sport streams) */}
          {stepKey === 'setup' ? (
            <>
              {!isCommon ? (
                <Reveal>
                  <Card>
                    <SectionLabel>MATCH FORMAT</SectionLabel>
                    <ListRow
                      icon={<LayersIcon size={19} color={t.accent} />}
                      label="Match length"
                      value={pickerLabel(SETS_OPTIONS, setsToWin, 'Best of 3')}
                      onPress={() => setEditorPicker('sets')}
                    />
                    {/* The rest come from the sport, mirroring the web's
                        per-sport settings panel: padel gets its three point
                        modes and a tiebreak length, tennis chooses between a
                        tiebreak and an advantage set, the rally sports set
                        their points per game. */}
                    {formatRows.map(c => (
                      <ListRow
                        key={c.key}
                        icon={<TrophyIcon size={19} color={t.accent} />}
                        label={c.label}
                        value={pickerLabel(c.options, c.value, String(c.value ?? ''))}
                        onPress={() => setEditorPicker(`fmt:${c.key}`)}
                      />
                    ))}
                  </Card>
                </Reveal>
              ) : null}

              <Reveal delay={60}>
                <Card style={styles.setupCard}>
                  <View>
                    <SectionLabel>STREAMING PLATFORM</SectionLabel>
                    <HelperText>
                      Where this stream goes by default. Stream keys are entered at go-live and
                      stay in the device Keychain.
                    </HelperText>
                    <PlatformPicker
                      platforms={PLATFORMS}
                      selectedId={streamPlatform}
                      onSelect={setStreamPlatform}
                    />
                  </View>

                  {streamPlatform ? (
                    <View>
                      <SectionLabel>CONNECTION</SectionLabel>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => setDestSheetOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Configure ${destPlatform?.label ?? 'destination'}`}
                        style={[
                          styles.destRow,
                          {backgroundColor: t.surfaceMuted, borderColor: t.hairline},
                        ]}>
                        <View style={styles.destGlyph}>
                          <PlatformGlyph id={streamPlatform} size={24} accent={t.accent} />
                        </View>
                        <View style={styles.destInfo}>
                          <Text style={[styles.destTitle, {color: t.text}]}>
                            {destPlatform?.label}
                          </Text>
                          <Text
                            style={[
                              styles.destStatus,
                              {color: destConfigured ? t.textMuted : t.textSubtle},
                            ]}
                            numberOfLines={1}>
                            {destSummary}
                          </Text>
                        </View>
                        <View style={[styles.destAction, {borderColor: t.hairline}]}>
                          <Text style={[styles.destActionText, {color: t.accent}]}>
                            {destConfigured ? 'Edit' : 'Set up'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </Card>
              </Reveal>

              <Reveal delay={110}>
                <Card style={styles.setupCard}>
                  <View>
                    <SectionLabel>STREAM QUALITY</SectionLabel>
                    <ListRow
                      icon={<ResolutionIcon size={19} color={t.accent} />}
                      label="Resolution"
                      value={resolutionLabel ?? 'Default (720p)'}
                      onPress={() => setEditorPicker('resolution')}
                    />
                    <ListRow
                      icon={<QualityIcon size={19} color={t.accent} />}
                      label="Video quality"
                      value={adaptive ? 'Adaptive' : 'Constant'}
                      onPress={() => setEditorPicker('quality')}
                    />
                    <ListRow
                      icon={<BitrateIcon size={19} color={t.accent} />}
                      label="Bitrate"
                      value={`${adaptive ? 'Max ' : ''}${pickerLabel(BITRATE_PICKER, bitrate, '2.5 Mbps')}`}
                      onPress={() => setEditorPicker('bitrate')}
                    />
                    <ListRow
                      icon={<FrameRateIcon size={19} color={t.accent} />}
                      label="Frame rate"
                      value={`${fps} fps`}
                      onPress={() => setEditorPicker('fps')}
                    />
                  </View>
                </Card>
              </Reveal>
            </>
          ) : null}

          {/* 4 — Overlays with the 16:9 camera stage */}
          {stepKey === 'overlays' ? (
            <Reveal>
              <Card>
                <SectionLabel>{isCommon ? 'BROADCAST GRAPHICS' : 'OVERLAYS'}</SectionLabel>
                <HelperText>
                  This is your broadcast frame — add the graphics you want burned into the stream.
                </HelperText>

                <View style={[styles.wizPreview, {height: previewH, borderColor: t.hairline}]}>
                  {cameraOn ? (
                    <CameraPreviewView style={StyleSheet.absoluteFill} />
                  ) : (
                    <ImageBackground
                      source={grassBg}
                      style={StyleSheet.absoluteFill}
                      imageStyle={styles.wizPreviewImg}
                    />
                  )}
                  {overlays.length ? (
                    <View style={StyleSheet.absoluteFill} pointerEvents="none">
                      <OverlayStackCanvas
                        stack={overlays}
                        context={wizardPreviewContext}
                        width={previewW}
                        fillParent
                      />
                    </View>
                  ) : (
                    <View style={styles.wizPreviewEmpty} pointerEvents="none">
                      <Text style={styles.wizPreviewEmptyText}>No overlays yet</Text>
                    </View>
                  )}
                </View>

                <OverlayManager
                  overlay={overlayStore}
                  sport={sport}
                  onAddPress={() => setLibraryOpen(true)}
                  onDragActiveChange={setLayersDragging}
                />
              </Card>
            </Reveal>
          ) : null}
        </ScrollView>

        {/* Wizard footer */}
        <View style={[styles.footer, styles.wizFooter, {borderTopColor: t.hairline, backgroundColor: t.bg}]}>
          {step > 0 ? (
            <Button variant="secondary" size="lg" label="Back" onPress={goBack} style={styles.wizBack} />
          ) : null}
          <Button
            variant="primary"
            size="lg"
            label={isLastStep ? 'Create Stream' : 'Continue'}
            loading={busy}
            onPress={goNext}
            style={styles.wizNext}
          />
        </View>

        {renderEditorSheets()}
      </Screen>
    );
  }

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
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!layersDragging}>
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

              <OverlayManager
                overlay={overlayStore}
                sport={sport}
                onAddPress={() => setLibraryOpen(true)}
                onDragActiveChange={setLayersDragging}
              />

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

        {/* Player flags/seeds — sports only. */}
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
                    {o.fields.map(f => {
                      if (f.type === 'image') {
                        const url = c[f.key] || '';
                        return (
                          <View key={f.key}>
                            <SectionLabel tone="sub">{f.label}</SectionLabel>
                            <View style={styles.logoRow}>
                              <View style={[styles.logoPreview, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
                                {url ? (
                                  <Image source={{uri: url}} style={styles.logoImage} resizeMode="contain" />
                                ) : (
                                  <Text style={[styles.logoPlaceholder, {color: t.textFaint}]}>None</Text>
                                )}
                              </View>
                              <View style={styles.logoActions}>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  label={url ? 'Replace' : 'Choose'}
                                  onPress={() =>
                                    setCommonImageField({
                                      id: o.id,
                                      key: f.key,
                                      category: f.imageCategory,
                                      label: f.label,
                                    })
                                  }
                                />
                                {url ? (
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    label="Remove"
                                    onPress={() => setCommonField(o.id, f.key, '')}
                                  />
                                ) : null}
                              </View>
                            </View>
                          </View>
                        );
                      }
                      return (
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
                      );
                    })}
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

      {renderEditorSheets()}
    </Screen>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────
// Kept in-file because they're tightly coupled to the parent's state shape
// and aren't useful anywhere else.

// Stream-type choice card: icon + title + one-line explanation. Reads better
// than a bare chip for a decision that changes the rest of the wizard.
function TypeCard({t, icon, title, sub, active, onPress}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{selected: active}}
      onPress={onPress}
      style={[
        styles.typeCard,
        {
          backgroundColor: active ? t.glowSoft : t.surfaceMuted,
          borderColor: active ? t.accent : t.border,
        },
      ]}>
      <View style={styles.typeCardHead}>
        {icon}
        {active ? <CheckIcon size={16} color={t.accent} strokeWidth={3} /> : null}
      </View>
      <Text style={[styles.typeTitle, {color: t.text}]}>{title}</Text>
      <Text style={[styles.typeSub, {color: t.textSubtle}]}>{sub}</Text>
    </TouchableOpacity>
  );
}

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
      <ColorSwatchRow selected={color} onSelect={onColor} />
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

