import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {getTemplate as getScoreboardTemplate} from '../../components/scoreboards';
import {listTemplates, deleteTemplate, subscribeTemplates} from './data';
import {PlatformGlyph} from '../streaming/platformIcons';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  EmptyState,
  Button,
  IconButton,
  Reveal,
  PlusIcon,
  PlayIcon,
  LayersIcon,
  EditIcon,
  TrashIcon,
  dialog,
} from '../../components/ui';
import styles from './TemplatesScreen.styles';

export default function TemplatesScreen({navigation}) {
  const {palette: t} = useTheme();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setTemplates(await listTemplates());
    } catch (e) {
      dialog.alert('Load failed', e?.message || 'Could not load templates.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload every time the screen focuses (after editor pushes new entries).
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Realtime sync (FR-DA-05) — picks up changes made on another device.
  useEffect(() => subscribeTemplates(setTemplates), []);

  const handleUseTemplate = useCallback(
    tpl => {
      navigation.navigate('StreamSetup', {
        prefill: {
          name: tpl.name,
          teamA: tpl.teamA,
          teamB: tpl.teamB,
          goldenPoint: tpl.goldenPoint,
          setsToWin: tpl.setsToWin,
          sourceTemplateId: tpl.id,
          scoreboardId: tpl.scoreboardId,
          overlayPosition: tpl.overlayPosition,
          teamALogoUrl: tpl.teamALogoUrl,
          teamBLogoUrl: tpl.teamBLogoUrl,
          teamAColor: tpl.teamAColor,
          teamBColor: tpl.teamBColor,
          streamPlatform: tpl.streamPlatform,
          streamHandle: tpl.streamHandle,
          videoWidth: tpl.videoWidth,
          videoHeight: tpl.videoHeight,
          videoFps: tpl.videoFps,
          videoBitrate: tpl.videoBitrate,
        },
      });
    },
    [navigation],
  );

  const handleQuickStart = useCallback(
    () => navigation.navigate('StreamSetup', {}),
    [navigation],
  );

  const handleEdit = useCallback(
    tpl => navigation.navigate('TemplateEditor', {templateId: tpl.id}),
    [navigation],
  );

  const handleDelete = useCallback(tpl => {
    dialog.alert('Delete template', `Delete "${tpl.name}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTemplate(tpl.id);
            setTemplates(prev => prev.filter(x => x.id !== tpl.id));
          } catch (e) {
            dialog.alert('Delete failed', e?.message || 'Could not delete template.');
          }
        },
      },
    ]);
  }, []);

  const headerRight = (
    <IconButton
      icon={<PlusIcon color={t.text} />}
      accessibilityLabel="New template"
      onPress={() => navigation.navigate('TemplateEditor')}
    />
  );

  return (
    <Screen backdrop tabBar>
      <ScreenHeader
        align="left"
        title="Match Templates"
        subtitle="Tap a preset to start streaming."
        right={headerRight}
      />

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={t.accent} />
        </View>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<LayersIcon size={40} color={t.accent} strokeWidth={1.75} />}
          title="No templates yet"
          subtitle="Create a preset (team names, scoring config, overlay) so you can jump straight to a stream next time.">
          <Button
            size="lg"
            label="Create your first template"
            onPress={() => navigation.navigate('TemplateEditor')}
          />
          <Button
            variant="secondary"
            size="lg"
            label="Quick start without a template"
            onPress={handleQuickStart}
          />
        </EmptyState>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={t.accent}
            />
          }>
          {templates.map((tpl, i) => {
            const overlay = getScoreboardTemplate(tpl.scoreboardId);
            const accent = overlay?.accent || t.accent;
            const pills = [
              overlay?.name || 'Default overlay',
              tpl.goldenPoint ? 'Golden Point' : 'Advantage',
              `Best of ${tpl.setsToWin * 2 - 1}`,
            ];
            return (
              <Reveal key={tpl.id} delay={Math.min(i, 6) * 55}>
                <Card
                  padded={false}
                  style={[
                    styles.card,
                    {
                      backgroundColor: t.elevated,
                      borderColor: t.hairline,
                      shadowColor: t.shadow,
                    },
                  ]}>
                  <View style={[styles.rail, {backgroundColor: accent}]} />
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.cardBody}
                    onPress={() => handleUseTemplate(tpl)}>
                    <View style={styles.cardHeader}>
                      <Text
                        style={[styles.cardName, {color: t.text}]}
                        numberOfLines={1}>
                        {tpl.name}
                      </Text>
                      {tpl.streamPlatform ? (
                        <View style={styles.headerGlyph}>
                          <PlatformGlyph
                            id={tpl.streamPlatform}
                            size={17}
                            accent={t.accent}
                          />
                        </View>
                      ) : null}
                      <View
                        style={[styles.playPill, {backgroundColor: accent}]}>
                        <PlayIcon size={16} color="#fff" strokeWidth={2.5} />
                      </View>
                    </View>

                    <View style={styles.teamsRow}>
                      {tpl.teamALogoUrl ? (
                        <Image
                          source={{uri: tpl.teamALogoUrl}}
                          style={styles.logoThumb}
                        />
                      ) : tpl.teamAColor ? (
                        <View
                          style={[
                            styles.logoThumb,
                            {backgroundColor: tpl.teamAColor},
                          ]}
                        />
                      ) : null}
                      <Text
                        style={[styles.cardMeta, {color: t.textMuted}]}
                        numberOfLines={1}>
                        {tpl.teamA || 'Team A'}
                      </Text>
                      <Text style={[styles.vs, {color: t.textFaint}]}>VS</Text>
                      <Text
                        style={[styles.cardMeta, {color: t.textMuted}]}
                        numberOfLines={1}>
                        {tpl.teamB || 'Team B'}
                      </Text>
                      {tpl.teamBLogoUrl ? (
                        <Image
                          source={{uri: tpl.teamBLogoUrl}}
                          style={styles.logoThumb}
                        />
                      ) : tpl.teamBColor ? (
                        <View
                          style={[
                            styles.logoThumb,
                            {backgroundColor: tpl.teamBColor},
                          ]}
                        />
                      ) : null}
                    </View>

                    <View style={styles.metaRow}>
                      {pills.map((p, pi) => (
                        <View
                          key={pi}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: t.surfaceMuted,
                              borderColor: t.hairline,
                            },
                          ]}>
                          <Text
                            style={[styles.pillText, {color: t.textSubtle}]}>
                            {p}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </TouchableOpacity>

                  <View
                    style={[styles.cardActions, {borderTopColor: t.hairline}]}>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      activeOpacity={0.7}
                      onPress={() => handleEdit(tpl)}>
                      <EditIcon size={15} color={t.textMuted} />
                      <Text style={[styles.actionText, {color: t.textMuted}]}>
                        Edit
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        styles.deleteBtn,
                        {borderLeftColor: t.hairline},
                      ]}
                      activeOpacity={0.7}
                      onPress={() => handleDelete(tpl)}>
                      <TrashIcon size={15} color={t.danger} />
                      <Text style={[styles.actionText, {color: t.danger}]}>
                        Delete
                      </Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              </Reveal>
            );
          })}
          <Button
            variant="secondary"
            label="Quick start (no template)"
            onPress={handleQuickStart}
            style={styles.quickBtn}
          />
        </ScrollView>
      )}
    </Screen>
  );
}
