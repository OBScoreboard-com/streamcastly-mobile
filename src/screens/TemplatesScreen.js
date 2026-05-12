import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TEMPLATES} from '../components/scoreboards';

// Sample data for preview rendering only.
const SAMPLE = {
  teamA: 'PLAYER A',
  teamB: 'PLAYER B',
  pointsA: 30,
  pointsB: 15,
  gamesA: 4,
  gamesB: 3,
  setsA: 1,
  setsB: 0,
  servingTeam: 'A',
};

export default function TemplatesScreen({navigation}) {
  const insets = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState(TEMPLATES[0].id);

  const handleContinue = () => {
    navigation.navigate('StreamSetup', {templateId: selectedId});
  };

  return (
    <View style={[styles.root, {paddingLeft: insets.left, paddingRight: insets.right}]}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Text style={styles.title}>Choose Scoreboard</Text>
          <Text style={styles.subtitle}>
            Pick the on-stream overlay style. You can change it later.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.gearBtn}
          onPress={() => navigation.navigate('Settings')}
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}>
          <Text style={styles.gearIcon}>⚙</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.grid}>
        {TEMPLATES.map(t => {
          const Preview = t.component;
          const isSelected = selectedId === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              activeOpacity={0.85}
              onPress={() => setSelectedId(t.id)}
              style={[
                styles.card,
                isSelected && {borderColor: t.accent, borderWidth: 2},
              ]}>
              <View style={styles.previewWrap}>
                <Preview {...SAMPLE} width={300} />
              </View>
              <View style={styles.cardFooter}>
                <View style={styles.cardFooterRow}>
                  <View style={[styles.dot, {backgroundColor: t.accent}]} />
                  <Text style={styles.cardName}>{t.name}</Text>
                  {isSelected && (
                    <Text style={[styles.cardCheck, {color: t.accent}]}>✓</Text>
                  )}
                </View>
                <Text style={styles.cardDesc}>{t.description}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, {paddingRight: insets.right + 16}]}>
        <TouchableOpacity style={styles.continueBtn} onPress={handleContinue}>
          <Text style={styles.continueText}>CONTINUE →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 12,
  },
  gearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: '#262626',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gearIcon: {color: '#fff', fontSize: 20},
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    color: '#888',
    fontSize: 13,
    marginTop: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 80,
    gap: 12,
  },
  card: {
    width: 340,
    backgroundColor: '#161616',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#262626',
    padding: 14,
  },
  previewWrap: {
    height: 110,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1f1f1f',
    borderRadius: 8,
    overflow: 'hidden',
  },
  cardFooter: {
    marginTop: 12,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  cardName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  cardCheck: {
    fontSize: 18,
    fontWeight: '900',
    marginLeft: 6,
  },
  cardDesc: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
  },
  footer: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    padding: 16,
  },
  continueBtn: {
    backgroundColor: '#D32F2F',
    borderRadius: 10,
    paddingHorizontal: 28,
    paddingVertical: 14,
  },
  continueText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2,
  },
});
