import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {getTemplate as getScoreboardTemplate} from '../../components/scoreboards';
import {listTemplates, deleteTemplate, subscribeTemplates} from './data';
import {useTheme} from '../../theme/ThemeContext';
import {Screen, ScreenHeader, Card, EmptyState, Button, IconButton} from '../../components/ui';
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
      Alert.alert('Load failed', e?.message || 'Could not load templates.');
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
    Alert.alert('Delete template', `Delete "${tpl.name}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTemplate(tpl.id);
            setTemplates(prev => prev.filter(x => x.id !== tpl.id));
          } catch (e) {
            Alert.alert('Delete failed', e?.message || 'Could not delete template.');
          }
        },
      },
    ]);
  }, []);

  const headerRight = (
    <>
      <IconButton
        icon="⏱"
        accessibilityLabel="Match history"
        onPress={() => navigation.navigate('MatchHistory')}
      />
      <IconButton
        icon="+"
        accessibilityLabel="New template"
        onPress={() => navigation.navigate('TemplateEditor')}
      />
      <IconButton
        icon="⚙"
        accessibilityLabel="Settings"
        onPress={() => navigation.navigate('Settings')}
      />
    </>
  );

  return (
    <Screen>
      <ScreenHeader
        align="left"
        title="Match Templates"
        subtitle="Tap a preset to start streaming."
        right={headerRight}
      />

      {loading ? (
        <View style={{flex: 1, justifyContent: 'center'}}>
          <ActivityIndicator color={t.accent} />
        </View>
      ) : templates.length === 0 ? (
        <EmptyState
          title="No templates yet"
          subtitle="Create a preset (team names, scoring config, overlay) so you can jump straight to a stream next time.">
          <View style={styles.emptyActions}>
            <Button
              label="+ NEW TEMPLATE"
              onPress={() => navigation.navigate('TemplateEditor')}
            />
            <Button variant="ghost" label="Or quick start without a template" onPress={handleQuickStart} />
          </View>
        </EmptyState>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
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
          {templates.map(tpl => {
            const overlay = getScoreboardTemplate(tpl.scoreboardId);
            const accent = overlay?.accent || '#888';
            return (
              <Card
                key={tpl.id}
                padded={false}
                style={[styles.card, {borderColor: accent}]}>
                <TouchableOpacity
                  style={styles.cardBody}
                  onPress={() => handleUseTemplate(tpl)}>
                  <View style={styles.cardHeader}>
                    <View style={[styles.dot, {backgroundColor: accent}]} />
                    <Text style={[styles.cardName, {color: t.text}]} numberOfLines={1}>
                      {tpl.name}
                    </Text>
                  </View>
                  <View style={styles.teamsRow}>
                    {tpl.teamALogoUrl ? (
                      <Image source={{uri: tpl.teamALogoUrl}} style={styles.logoThumb} />
                    ) : tpl.teamAColor ? (
                      <View
                        style={[styles.logoThumb, {backgroundColor: tpl.teamAColor}]}
                      />
                    ) : null}
                    <Text style={[styles.cardMeta, {color: t.textMuted}]} numberOfLines={1}>
                      {(tpl.teamA || 'Team A')} vs {(tpl.teamB || 'Team B')}
                    </Text>
                    {tpl.teamBLogoUrl ? (
                      <Image source={{uri: tpl.teamBLogoUrl}} style={styles.logoThumb} />
                    ) : tpl.teamBColor ? (
                      <View
                        style={[styles.logoThumb, {backgroundColor: tpl.teamBColor}]}
                      />
                    ) : null}
                  </View>
                  <Text style={[styles.cardSub, {color: t.textSubtle}]}>
                    {overlay?.name || 'Default overlay'} ·{' '}
                    {tpl.goldenPoint ? 'Golden Point' : 'Advantage'} · Best of{' '}
                    {tpl.setsToWin * 2 - 1}
                    {tpl.streamPlatform ? ` · ${tpl.streamPlatform}` : ''}
                  </Text>
                </TouchableOpacity>
                <View style={[styles.cardActions, {borderTopColor: t.border}]}>
                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleEdit(tpl)}>
                    <Text style={[styles.actionText, {color: t.textMuted}]}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.deleteBtn, {borderLeftColor: t.border}]}
                    onPress={() => handleDelete(tpl)}>
                    <Text style={[styles.actionText, {color: t.danger}]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </Card>
            );
          })}
          <TouchableOpacity style={styles.quickBtn} onPress={handleQuickStart}>
            <Text style={[styles.quickBtnText, {color: t.textSubtle}]}>
              Quick start (no template)
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </Screen>
  );
}
