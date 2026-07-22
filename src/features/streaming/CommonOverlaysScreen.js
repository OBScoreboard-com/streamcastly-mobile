import React, {useState, useCallback, useMemo} from 'react';
import {View, Text, ScrollView, Switch, useWindowDimensions} from 'react-native';
import {COMMON_OVERLAYS, defaultCommonConfig} from '../../components/overlays';
import CommonOverlayLayer from '../../components/overlays/CommonOverlayLayer';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  SectionLabel,
  HelperText,
  Chip,
  ChipRow,
  TextField,
  Button,
} from '../../components/ui';
import styles from './CommonOverlaysScreen.styles';

// The preview mimics the encoded video frame, so it stays broadcast-dark in
// both themes (same rationale as the live StreamScreen).
const PREVIEW_BG = '#0b0e16';

// Merge any saved config (from a common template) over the registry defaults.
function seedConfig(prefillConfig) {
  const base = defaultCommonConfig();
  if (prefillConfig) {
    for (const id of Object.keys(base)) {
      if (prefillConfig[id]) base[id] = {...base[id], ...prefillConfig[id]};
    }
  }
  return base;
}

export default function CommonOverlaysScreen({route, navigation}) {
  const {palette: t} = useTheme();
  const {width} = useWindowDimensions();
  const params = useMemo(() => route?.params || {}, [route?.params]);

  const [config, setConfig] = useState(() => seedConfig(params.prefill?.commonConfig));

  const setField = useCallback((id, key, value) => {
    setConfig(prev => ({...prev, [id]: {...prev[id], [key]: value}}));
  }, []);

  const anyEnabled = useMemo(
    () => Object.values(config).some(c => c.enabled),
    [config],
  );

  const handleNext = useCallback(() => {
    navigation.navigate('StreamSetup', {
      streamType: 'common',
      sport: null,
      commonConfig: config,
      prefill: {...(params.prefill || {}), sourceTemplateId: params.sourceTemplateId ?? null},
    });
  }, [navigation, config, params]);

  // Preview frame — show triggered overlays too so the user sees everything.
  const previewW = Math.min(width - 32, 520);
  const previewTriggers = useMemo(() => {
    const m = {};
    for (const o of COMMON_OVERLAYS) m[o.id] = true;
    return m;
  }, []);

  return (
    <Screen backdrop>
      <ScreenHeader
        title="Common Overlays"
        subtitle="Broadcast graphics to burn into your stream."
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Live preview */}
        <View style={[styles.preview, {backgroundColor: PREVIEW_BG, borderColor: t.hairline}]}>
          <CommonOverlayLayer config={config} tick={5} triggers={previewTriggers} width={previewW} />
        </View>
        <HelperText>Toggle the graphics you want. Timed and triggered overlays activate while you’re live.</HelperText>

        {COMMON_OVERLAYS.map(o => {
          const c = config[o.id];
          return (
            <Card key={o.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleWrap}>
                  <Text style={[styles.cardTitle, {color: t.text}]}>{o.name}</Text>
                  <Text style={[styles.cardBehaviour, {color: t.textSubtle}]}>{o.behaviour}</Text>
                </View>
                <Switch
                  value={!!c.enabled}
                  onValueChange={v => setField(o.id, 'enabled', v)}
                  trackColor={{true: t.accent, false: t.surfaceMuted}}
                />
              </View>

              {c.enabled ? (
                <View style={styles.cardBody}>
                  {o.themes.length ? (
                    <>
                      <SectionLabel tone="sub">Theme</SectionLabel>
                      <ChipRow style={styles.themeRow}>
                        {o.themes.map(th => (
                          <Chip
                            key={th}
                            label={th}
                            active={c.theme === th}
                            onPress={() => setField(o.id, 'theme', th)}
                          />
                        ))}
                      </ChipRow>
                    </>
                  ) : null}

                  {o.fields.map(f => (
                    <View key={f.key} style={styles.field}>
                      <SectionLabel tone="sub">{f.label}</SectionLabel>
                      <TextField
                        value={String(c[f.key] ?? '')}
                        onChangeText={v =>
                          setField(o.id, f.key, f.type === 'number' ? v.replace(/[^0-9]/g, '') : v)
                        }
                        keyboardType={f.type === 'number' ? 'number-pad' : 'default'}
                        multiline={f.type === 'multiline'}
                        style={f.type === 'multiline' ? styles.multiline : null}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, {borderTopColor: t.hairline, backgroundColor: t.bg}]}>
        <Button variant="primary" size="lg" onPress={handleNext} disabled={!anyEnabled} style={styles.nextBtn}>
          NEXT: DESTINATION
        </Button>
      </View>
    </Screen>
  );
}
