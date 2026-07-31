import React, {useRef, useEffect} from 'react';
import {View, Text, ScrollView, StyleSheet} from 'react-native';
import {type} from '../../../theme/typography';

// Operator-facing chat feed, floated over the live stage. Never burned into
// the broadcast — this is the operator reading their audience, PRISM-style.
// Sits on the unthemed live screen, so colours are the house dark palette by
// hand (same rule as its host).

export default function LiveChatFeed({messages, status}) {
  const scrollRef = useRef(null);
  useEffect(() => {
    // Pin to the newest message; the operator glances, they don't scroll.
    const id = setTimeout(() => scrollRef.current?.scrollToEnd({animated: true}), 50);
    return () => clearTimeout(id);
  }, [messages]);

  return (
    <View style={styles.root} pointerEvents="none">
      {messages.length === 0 ? (
        <Text style={styles.empty}>
          {status === 'connecting'
            ? 'Connecting to chat…'
            : status === 'unavailable'
            ? 'Chat unavailable for this destination'
            : 'Chat is quiet — messages appear here'}
        </Text>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          showsVerticalScrollIndicator={false}>
          {messages.map(m => (
            <Text key={m.id} style={styles.line} numberOfLines={2}>
              <Text style={[styles.author, m.color ? {color: m.color} : null]}>
                {m.author}
              </Text>
              {'  '}
              {m.text}
            </Text>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 10,
    top: 54,
    width: 250,
    maxHeight: '42%',
    borderRadius: 10,
    backgroundColor: 'rgba(8,11,15,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 8,
  },
  scroll: {flexGrow: 0},
  line: {...type.caption, color: '#E7ECF1', marginBottom: 5, lineHeight: 16},
  author: {color: '#4DABF7', fontWeight: '700'},
  empty: {...type.caption, color: '#8A97A5'},
});
