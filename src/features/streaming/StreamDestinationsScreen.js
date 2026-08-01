import React, {useCallback, useEffect, useState} from 'react';
import {Image, ScrollView} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
import {getConnection, clearConnection} from './connections';
import {connectTwitch, disconnectTwitch} from './twitchLive';
import {connectYouTube} from './youtubeLive';
import {saveStreamKey, loadStreamKey, deleteStreamKey} from '../../utils/secureStorage';
import {saveCustomRtmp, loadCustomRtmp, clearCustomRtmp} from './customRtmp';
import StreamConfigSheet from './StreamConfigSheet';
import styles from './StreamDestinationsScreen.styles';

// "Stream Destinations" — the destination manager (PRISM 3313/3331). Lists
// EVERY platform: OAuth ones (YouTube, Twitch) get one-tap Connect/Disconnect,
// and every row opens the same StreamConfigSheet the setup screen uses, so a
// manual stream key, a TikTok session URL, or a full Custom RTMP destination
// can be saved here once and be "ready" everywhere (Go Live, stream setup).
const handleStorageKey = platformId => `channel-handle:${platformId}`;

// Show only the last 4 chars of a secret in the summary row.
function maskValue(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return s.length <= 4 ? '••••' : `••••${s.slice(-4)}`;
}

export default function StreamDestinationsScreen({navigation}) {
  const {palette: t} = useTheme();
  const [conns, setConns] = useState({});
  const [keys, setKeys] = useState({});
  const [handles, setHandles] = useState({});
  const [customParts, setCustomParts] = useState(null);
  const [busy, setBusy] = useState(null);
  // Platform shown in the config sheet (a PLATFORMS entry). Kept set after
  // close so the sheet's exit animation still has a platform to render.
  const [sheetPlatform, setSheetPlatform] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const openSheet = useCallback(p => {
    setSheetPlatform(p);
    setSheetOpen(true);
  }, []);

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      PLATFORMS.map(async p => [
        p.id,
        p.oauth ? await getConnection(p.id).catch(() => null) : null,
        p.persistKey ? await loadStreamKey(p.id).catch(() => '') : '',
        p.buildWatchUrl?.('placeholder')
          ? await AsyncStorage.getItem(handleStorageKey(p.id)).catch(() => null)
          : null,
      ]),
    );
    setConns(Object.fromEntries(entries.map(([id, c]) => [id, c])));
    setKeys(Object.fromEntries(entries.map(([id, , k]) => [id, k || ''])));
    setHandles(Object.fromEntries(entries.map(([id, , , h]) => [id, h || ''])));
    setCustomParts(await loadCustomRtmp().catch(() => null));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const connect = useCallback(
    async p => {
      setBusy(p.id);
      setConnecting(true);
      try {
        if (p.oauth === 'twitch') {
          await connectTwitch(); // persists its own connection
        } else if (p.oauth === 'youtube') {
          await connectYouTube(); // persists its own connection
        }
        await refresh();
      } catch (e) {
        dialog.alert(`${p.label} connect failed`, e?.message || 'Could not connect your account.');
      } finally {
        setBusy(null);
        setConnecting(false);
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

  const removeKey = useCallback(
    p => {
      dialog.alert(
        `Remove ${p.label} ${p.inputMode === 'streamKey' ? 'stream key' : 'URL'}?`,
        'You can add it again any time.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              try {
                if (p.id === 'custom') await clearCustomRtmp();
                else await deleteStreamKey(p.id);
              } catch {}
              await refresh();
            },
          },
        ],
      );
    },
    [refresh],
  );

  // Map the sheet draft back onto the per-platform stores — the same mapping
  // StreamSetupScreen.handleSheetSave applies to its local state.
  const handleSheetSave = useCallback(
    async draft => {
      const p = sheetPlatform;
      setSheetOpen(false);
      if (!p) return;
      try {
        if (p.inputMode === 'urlPlusKey') {
          await saveCustomRtmp({
            url: draft.value,
            key: draft.key,
            name: draft.name,
            user: draft.user,
            pass: draft.pass,
          });
        } else {
          const v = String(draft.value || '').trim();
          if (v) await saveStreamKey(p.id, v);
          if (p.buildWatchUrl?.('placeholder')) {
            const h = String(draft.handle || '').trim();
            if (h) await AsyncStorage.setItem(handleStorageKey(p.id), h);
            else await AsyncStorage.removeItem(handleStorageKey(p.id));
          }
        }
      } catch {}
      await refresh();
    },
    [sheetPlatform, refresh],
  );

  const sheetConn = sheetPlatform?.oauth ? conns[sheetPlatform.id] : null;
  const sheetInitial = sheetPlatform
    ? sheetPlatform.inputMode === 'urlPlusKey'
      ? {
          value: customParts?.url || '',
          key: customParts?.key || '',
          name: customParts?.name || '',
          user: customParts?.user || '',
          pass: customParts?.pass || '',
        }
      : {value: keys[sheetPlatform.id] || '', handle: handles[sheetPlatform.id] || ''}
    : {};

  const statusFor = p => {
    const c = conns[p.id];
    if (c) return `Connected · ${c.user?.displayName || c.user?.login || 'account'}`;
    const key = keys[p.id];
    if (p.id === 'custom') {
      if (!key) return 'Not set up';
      return [customParts?.name || 'RTMP URL saved', customParts?.key ? 'URL + key' : null]
        .filter(Boolean)
        .join(' · ');
    }
    if (key) {
      return p.inputMode === 'streamKey' ? `Stream key ${maskValue(key)}` : 'RTMP URL saved';
    }
    return p.oauth ? 'Not connected' : 'Not set up';
  };

  return (
    <Screen backdrop>
      <ScreenHeader
        title="Stream Destinations"
        subtitle="Connect accounts or save stream keys."
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <Card>
          <SectionLabel>DESTINATIONS</SectionLabel>
          {PLATFORMS.map(p => {
            const c = conns[p.id];
            const connected = !!c;
            const hasKey = !!keys[p.id];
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
                value={statusFor(p)}
                onPress={() => openSheet(p)}
                right={
                  connected ? (
                    <Button variant="danger" size="sm" label="Disconnect" onPress={() => disconnect(p)} />
                  ) : p.oauth ? (
                    <Button
                      size="sm"
                      label="Connect"
                      loading={busy === p.id}
                      onPress={() => connect(p)}
                    />
                  ) : hasKey ? (
                    <Button variant="danger" size="sm" label="Remove" onPress={() => removeKey(p)} />
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      label="Set up"
                      onPress={() => openSheet(p)}
                    />
                  )
                }
              />
            );
          })}
        </Card>

        <HelperText style={styles.note}>
          Tap a destination to add or edit its stream key or RTMP URL — saved
          destinations show up as ready on the Go Live screen. To send one match
          to several places at once, add extra destinations under Simulcast on
          the Set Up Stream screen.
        </HelperText>
      </ScrollView>

      <StreamConfigSheet
        visible={sheetOpen}
        platform={sheetPlatform}
        initial={sheetInitial}
        onCancel={() => setSheetOpen(false)}
        onSave={handleSheetSave}
        connection={
          sheetConn?.user
            ? {
                title: sheetConn.user.displayName || sheetConn.user.login,
                login: sheetConn.user.login,
                avatarUrl: sheetConn.user.avatarUrl,
              }
            : null
        }
        connecting={connecting}
        onConnect={() => sheetPlatform && connect(sheetPlatform)}
        onDisconnect={() => sheetPlatform && disconnect(sheetPlatform)}
      />
    </Screen>
  );
}
