import React from 'react';
import {View, Text, Image} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme} from '../../theme/ThemeContext';
import {Button, Reveal} from '../../components/ui';
import AuthBackdrop from './AuthBackdrop';
import {useStartOnboarding} from '../onboarding/OnboardingContext';
import styles from './WelcomeScreen.styles';

// Where signing out lands, and where a cold start lands once the funnel has
// been seen. Two ways in and nothing else on the screen: GET STARTED runs the
// onboarding funnel — type, sport, overlays, then Create account so the
// stream can be saved — and SIGN IN goes to the form for an account that
// already exists.
//
// The logo keeps the size and placement it has on the sign-in screen, so
// moving between the two reads as one surface rather than two.
export default function WelcomeScreen({navigation}) {
  const insets = useSafeAreaInsets();
  const {palette: t} = useTheme();
  const startOnboarding = useStartOnboarding();

  return (
    <View style={[styles.root, {backgroundColor: t.bg}]}>
      <AuthBackdrop />
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 24,
            paddingLeft: insets.left + 24,
            paddingRight: insets.right + 24,
          },
        ]}>
        <View style={styles.hero}>
          <Reveal delay={0} style={styles.brandWrap}>
            <Image
              source={require('../../assets/images/streamcastly-logo.png')}
              style={[styles.brandLogo, {shadowColor: t.accent}]}
              resizeMode="cover"
            />
          </Reveal>

          <Reveal delay={80}>
            <Text style={[styles.heading, {color: t.text}]}>Stream Castly</Text>
            <Text style={[styles.subhead, {color: t.textMuted}]}>
              Broadcast-quality overlays for your live matches — streamed
              straight from your phone.
            </Text>
          </Reveal>
        </View>

        <Reveal delay={160} style={styles.actions}>
          <Button
            variant="primary"
            size="lg"
            label="Get started"
            // Wrapped, not passed by reference: onPress hands the press event
            // to its callback, which would land in `origin`.
            onPress={() => startOnboarding('Welcome')}
            style={styles.cta}
          />
          <Button
            variant="secondary"
            size="lg"
            label="Sign in"
            onPress={() => navigation.navigate('Login')}
            style={styles.cta}
          />
        </Reveal>
      </View>
    </View>
  );
}
