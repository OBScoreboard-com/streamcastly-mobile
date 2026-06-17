import React, {useCallback, useEffect, useState} from 'react';
import {View, Text, ScrollView, Alert, ActivityIndicator, Image} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {createTeam, updateTeam, getTeam} from './data';
import {uploadLogo, deleteLogo} from '../templates/logos';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  TextField,
  SectionLabel,
  Chip,
  ChipRow,
  Button,
  Reveal,
} from '../../components/ui';
import styles from './TeamEditorScreen.styles';

const SPORTS = ['padel', 'pickleball', 'tennis'];

export default function TeamEditorScreen({route, navigation}) {
  const {palette: t} = useTheme();
  const teamId = route?.params?.teamId ?? null;
  const isEdit = !!teamId;

  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [sport, setSport] = useState('padel');
  const [crestUrl, setCrestUrl] = useState(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    getTeam(teamId)
      .then(team => {
        if (cancelled || !team) return;
        setName(team.name);
        setNickname(team.nickname);
        setSport(team.sport || 'padel');
        setCrestUrl(team.crestUrl);
      })
      .catch(e => Alert.alert('Load failed', e?.message || 'Could not load team.'))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isEdit, teamId]);

  const pickCrest = useCallback(async () => {
    let res;
    try {
      res = await launchImageLibrary({mediaType: 'photo', selectionLimit: 1, includeBase64: true});
    } catch (e) {
      Alert.alert('Picker failed', e?.message || 'Could not open photo library.');
      return;
    }
    if (res?.didCancel) return;
    const asset = res?.assets?.[0];
    if (!asset?.uri && !asset?.base64) {
      Alert.alert('No image', 'The picker returned no image. Check Photos access in Settings.');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadLogo({base64: asset.base64, uri: asset.uri, type: asset.type});
      if (crestUrl && crestUrl !== url) deleteLogo(crestUrl);
      setCrestUrl(url);
    } catch (e) {
      Alert.alert('Upload failed', e?.message || 'Could not upload crest.');
    } finally {
      setUploading(false);
    }
  }, [crestUrl]);

  const clearCrest = useCallback(() => {
    if (crestUrl) deleteLogo(crestUrl);
    setCrestUrl(null);
  }, [crestUrl]);

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      Alert.alert('Missing name', 'Give your team a name.');
      return;
    }
    setBusy(true);
    try {
      const payload = {name, nickname, sport, crestUrl};
      if (isEdit) await updateTeam(teamId, payload);
      else await createTeam(payload);
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e?.message || 'Could not save team.');
    } finally {
      setBusy(false);
    }
  }, [isEdit, teamId, name, nickname, sport, crestUrl, navigation]);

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
        title={isEdit ? 'Edit Team' : 'New Team'}
        onBack={() => navigation.goBack()}
        right={
          <Button variant="primary" size="sm" label="Save" loading={busy} onPress={handleSave} />
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <Reveal delay={0}>
        <Card style={styles.cardGroup}>
          <View style={styles.crestRow}>
            <View style={[styles.crest, {backgroundColor: t.surfaceMuted, borderColor: t.hairline}]}>
              {uploading ? (
                <ActivityIndicator color={t.accent} />
              ) : crestUrl ? (
                <Image source={{uri: crestUrl}} style={styles.crestImg} />
              ) : (
                <Text style={[styles.crestPlaceholder, {color: t.textFaint}]}>No crest</Text>
              )}
            </View>
            <View style={styles.crestActions}>
              <Button
                variant="secondary"
                size="sm"
                label={crestUrl ? 'Change crest' : 'Upload crest'}
                onPress={pickCrest}
                disabled={uploading}
              />
              {crestUrl ? (
                <Button variant="danger" size="sm" label="Remove" onPress={clearCrest} disabled={uploading} />
              ) : null}
            </View>
          </View>

          <View>
            <SectionLabel>TEAM NAME</SectionLabel>
            <TextField placeholder="e.g. Hyderabadis" value={name} onChangeText={setName} />
          </View>

          <View>
            <SectionLabel>NICKNAME (OPTIONAL)</SectionLabel>
            <TextField placeholder="e.g. Deccan Rangers" value={nickname} onChangeText={setNickname} />
          </View>

          <View>
            <SectionLabel>SPORT</SectionLabel>
            <ChipRow>
              {SPORTS.map(s => (
                <Chip
                  key={s}
                  label={s.charAt(0).toUpperCase() + s.slice(1)}
                  active={sport === s}
                  onPress={() => setSport(s)}
                />
              ))}
            </ChipRow>
          </View>
        </Card>
        </Reveal>
      </ScrollView>
    </Screen>
  );
}
