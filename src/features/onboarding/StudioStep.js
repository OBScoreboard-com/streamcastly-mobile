import React, {useEffect, useMemo, useState} from 'react';
import {View, Text, ImageBackground, StyleSheet, useWindowDimensions} from 'react-native';
import {useTheme} from '../../theme/ThemeContext';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  OverlayManager,
  OverlayLibrarySheet,
  OverlayStackCanvas,
} from '../streaming/overlays';
import CameraPreviewView from '../streaming/CameraPreviewView';
import useStreaming from '../streaming/useStreaming';
import {ensureStreamPermissions} from '../streaming/permissions';
import {addFromLibrary, removeFromLibrary} from './studioStack';
import grassBg from '../../assets/images/padel-court-grass.jpg';
import styles from './StudioStep.styles';

/**
 * The funnel's "studio" step: the same overlay-stack editor the in-app stream
 * hub uses (OverlayManager + library sheet + composited preview), running
 * pre-auth. Media picking is disabled (the Media Library needs a session);
 * everything else — add, edit, theme, reorder, hide, remove — is the real
 * thing, and the resulting stack is what signup materialises into the stream.
 *
 * Lives in its own file as a screen-sized unit; the host screen is already
 * ~1300 lines. All state lives in the HOST (overlay store + answers) because
 * the funnel remounts each step's subtree on navigation.
 */
export default function StudioStep({answers, overlay, onDragActiveChange}) {
  const {palette: t} = useTheme();
  const insets = useSafeAreaInsets();
  const {width: winW} = useWindowDimensions();
  const [libraryOpen, setLibraryOpen] = useState(false);

  // Live camera behind the stack, exactly like the in-app stream hub — the
  // preview reads as the real broadcast frame. Falls back to the court photo
  // when permission is denied or the camera can't start (e.g. simulator).
  // This component unmounts when the step changes (keyed SlideIn), so the
  // cleanup releases the camera before the rest of the funnel runs.
  const {startPreview, stopStream} = useStreaming();
  const [cameraOn, setCameraOn] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const {granted} = await ensureStreamPermissions();
      if (cancelled || !granted) return;
      try {
        await startPreview();
        if (!cancelled) setCameraOn(true);
      } catch {
        // Camera unavailable — the court-image fallback stays.
      }
    })();
    return () => {
      cancelled = true;
      setCameraOn(false);
      stopStream();
    };
  }, [startPreview, stopStream]);

  const previewW = winW - insets.left - insets.right - 40;
  const previewH = Math.round((previewW * 9) / 16);
  // Common streams are sport-neutral: the library shows every graphic, and an
  // empty stack never auto-seeds a scoreboard.
  const isCommonStream = answers.streamType === 'common';
  const sport = isCommonStream ? null : answers.sport || 'padel';
  const fallbackBoardId = isCommonStream ? null : answers.scoreboardId;

  // Sample match context so every layer previews with believable data, the
  // user's names/colours where they exist (same shape as the stream hub).
  const previewContext = useMemo(
    () => ({
      board: {
        columns: [{a: 6, b: 4}, {a: 3, b: 2, current: true}],
        points: {pointsA: '40', pointsB: '30'},
      },
      display: {pointsA: '40', pointsB: '30'},
      score: {gamesA: 3, gamesB: 2, setsA: 1, setsB: 0, servingTeam: 'A'},
      teamA: answers.teamA || 'Player A',
      teamB: answers.teamB || 'Player B',
      teamAColor: answers.colorA,
      teamBColor: answers.colorB,
      sponsors: [],
    }),
    [answers.teamA, answers.teamB, answers.colorA, answers.colorB],
  );

  return (
    <View style={styles.root}>
      <View style={[styles.preview, {height: previewH, borderColor: t.hairline}]}>
        {cameraOn ? (
          <CameraPreviewView style={StyleSheet.absoluteFill} />
        ) : (
          <ImageBackground
            source={grassBg}
            style={StyleSheet.absoluteFill}
            imageStyle={styles.previewBgImage}
          />
        )}
        {overlay.stack.length ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <OverlayStackCanvas
              stack={overlay.stack}
              context={previewContext}
              width={previewW}
              fillParent
            />
          </View>
        ) : (
          <View style={styles.previewEmptyWrap} pointerEvents="none">
            <Text style={[styles.previewEmpty, {color: t.textMuted}]}>
              Add an overlay to preview it here.
            </Text>
          </View>
        )}
      </View>

      <View
        style={[
          styles.editorCard,
          {backgroundColor: t.surface, borderColor: t.border},
        ]}>
        <OverlayManager
          overlay={overlay}
          sport={sport}
          onAddPress={() => setLibraryOpen(true)}
          onDragActiveChange={onDragActiveChange}
          mediaEnabled={false}
        />
      </View>

      <OverlayLibrarySheet
        visible={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        sport={sport}
        addedIds={overlay.stack.map(o => o.catalogId)}
        onAdd={id => {
          overlay.setStack(addFromLibrary(overlay.stack, id, fallbackBoardId));
          setLibraryOpen(false);
        }}
        onRemove={id => overlay.setStack(removeFromLibrary(overlay.stack, id))}
      />
    </View>
  );
}
