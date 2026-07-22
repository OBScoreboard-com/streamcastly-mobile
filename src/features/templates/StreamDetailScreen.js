import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  ActivityIndicator,
  ImageBackground,
  useWindowDimensions,
} from 'react-native';
import {getTemplate, updateTemplate} from './data';
import MediaPickerSheet from '../media/MediaPickerSheet';
import TeamPicker from '../teams/TeamPicker';
import {getSport} from '../streaming/scoring';
import {
  useOverlayStack,
  OverlayManager,
  OverlayLibrarySheet,
  OverlayStackCanvas,
} from '../streaming/overlays';
import grassBg from '../../assets/images/padel-court-grass.jpg';
import {useTheme} from '../../theme/ThemeContext';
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
export default function StreamDetailScreen({route, navigation}) {
  const {palette: t} = useTheme();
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
  const [flagA, setFlagA] = useState('');
  const [flagB, setFlagB] = useState('');
  const [flagPicker, setFlagPicker] = useState(null); // 'A' | 'B' | null
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // True while a layer row is being drag-reordered — freezes the page scroll
  // so the drag gesture doesn't fight the ScrollView.
  const [layersDragging, setLayersDragging] = useState(false);

  const overlay = useOverlayStack({initialStack: [], staged: false});
  const {setStack, stack, addOverlay} = overlay;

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
  const {width: winW} = useWindowDimensions();
  const previewW = winW - 40;
  const previewContext = useMemo(
    () => ({
      board: {
        columns: [{a: 6, b: 4}, {a: 3, b: 2, current: true}],
        points: {pointsA: '40', pointsB: '30'},
      },
      display: {pointsA: '40', pointsB: '30'},
      score: {gamesA: 3, gamesB: 2, setsA: 1, setsB: 0, servingTeam: 'A'},
      teamA: teamA || 'Team A',
      teamB: teamB || 'Team B',
      flagA,
      flagB,
      teamAColor: template?.teamAColor || null,
      teamBColor: template?.teamBColor || null,
      logoA,
      logoB,
      sponsors: template?.sponsorLogos || [],
    }),
    [template, teamA, teamB, flagA, flagB, logoA, logoB],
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
      flagA: flagA || null,
      flagB: flagB || null,
      // Mirror into the legacy columns so the current live path keeps working.
      goldenPoint: scoring.goldenPoint ?? template?.goldenPoint ?? false,
      setsToWin: scoring.setsToWin ?? template?.setsToWin ?? 2,
      scoreboardId: primaryScoreboardId ?? template?.scoreboardId ?? null,
    }),
    [template, name, description, stack, scoring, primaryScoreboardId, teamA, teamB, logoA, logoB, flagA, flagB],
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
      navigation.navigate('CommonOverlays', {
        streamType: 'common',
        sourceTemplateId: templateId,
        prefill: {name, commonConfig: template.commonConfig},
      });
      return;
    }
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
        teamAColor: template?.teamAColor ?? null,
        teamBColor: template?.teamBColor ?? null,
        flagA: flagA || null,
        flagB: flagB || null,
        seedA: template?.seedA,
        seedB: template?.seedB,
        sponsorLogos: template?.sponsorLogos,
        streamPlatform: template?.streamPlatform,
      },
    });
  }, [save, template, navigation, templateId, name, sport, primaryScoreboardId, stack, scoring, teamA, teamB, logoA, logoB, flagA, flagB]);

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
        <View style={[styles.preview, {borderColor: t.hairline}]}>
          {stack.length ? (
            <ImageBackground source={grassBg} style={styles.previewBg} imageStyle={styles.previewBgImage}>
              <OverlayStackCanvas stack={stack} context={previewContext} width={previewW} fillParent />
            </ImageBackground>
          ) : (
            <Text style={[styles.previewEmpty, {color: t.textSubtle}]}>
              Add an overlay to preview it here.
            </Text>
          )}
          <View style={[styles.previewBadge, styles.sportBadge, {backgroundColor: t.info}]}>
            <Text style={[styles.sportBadgeText, {color: t.accentOn}]}>
              {sportMeta.label?.toUpperCase()}
            </Text>
          </View>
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

        {/* Players — web-style slots: type a one-off name, or pull a team from
            the library (which also lets you create one inline). */}
        <Card style={styles.card}>
          <SectionLabel>PLAYERS</SectionLabel>
          <TeamSlot
            t={t}
            label="TEAM A"
            name={teamA}
            logo={logoA}
            onChangeName={setTeamA}
            onChoose={() => setTeamPicker('A')}
          />
          <TeamSlot
            t={t}
            label="TEAM B"
            name={teamB}
            logo={logoB}
            onChangeName={setTeamB}
            onChoose={() => setTeamPicker('B')}
          />
          <View style={styles.field}>
            <SectionLabel tone="sub">{(teamA || 'Team A') + ' flag'}</SectionLabel>
            <FlagControl flag={flagA} onChoose={() => setFlagPicker('A')} onClear={() => setFlagA('')} />
          </View>
          <View style={styles.field}>
            <SectionLabel tone="sub">{(teamB || 'Team B') + ' flag'}</SectionLabel>
            <FlagControl flag={flagB} onChoose={() => setFlagPicker('B')} onClear={() => setFlagB('')} />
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
                    onPress={() => setScoring(s => ({...s, goldenPoint: false}))}
                  />
                  <Chip
                    label="On (Sudden death)"
                    active={!!scoring.goldenPoint}
                    onPress={() => setScoring(s => ({...s, goldenPoint: true}))}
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
                      onPress={() => setScoring(s => ({...s, setsToWin: n}))}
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
                    onPress={() => setScoring(s => ({...s, tiebreak: true}))}
                  />
                  <Chip
                    label="Play on (2-game lead)"
                    active={scoring.tiebreak === false}
                    onPress={() => setScoring(s => ({...s, tiebreak: false}))}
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
                        onPress={() => setScoring(s => ({...s, tiebreakTo: n}))}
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
                      onPress={() => setScoring(s => ({...s, pointsToWin: n}))}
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
                      onPress={() => setScoring(s => ({...s, gamesToWin: n}))}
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
                onPress={() => setScoring(s => ({...s, initialServer: 'A'}))}
              />
              <Chip
                label={teamB || 'Team B'}
                active={scoring.initialServer === 'B'}
                onPress={() => setScoring(s => ({...s, initialServer: 'B'}))}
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
          <Button
            variant="secondary"
            size="sm"
            label="Stream settings — logos, colours, quality"
            onPress={() => navigation.navigate('TemplateEditor', {templateId})}
          />
        </Card>
      </ScrollView>

      {/* Saves, then hands off to StreamSetup (destination + quality) — the
          broadcast itself starts on the live screen's GO LIVE. Label reflects
          that there's one more step. */}
      <View style={[styles.footer, {borderTopColor: t.hairline, backgroundColor: t.bg}]}>
        <Button
          variant="primary"
          size="lg"
          label="SET UP & GO LIVE"
          onPress={handleGoLive}
          style={styles.footerBtn}
        />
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

// One player/team slot: crest (or initial), an editable name for one-off
// matches, and a Choose button into the team library (create-inline included).
function TeamSlot({t, label, name, logo, onChangeName, onChoose}) {
  return (
    <View style={styles.field}>
      <SectionLabel tone="sub">{label}</SectionLabel>
      <View style={styles.slotRow}>
        {logo ? (
          <Image source={{uri: logo}} style={[styles.slotCrest, {borderColor: t.hairline}]} />
        ) : (
          <View style={[styles.slotCrest, styles.slotCrestEmpty, {backgroundColor: t.glowSoft, borderColor: t.hairline}]}>
            <Text style={[styles.slotInitial, {color: t.accent}]}>
              {(name || '?').trim().charAt(0).toUpperCase() || '?'}
            </Text>
          </View>
        )}
        <TextField
          value={name}
          onChangeText={onChangeName}
          placeholder={label === 'TEAM A' ? 'Player or team A' : 'Player or team B'}
          style={styles.slotField}
          autoCapitalize="words"
          autoCorrect={false}
        />
        <Button variant="secondary" size="sm" label="Choose" onPress={onChoose} />
      </View>
    </View>
  );
}
