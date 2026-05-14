import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {getTemplate as getScoreboardTemplate, DEFAULT_TEMPLATE_ID} from '../components/scoreboards';
import {listTemplates, deleteTemplate, subscribeTemplates} from '../data/templates';

export default function TemplatesScreen({navigation}) {
  const insets = useSafeAreaInsets();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const items = await listTemplates();
      setTemplates(items);
    } catch (e) {
      Alert.alert('Load failed', e?.message || 'Could not load templates.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload every time the screen focuses (after editor pushes new entries).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Realtime sync (FR-DA-05) — picks up changes made on another device.
  useEffect(() => {
    const unsubscribe = subscribeTemplates(setTemplates);
    return unsubscribe;
  }, []);

  const handleUseTemplate = useCallback(
    t => {
      navigation.navigate('StreamSetup', {
        templateId: t.scoreboardId,
        prefill: {
          name: t.name,
          teamA: t.teamA,
          teamB: t.teamB,
          goldenPoint: t.goldenPoint,
          setsToWin: t.setsToWin,
          sourceTemplateId: t.id,
          teamALogoUrl: t.teamALogoUrl,
          teamBLogoUrl: t.teamBLogoUrl,
          teamAColor: t.teamAColor,
          teamBColor: t.teamBColor,
          streamPlatform: t.streamPlatform,
          streamHandle: t.streamHandle,
          videoWidth: t.videoWidth,
          videoHeight: t.videoHeight,
          videoFps: t.videoFps,
          videoBitrate: t.videoBitrate,
        },
      });
    },
    [navigation],
  );

  const handleQuickStart = useCallback(() => {
    navigation.navigate('StreamSetup', {templateId: DEFAULT_TEMPLATE_ID});
  }, [navigation]);

  const handleEdit = useCallback(
    t => {
      navigation.navigate('TemplateEditor', {templateId: t.id});
    },
    [navigation],
  );

  const handleDelete = useCallback(
    t => {
      Alert.alert('Delete template', `Delete "${t.name}"?`, [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTemplate(t.id);
              setTemplates(prev => prev.filter(x => x.id !== t.id));
            } catch (e) {
              Alert.alert('Delete failed', e?.message || 'Could not delete template.');
            }
          },
        },
      ]);
    },
    [],
  );

  return (
    <View style={[styles.root, {paddingLeft: insets.left, paddingRight: insets.right}]}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Text style={styles.title}>Match Templates</Text>
          <Text style={styles.subtitle}>Saved presets — tap to start, edit, or delete.</Text>
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.navigate('MatchHistory')}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
          <Text style={styles.historyIcon}>⏱</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.navigate('TemplateEditor')}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
          <Text style={styles.iconBtnText}>+</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.navigate('Settings')}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
          <Text style={styles.gearIcon}>⚙</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#D32F2F" />
        </View>
      ) : templates.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No templates yet</Text>
          <Text style={styles.emptySubtitle}>
            Create a preset (team names, scoring config, scoreboard skin) so you can jump straight
            to a stream next time.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('TemplateEditor')}>
            <Text style={styles.primaryBtnText}>+ NEW TEMPLATE</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={handleQuickStart}>
            <Text style={styles.secondaryBtnText}>Or quick start without a template</Text>
          </TouchableOpacity>
        </View>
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
              tintColor="#D32F2F"
            />
          }>
          {templates.map(t => {
            const skin = getScoreboardTemplate(t.scoreboardId);
            const accent = skin?.accent || '#888';
            return (
              <View key={t.id} style={[styles.card, {borderColor: accent}]}>
                <TouchableOpacity style={styles.cardBody} onPress={() => handleUseTemplate(t)}>
                  <View style={styles.cardHeader}>
                    <View style={[styles.dot, {backgroundColor: accent}]} />
                    <Text style={styles.cardName} numberOfLines={1}>{t.name}</Text>
                  </View>
                  <View style={styles.teamsRow}>
                    {t.teamALogoUrl ? (
                      <Image source={{uri: t.teamALogoUrl}} style={styles.logoThumb} />
                    ) : t.teamAColor ? (
                      <View style={[styles.logoThumb, {backgroundColor: t.teamAColor}]} />
                    ) : null}
                    <Text style={styles.cardMeta} numberOfLines={1}>
                      {(t.teamA || 'Team A')} vs {(t.teamB || 'Team B')}
                    </Text>
                    {t.teamBLogoUrl ? (
                      <Image source={{uri: t.teamBLogoUrl}} style={styles.logoThumb} />
                    ) : t.teamBColor ? (
                      <View style={[styles.logoThumb, {backgroundColor: t.teamBColor}]} />
                    ) : null}
                  </View>
                  <Text style={styles.cardSub}>
                    {skin?.name || 'Default skin'} · {t.goldenPoint ? 'Golden Point' : 'Advantage'} · Best of {t.setsToWin * 2 - 1}
                    {t.streamPlatform ? ` · ${t.streamPlatform}` : ''}
                  </Text>
                </TouchableOpacity>
                <View style={styles.cardActions}>
                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleEdit(t)}>
                    <Text style={styles.actionText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.deleteBtn]} onPress={() => handleDelete(t)}>
                    <Text style={[styles.actionText, {color: '#ff6b6b'}]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
          <TouchableOpacity style={styles.quickBtn} onPress={handleQuickStart}>
            <Text style={styles.quickBtnText}>Quick start (no template)</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0A0A0A'},
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 12, gap: 8},
  iconBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#161616',
    borderWidth: 1, borderColor: '#262626', justifyContent: 'center', alignItems: 'center',
  },
  iconBtnText: {color: '#fff', fontSize: 22, fontWeight: '300'},
  gearIcon: {color: '#fff', fontSize: 20},
  historyIcon: {color: '#fff', fontSize: 18},
  teamsRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 8},
  logoThumb: {width: 20, height: 20, borderRadius: 4, backgroundColor: '#222'},
  title: {color: '#fff', fontSize: 20, fontWeight: '700'},
  subtitle: {color: '#888', fontSize: 13, marginTop: 4},
  center: {flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40},
  emptyTitle: {color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8},
  emptySubtitle: {color: '#888', fontSize: 13, textAlign: 'center', marginBottom: 28, maxWidth: 320},
  primaryBtn: {backgroundColor: '#D32F2F', borderRadius: 10, paddingHorizontal: 28, paddingVertical: 12, marginBottom: 12},
  primaryBtnText: {color: '#fff', fontSize: 13, fontWeight: '800', letterSpacing: 2},
  secondaryBtn: {paddingHorizontal: 12, paddingVertical: 8},
  secondaryBtnText: {color: '#888', fontSize: 12},
  list: {paddingHorizontal: 20, paddingBottom: 40, gap: 12},
  card: {backgroundColor: '#161616', borderRadius: 12, borderWidth: 1, padding: 0, overflow: 'hidden'},
  cardBody: {padding: 16},
  cardHeader: {flexDirection: 'row', alignItems: 'center', marginBottom: 6},
  dot: {width: 10, height: 10, borderRadius: 5, marginRight: 8},
  cardName: {color: '#fff', fontSize: 15, fontWeight: '700', flex: 1},
  cardMeta: {color: '#ccc', fontSize: 13, marginBottom: 4},
  cardSub: {color: '#888', fontSize: 12},
  cardActions: {flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#262626'},
  actionBtn: {flex: 1, paddingVertical: 10, alignItems: 'center'},
  deleteBtn: {borderLeftWidth: 1, borderLeftColor: '#262626'},
  actionText: {color: '#aaa', fontSize: 13, fontWeight: '600'},
  quickBtn: {paddingVertical: 14, alignItems: 'center', marginTop: 8},
  quickBtnText: {color: '#888', fontSize: 12, fontWeight: '600', letterSpacing: 1},
});
