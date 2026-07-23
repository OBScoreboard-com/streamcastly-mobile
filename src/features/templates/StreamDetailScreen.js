import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  ActivityIndicator,
  ImageBackground,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getTemplate, updateTemplate } from './data';
import MediaPickerSheet from '../media/MediaPickerSheet';
import TeamPicker from '../teams/TeamPicker';
import CameraPreviewView from '../streaming/CameraPreviewView';
import useStreaming from '../streaming/useStreaming';
import { ensureStreamPermissions } from '../streaming/permissions';
import { getSport } from '../streaming/scoring';
import {
  useOverlayStack,
  OverlayManager,
  OverlayLibrarySheet,
  OverlayStackCanvas,
} from '../streaming/overlays';
import grassBg from '../../assets/images/padel-court-grass.jpg';
import { useTheme } from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  SectionLabel,
  TextField,
  Chip,
  ChipRow,
  Button,
  FlagControl,
  ColorSwatchRow,
  ChevronRightIcon,
  dialog,
} from '../../components/ui';
import styles from './StreamDetailScreen.styles';

// Padel/tennis share tennis-style scoring (golden point + best-of-sets); the
// rally sports are configured by their engine defaults (read-only here for now).
const TENNIS_STYLE_SPORTS = ['padel', 'tennis'];

const SETS_OPTIONS = [1, 2, 3];
const POINTS_OPTIONS = [11, 15, 21];
const GAMES_OPTIONS = [1, 2, 3, 4];

/**
 * Stream Detail hub — the control screen for a single stream/template
 * (docs/streams-redesign.md §4-§6). Hosts the OverlayManager (staged=false,
 * edits are immediate since nothing is live yet), basic match/scoring settings,
 * and a Go Live CTA that hands off to the existing streaming flow.
 */
export default function StreamDetailScreen({ route, navigation }) {
  const { palette: t } = useTheme();
  const templateId = route?.params?.templateId;

  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scoring, setScoring] = useState({});
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [logoA, setLogoA] = useState(null);
  const [logoB, setLogoB] = useState(null);
  const [teamPicker, setTeamPicker] = useState(null); // 'A' | 'B' | null
  const [colorA, setColorA] = useState(null);
  const [colorB, setColorB] = useState(null);
  const [logoPicker, setLogoPicker] = useState(null); // 'A' | 'B' | null
  const [flagA, setFlagA] = useState('');
  const [flagB, setFlagB] = useState('');
  const [flagPicker, setFlagPicker] = useState(null); // 'A' | 'B' | null
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // True while a layer row is being drag-reordered — freezes the page scroll
  // so the drag gesture doesn't fight the ScrollView.
  const [layersDragging, setLayersDragging] = useState(false);

  const overlay = useOverlayStack({ initialStack: [], staged: false });
  const { setStack, stack, addOverlay } = overlay;

  // Live camera behind the overlay stack — the preview reads like the real
  // broadcast frame instead of a stock court photo. Falls back to the court
  // image when permission is denied or the camera can't start.
  const { startPreview, stopStream } = useStreaming();
  const [cameraOn, setCameraOn] = useState(false);
  const leavingToLiveRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      leavingToLiveRef.current = false;
      (async () => {
        const { granted } = await ensureStreamPermissions();
        if (cancelled || !granted) return;
        try {
          await startPreview();
          if (!cancelled) setCameraOn(true);
        } catch {
          // Camera unavailable — the court-image fallback stays.
        }
      })();
      return () => {
        cancelled = true;
        setCameraOn(false);
        // Hand the camera to the live flow instead of tearing it down.
        if (!leavingToLiveRef.current) stopStream();
      };
    }, [startPreview, stopStream]),
  );

  const sport = template?.sport || 'padel';
  const sportMeta = useMemo(() => getSport(sport), [sport]);
  const isTennisStyle = TENNIS_STYLE_SPORTS.includes(sport);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const tpl = await getTemplate(templateId);
        if (cancelled) return;
        setTemplate(tpl);
        setName(tpl.name || '');
        setDescription(tpl.description || '');
        setScoring(tpl.scoringConfig || {});
        setTeamA(tpl.teamA || '');
        setTeamB(tpl.teamB || '');
        setLogoA(tpl.teamALogoUrl || null);
        setLogoB(tpl.teamBLogoUrl || null);
        setColorA(tpl.teamAColor || null);
        setColorB(tpl.teamBColor || null);
        setFlagA(tpl.flagA || '');
        setFlagB(tpl.flagB || '');
        setStack(tpl.overlays || []);
      } catch (e) {
        dialog.alert('Load failed', e?.message || 'Could not load this stream.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [templateId, setStack]);

  // The first scoreboard layer drives the preview + legacy single-overlay path.
  const primaryScoreboardId = useMemo(
    () => stack.find(o => o.category === 'scoreboard')?.catalogId || null,
    [stack],
  );

  const addedIds = useMemo(() => stack.map(o => o.catalogId), [stack]);

  // Preview context: sample score/teams so scoreboard layers render with real-
  // looking values while editing (text overlays read their own fields).
  const { width: winW } = useWindowDimensions();
  const previewW = winW - 40;
  // 16:9 stage — matches the broadcast frame the overlays are composed for.
  const previewH = Math.round(previewW * 9 / 16);
  const previewContext = useMemo(
    () => ({
      board: {
        columns: [{ a: 6, b: 4 }, { a: 3, b: 2, current: true }],
        points: { pointsA: '40', pointsB: '30' },
      },
      display: { pointsA: '40', pointsB: '30' },
      score: { gamesA: 3, gamesB: 2, setsA: 1, setsB: 0, servingTeam: 'A' },
      teamA: teamA || 'Team A',
      teamB: teamB || 'Team B',
      flagA,
      flagB,
      teamAColor: colorA,
      teamBColor: colorB,
      logoA,
      logoB,
      sponsors: template?.sponsorLogos || [],
    }),
    [template, teamA, teamB, flagA, flagB, logoA, logoB, colorA, colorB],
  );

  const onPickFlag = useCallback(
    item => {
      if (flagPicker === 'A') setFlagA(item.url);
      else if (flagPicker === 'B') setFlagB(item.url);
    },
    [flagPicker],
  );

  const buildPatch = useCallback(
    () => ({
      ...template,
      name: name.trim() || template?.name || 'Untitled stream',
      description,
      overlays: stack,
      scoringConfig: scoring,
      teamA: teamA.trim(),
      teamB: teamB.trim(),
      teamALogoUrl: logoA,
      teamBLogoUrl: logoB,
      teamAColor: colorA,
      teamBColor: colorB,
      flagA: flagA || null,
      flagB: flagB || null,
      // Mirror into the legacy columns so the current live path keeps working.
      goldenPoint: scoring.goldenPoint ?? template?.goldenPoint ?? false,
      setsToWin: scoring.setsToWin ?? template?.setsToWin ?? 2,
      scoreboardId: primaryScoreboardId ?? template?.scoreboardId ?? null,
    }),
    [template, name, description, stack, scoring, primaryScoreboardId, teamA, teamB, logoA, logoB, colorA, colorB, flagA, flagB],
  );

  const save = useCallback(async () => {
    if (!template) return;
    setSaving(true);
    try {
      const patch = buildPatch();
      await updateTemplate(templateId, patch);
      setTemplate(patch);
    } catch (e) {
      dialog.alert('Save failed', e?.message || 'Could not save changes.');
      throw e;
    } finally {
      setSaving(false);
    }
  }, [template, buildPatch, templateId]);

  const handleGoLive = useCallback(async () => {
    try {
      await save();
    } catch {
      return; // save surfaced its own error
    }
    if (template?.streamType === 'common') {
      leavingToLiveRef.current = true;
      navigation.navigate('CommonOverlays', {
        streamType: 'common',
        sourceTemplateId: templateId,
        prefill: { name, commonConfig: template.commonConfig },
      });
      return;
    }
    leavingToLiveRef.current = true;
    navigation.navigate('StreamSetup', {
      streamType: 'sports',
      sport,
      prefill: {
        name,
        sport,
        sourceTemplateId: templateId,
        scoreboardId: primaryScoreboardId,
        overlays: stack,
        scoringConfig: scoring,
        goldenPoint: scoring.goldenPoint ?? false,
        setsToWin: scoring.setsToWin ?? 2,
        teamA: teamA.trim(),
        teamB: teamB.trim(),
        teamALogoUrl: logoA,
        teamBLogoUrl: logoB,
        teamAColor: colorA,
        teamBColor: colorB,
        flagA: flagA || null,
        flagB: flagB || null,
        seedA: template?.seedA,
        seedB: template?.seedB,
        sponsorLogos: template?.sponsorLogos,
        streamPlatform: template?.streamPlatform ?? null,
        streamHandle: template?.streamHandle ?? null,
        videoWidth: template?.videoWidth ?? null,
        videoHeight: template?.videoHeight ?? null,
        videoFps: template?.videoFps ?? null,
        videoBitrate: template?.videoBitrate ?? null,
      },
    });
  }, [save, template, navigation, templateId, name, sport, primaryScoreboardId, stack, scoring, teamA, teamB, logoA, logoB, colorA, colorB, flagA, flagB]);

  if (loading) {
    return (
      <Screen backdrop>
        <ScreenHeader title="Stream" onBack={() => navigation.goBack()} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen backdrop>
      <ScreenHeader
        title={name || 'Stream'}
        onBack={() => navigation.goBack()}
        right={
          <Button variant="ghost" size="sm" label="Save" onPress={save} loading={saving} />
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!layersDragging}>
        {/* Preview — the whole overlay stack composited over a court background,
            with the sport badge riding on it (no separate title row needed).
            Re-renders live as overlays are added/edited (staged=false). */}
        <View style={[styles.preview, { height: previewH, borderColor: t.hairline }]}>
          {/* Stage: live camera when available, court photo otherwise. */}
          {cameraOn ? (
            <CameraPreviewView style={StyleSheet.absoluteFill} />
          ) : (
            <ImageBackground
              source={grassBg}
              style={StyleSheet.absoluteFill}
              imageStyle={styles.previewBgImage}
            />
          )}

          {/* Overlay stack composited on top, exactly as it burns into video. */}
          {stack.length ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <OverlayStackCanvas stack={stack} context={previewContext} width={previewW} fillParent />
            </View>
          ) : (
            <View style={styles.previewEmptyWrap} pointerEvents="none">
              <Text style={styles.previewEmpty}>Add an overlay to preview it here.</Text>
            </View>
          )}

          {/* <View style={[styles.previewBadge, styles.sportBadge, {backgroundColor: t.info}]}>
            <Text style={[styles.sportBadgeText, {color: t.accentOn}]}>
              {sportMeta.label?.toUpperCase()}
            </Text>
          </View> */}
          {/* <View style={[styles.previewSourceBadge, cameraOn ? styles.previewSourceLive : null]}>
            <Text style={styles.previewSourceText}>
              {cameraOn ? 'CAMERA' : 'PREVIEW'}
            </Text>
          </View> */}
        </View>

        {/* Overlays — the stack. First card: it's what the preview shows. */}
        <Card style={styles.card}>
          <OverlayManager
            overlay={overlay}
            sport={sport}
            onAddPress={() => setLibraryOpen(true)}
            onDragActiveChange={setLayersDragging}
          />
        </Card>

        {/* Players — name, team from library, logo and colour per side.
            Flags stay in the same card so branding lives in one place. */}
        <Card style={styles.card}>
          <SectionLabel>PLAYERS</SectionLabel>
          <View style={styles.teamRow}>
            <TeamColumn
              t={t}
              title="TEAM A"
              name={teamA}
              onChangeName={setTeamA}
              onPickTeam={() => setTeamPicker('A')}
              logoUrl={logoA}
              onPickLogo={() => setLogoPicker('A')}
              onClearLogo={() => setLogoA(null)}
              color={colorA}
              onColor={setColorA}
              flag={flagA}
              onChooseFlag={() => setFlagPicker('A')}
              onClearFlag={() => setFlagA('')}
            />
            <TeamColumn
              t={t}
              title="TEAM B"
              name={teamB}
              onChangeName={setTeamB}
              onPickTeam={() => setTeamPicker('B')}
              logoUrl={logoB}
              onPickLogo={() => setLogoPicker('B')}
              onClearLogo={() => setLogoB(null)}
              color={colorB}
              onColor={setColorB}
              flag={flagB}
              onChooseFlag={() => setFlagPicker('B')}
              onClearFlag={() => setFlagB('')}
            />
          </View>
        </Card>

        {/* Scoring settings */}
        <Card style={styles.card}>
          <SectionLabel>SCORING</SectionLabel>
          {isTennisStyle ? (
            <>
              <View style={styles.field}>
                <SectionLabel tone="sub">Golden point</SectionLabel>
                <ChipRow>
                  <Chip
                    label="Off (Advantage)"
                    active={!scoring.goldenPoint}
                    onPress={() => setScoring(s => ({ ...s, goldenPoint: false }))}
                  />
                  <Chip
                    label="On (Sudden death)"
                    active={!!scoring.goldenPoint}
                    onPress={() => setScoring(s => ({ ...s, goldenPoint: true }))}
                  />
                </ChipRow>
              </View>
              <View style={styles.field}>
                <SectionLabel tone="sub">Match length</SectionLabel>
                <ChipRow>
                  {SETS_OPTIONS.map(n => (
                    <Chip
                      key={n}
                      label={`Best of ${n * 2 - 1}`}
                      active={(scoring.setsToWin ?? 2) === n}
                      onPress={() => setScoring(s => ({ ...s, setsToWin: n }))}
                    />
                  ))}
                </ChipRow>
              </View>
              <View style={styles.field}>
                <SectionLabel tone="sub">Tiebreak at 6-6</SectionLabel>
                <ChipRow>
                  <Chip
                    label="Tiebreak"
                    active={scoring.tiebreak !== false}
                    onPress={() => setScoring(s => ({ ...s, tiebreak: true }))}
                  />
                  <Chip
                    label="Play on (2-game lead)"
                    active={scoring.tiebreak === false}
                    onPress={() => setScoring(s => ({ ...s, tiebreak: false }))}
                  />
                </ChipRow>
              </View>
              {scoring.tiebreak !== false ? (
                <View style={styles.field}>
                  <SectionLabel tone="sub">Tiebreak points</SectionLabel>
                  <ChipRow>
                    {[7, 10].map(n => (
                      <Chip
                        key={n}
                        label={`To ${n}`}
                        active={(scoring.tiebreakTo ?? 7) === n}
                        onPress={() => setScoring(s => ({ ...s, tiebreakTo: n }))}
                      />
                    ))}
                  </ChipRow>
                </View>
              ) : null}
            </>
          ) : (
            <>
              <View style={styles.field}>
                <SectionLabel tone="sub">Points to win a game</SectionLabel>
                <ChipRow>
                  {POINTS_OPTIONS.map(n => (
                    <Chip
                      key={n}
                      label={String(n)}
                      active={(scoring.pointsToWin ?? sportMeta.config?.pointsToWin) === n}
                      onPress={() => setScoring(s => ({ ...s, pointsToWin: n }))}
                    />
                  ))}
                </ChipRow>
              </View>
              <View style={styles.field}>
                <SectionLabel tone="sub">Match length</SectionLabel>
                <ChipRow>
                  {GAMES_OPTIONS.map(n => (
                    <Chip
                      key={n}
                      label={`Best of ${n * 2 - 1}`}
                      active={(scoring.gamesToWin ?? sportMeta.config?.gamesToWin ?? 2) === n}
                      onPress={() => setScoring(s => ({ ...s, gamesToWin: n }))}
                    />
                  ))}
                </ChipRow>
              </View>
            </>
          )}
          {/* Who serves first — engines derive the whole serve rotation from
              this (table tennis alternates off it), so it applies to every
              sport. Defaults to Team A, the engines' historical behaviour. */}
          <View style={styles.field}>
            <SectionLabel tone="sub">First serve</SectionLabel>
            <ChipRow>
              <Chip
                label={teamA || 'Team A'}
                active={(scoring.initialServer ?? 'A') === 'A'}
                onPress={() => setScoring(s => ({ ...s, initialServer: 'A' }))}
              />
              <Chip
                label={teamB || 'Team B'}
                active={scoring.initialServer === 'B'}
                onPress={() => setScoring(s => ({ ...s, initialServer: 'B' }))}
              />
            </ChipRow>
          </View>
        </Card>

        {/* Details — name is already in the header, so this sits last. */}
        <Card style={styles.card}>
          <View style={styles.field}>
            <SectionLabel>STREAM NAME</SectionLabel>
            <TextField value={name} onChangeText={setName} placeholder="Stream name" />
          </View>
          <View style={styles.field}>
            <SectionLabel>DESCRIPTION</SectionLabel>
            <TextField
              value={description}
              onChangeText={setDescription}
              placeholder="Optional description"
            />
          </View>
          {/* <Button
            variant="secondary"
            size="sm"
            label="Stream settings — logos, colours, quality"
            onPress={() => navigation.navigate('TemplateEditor', { templateId })}
          /> */}
        </Card>
      </ScrollView>

      {/* Saves, then hands off to StreamSetup (destination + quality) — the
          broadcast itself starts on the live screen's GO LIVE. */}
      <View style={[styles.footer, { borderTopColor: t.hairline, backgroundColor: t.bg }]}>
        <Button variant="primary" size="lg" onPress={handleGoLive} style={styles.footerBtn}>
          <View style={styles.footerBtnInner}>
            <Text style={[styles.footerBtnText, { color: t.accentOn }]}>Continue</Text>
            <ChevronRightIcon size={20} color={t.accentOn} strokeWidth={2.6} />
          </View>
        </Button>
      </View>

      <OverlayLibrarySheet
        visible={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        sport={sport}
        addedIds={addedIds}
        // Keep the library open so the user can add several overlays in one go;
        // they dismiss it themselves via Done. The per-tile "Added" pill
        // confirms each add.
        onAdd={id => addOverlay(id)}
      />

      <MediaPickerSheet
        visible={flagPicker !== null}
        onClose={() => setFlagPicker(null)}
        category="flag"
        title={`${flagPicker === 'B' ? teamB || 'Team B' : teamA || 'Team A'} Flag`}
        selectedUrl={flagPicker === 'B' ? flagB : flagA}
        onSelect={onPickFlag}
      />

      <MediaPickerSheet
        visible={logoPicker !== null}
        onClose={() => setLogoPicker(null)}
        category="crest"
        title={`Team ${logoPicker || ''} Logo`}
        selectedUrl={logoPicker === 'B' ? logoB : logoA}
        onSelect={item => {
          if (logoPicker === 'A') setLogoA(item.url);
          else if (logoPicker === 'B') setLogoB(item.url);
        }}
      />

      <TeamPicker
        visible={teamPicker !== null}
        title={`Select Team ${teamPicker || ''}`}
        sport={sport}
        onClose={() => setTeamPicker(null)}
        onSelect={team => {
          if (teamPicker === 'A') {
            setTeamA(team.name);
            setLogoA(team.crestUrl || null);
          } else if (teamPicker === 'B') {
            setTeamB(team.name);
            setLogoB(team.crestUrl || null);
          }
          setTeamPicker(null);
        }}
      />
    </Screen>
  );
}

// One team column: name, pick-from-library, logo, colour and flag — the full
// branding set for that side, mirroring Stream Settings.
function TeamColumn({
  t, title, name, onChangeName, onPickTeam,
  logoUrl, onPickLogo, onClearLogo,
  color, onColor,
  flag, onChooseFlag, onClearFlag,
}) {
  return (
    <View style={styles.teamCol}>
      <SectionLabel>{title}</SectionLabel>
      <TextField
        value={name}
        onChangeText={onChangeName}
        placeholder={title === 'TEAM A' ? 'Player or team A' : 'Player or team B'}
        autoCapitalize="words"
        autoCorrect={false}
      />
      <Button
        variant="secondary"
        size="sm"
        label="Choose team"
        onPress={onPickTeam}
        style={styles.chooseTeamBtn}
      />

      <SectionLabel tone="sub">Logo</SectionLabel>
      <View style={styles.assetRow}>
        <View style={[styles.assetPreview, { backgroundColor: t.surfaceMuted, borderColor: t.hairline }]}>
          {logoUrl ? (
            <Image source={{ uri: logoUrl }} style={styles.assetImage} />
          ) : (
            <Text style={[styles.assetPlaceholder, { color: t.textFaint }]}>No logo</Text>
          )}
        </View>
        <View style={styles.assetActions}>
          <Button
            variant="secondary"
            size="sm"
            label={logoUrl ? 'Replace' : 'Choose'}
            onPress={onPickLogo}
          />
          {logoUrl ? (
            <Button variant="danger" size="sm" label="Remove" onPress={onClearLogo} />
          ) : null}
        </View>
      </View>

      <SectionLabel tone="sub">Colour</SectionLabel>
      <ColorSwatchRow selected={color} onSelect={onColor} />

      <SectionLabel tone="sub">Flag</SectionLabel>
      <FlagControl flag={flag} onChoose={onChooseFlag} onClear={onClearFlag} />
    </View>
  );
}
