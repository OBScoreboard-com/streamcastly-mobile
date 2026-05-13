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
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TEMPLATES, DEFAULT_TEMPLATE_ID} from '../components/scoreboards';
import ScoreboardPreview from '../components/ScoreboardPreview';
import {createTemplate, updateTemplate, getTemplate} from '../data/templates';

const SETS_TO_WIN_OPTIONS = [1, 2, 3];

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
      })
      .catch(e => Alert.alert('Load failed', e?.message || 'Could not load template.'))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, templateId]);

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      Alert.alert('Missing name', 'Give your template a name.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        teamA: teamA.trim(),
        teamB: teamB.trim(),
        scoreboardId,
        goldenPoint,
        setsToWin,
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
  }, [isEdit, templateId, name, teamA, teamB, scoreboardId, goldenPoint, setsToWin, navigation]);

  if (loading) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color="#D32F2F" />
      </View>
    );
  }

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
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>TEAM B</Text>
            <TextInput style={styles.input} placeholder="Team B" placeholderTextColor="#666" value={teamB} onChangeText={setTeamB} />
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
  input: {backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#333', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, color: '#fff', fontSize: 14},
  row: {flexDirection: 'row', gap: 12},
  col: {flex: 1},
  preview: {marginBottom: 10},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6, borderWidth: 1, borderColor: '#333', backgroundColor: '#111'},
  chipActive: {backgroundColor: '#1565C0', borderColor: '#1565C0'},
  chipText: {color: '#aaa', fontSize: 13, fontWeight: '600'},
  chipTextActive: {color: '#fff'},
});
