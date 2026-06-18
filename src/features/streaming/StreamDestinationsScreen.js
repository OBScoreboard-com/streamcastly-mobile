import React, {useCallback, useEffect, useState} from 'react';
import {Image, ScrollView} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {
  Screen,
  ScreenHeader,
  Card,
  SectionLabel,
  HelperText,
  ListRow,
  Button,
  dialog,
} from '../../components/ui';
import {PLATFORMS} from './platforms';
import {PlatformGlyph} from './platformIcons';
import {getConnection, saveConnection, clearConnection} from './connections';
import {connectTwitch, disconnectTwitch} from './twitchLive';
import {connectYouTube} from './youtubeLive';
import styles from './StreamDestinationsScreen.styles';

// "Stream Destinations" — the connected-accounts manager (PRISM 3313/3331).
// Lists every OAuth-capable platform with Connect/Disconnect, backed by the
// persisted connections store. Twitch is fully wired; YouTube connects via the
// existing OAuth flow (needs the Google Cloud setup to actually broadcast).
const OAUTH_PLATFORMS = PLATFORMS.filter(p => p.oauth);

export default function StreamDestinationsScreen({navigation}) {
  const {palette: t} = useTheme();
  const [conns, setConns] = useState({});
  const [busy, setBusy] = useState(null);

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      OAUTH_PLATFORMS.map(async p => [p.id, await getConnection(p.id)]),
    );
    setConns(Object.fromEntries(entries));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const connect = useCallback(
    async p => {
      setBusy(p.id);
      try {
        if (p.oauth === 'twitch') {
          await connectTwitch(); // persists its own connection
        } else if (p.oauth === 'youtube') {
          const {channel} = await connectYouTube();
          await saveConnection('youtube', {user: {displayName: channel.title}});
        }
        await refresh();
      } catch (e) {
        dialog.alert(`${p.label} connect failed`, e?.message || 'Could not connect your account.');
      } finally {
        setBusy(null);
      }
    },
    [refresh],
  );

  const disconnect = useCallback(
    p => {
      dialog.alert(`Disconnect ${p.label}?`, 'You can reconnect any time.', [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            try {
              if (p.oauth === 'twitch') await disconnectTwitch();
              else await clearConnection(p.id);
            } catch {}
            await refresh();
          },
        },
      ]);
    },
    [refresh],
  );

  return (
    <Screen backdrop>
      <ScreenHeader
        title="Stream Destinations"
        subtitle="Connect the accounts you stream to."
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <Card>
          <SectionLabel>CONNECTED SERVICES</SectionLabel>
          {OAUTH_PLATFORMS.map(p => {
            const c = conns[p.id];
            const connected = !!c;
            return (
              <ListRow
                key={p.id}
                icon={
                  c?.user?.avatarUrl ? (
                    <Image source={{uri: c.user.avatarUrl}} style={styles.avatar} />
                  ) : (
                    <PlatformGlyph id={p.id} size={22} accent={t.accent} />
                  )
                }
                label={p.label}
                value={connected ? c.user?.displayName || 'Connected' : 'Not connected'}
                right={
                  connected ? (
                    <Button variant="danger" size="sm" label="Disconnect" onPress={() => disconnect(p)} />
                  ) : (
                    <Button
                      size="sm"
                      label="Connect"
                      loading={busy === p.id}
                      onPress={() => connect(p)}
                    />
                  )
                }
              />
            );
          })}
        </Card>

        <HelperText style={styles.note}>
          Connected accounts let you go live without pasting a stream key. To send
          one match to several places at once, add extra destinations under
          Simulcast on the Set Up Stream screen.
        </HelperText>
      </ScrollView>
    </Screen>
  );
}
