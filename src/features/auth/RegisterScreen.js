import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeContext';
import { Button, Reveal, CheckIcon } from '../../components/ui';
import AuthBackdrop from './AuthBackdrop';
import SignupForm from './SignupForm';
import styles from './RegisterScreen.styles';

// Account creation — the SAME form as the onboarding signup step (SignupForm),
// so creating an account looks identical wherever it happens. This screen only
// adds the standalone shell: backdrop, brand, and the "check your email" state.
export default function RegisterScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { palette: t } = useTheme();
  // Set once the account exists but still needs email confirmation.
  const [sentTo, setSentTo] = useState('');

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <AuthBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingLeft: insets.left + 24,
              paddingRight: insets.right + 24,
              paddingTop: insets.top + 16,
              paddingBottom: insets.bottom + 24,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.form}>
            <Reveal delay={0} style={styles.brandWrap}>
              <Image
                source={require('../../assets/images/streamcastly-logo.png')}
                style={[styles.brandLogo, { shadowColor: t.accent }]}
                resizeMode="cover"
              />
            </Reveal>

            {sentTo ? (
              <Reveal delay={60}>
                <View
                  style={[
                    styles.confirmCard,
                    { backgroundColor: t.elevated, borderColor: t.hairline },
                  ]}>
                  <View
                    style={[
                      styles.confirmIconWrap,
                      { backgroundColor: t.glowSoft },
                    ]}>
                    <CheckIcon size={30} color={t.accent} strokeWidth={2.25} />
                  </View>
                  <Text style={[styles.heading, { color: t.text }]}>
                    Check your email
                  </Text>
                  <Text style={[styles.confirmBody, { color: t.textMuted }]}>
                    We sent a confirmation link to
                  </Text>
                  <Text style={[styles.confirmEmail, { color: t.text }]}>
                    {sentTo}
                  </Text>
                  <Text style={[styles.confirmBody, { color: t.textMuted }]}>
                    Tap the link to activate your account, then come back and
                    sign in.
                  </Text>
                  <Button
                    variant="primary"
                    size="lg"
                    label="Back to sign in"
                    onPress={() =>
                      navigation.canGoBack()
                        ? navigation.goBack()
                        : navigation.navigate('Login')
                    }
                    style={styles.cta}
                  />
                </View>
              </Reveal>
            ) : (
              <>
                <Reveal delay={80}>
                  <Text style={[styles.heading, { color: t.text }]}>
                    Create account
                  </Text>
                  <Text style={[styles.subhead, { color: t.textMuted }]}>
                    Start streaming your matches in minutes.
                  </Text>
                </Reveal>

                <Reveal delay={150}>
                  <SignupForm onNeedsConfirmation={setSentTo} />
                </Reveal>

                <Reveal delay={220}>
                  <Text style={[styles.legal, { color: t.textMuted }]}>
                    By creating an account you agree to our Terms and Privacy
                    Policy.
                  </Text>

                  <TouchableOpacity
                    style={styles.linkBtn}
                    onPress={() =>
                      navigation.canGoBack()
                        ? navigation.goBack()
                        : navigation.navigate('Login')
                    }>
                    <Text style={[styles.linkText, { color: t.textMuted }]}>
                      Already have an account?{' '}
                      <Text style={[styles.linkStrong, { color: t.accent }]}>
                        Sign in
                      </Text>
                    </Text>
                  </TouchableOpacity>
                </Reveal>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
