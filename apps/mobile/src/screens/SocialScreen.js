import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function SocialScreen({ leaderboard, feed, onReact }) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>ACCOUNTABILITY</Text>
      <Text style={styles.title}>Weekly Leaderboard &amp; Feed</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>WEEKLY FRIENDS BOARD (QUALIFYING DAYS FIRST)</Text>
        {!leaderboard || leaderboard.length === 0 ? (
          <Text style={styles.muted}>No weekly standings yet.</Text>
        ) : (
          leaderboard.map((row) => (
            <View key={row.userId} style={styles.row}>
              <Text style={styles.rank}>#{row.rank}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>
                  {row.displayName} {row.isMe ? '(You)' : ''}
                </Text>
                <Text style={styles.muted}>@{row.handle} · {row.cappedActivityScore} capped edits</Text>
              </View>
              <Text style={styles.daysBadge}>{row.qualifyingDays}d</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>FRIEND MILESTONES</Text>
        {!feed || feed.length === 0 ? (
          <Text style={styles.muted}>Milestones appear when you or friends complete daily goals.</Text>
        ) : (
          feed.map((m) => (
            <View key={m.id} style={styles.feedItem}>
              <Text style={styles.itemTitle}>
                {m.displayName}{' '}
                <Text style={styles.muted}>
                  {m.milestoneType === 'GOAL_MET'
                    ? `met today's goal (${m.payload?.streak || 1}d streak)`
                    : `hit a ${m.payload?.streak || ''}d streak milestone`}
                </Text>
              </Text>
              <View style={styles.actions}>
                <TouchableOpacity
                  style={[styles.reactBtn, m.myReaction === 'kudos' && styles.reactActive]}
                  onPress={() => onReact(m.id, 'kudos')}
                >
                  <Text style={styles.reactText}>Kudos ({m.kudosCount})</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.reactBtn, m.myReaction === 'nudge' && styles.reactActive]}
                  onPress={() => onReact(m.id, 'nudge')}
                >
                  <Text style={styles.reactText}>Nudge ({m.nudgeCount})</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#141413' },
  content: { padding: 16, gap: 14 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#9E998F', letterSpacing: 1.2 },
  title: { fontSize: 22, fontWeight: '700', color: '#EAE7DF', marginBottom: 4 },
  card: { backgroundColor: '#202020', borderWidth: 1, borderColor: '#2E2D2B', borderRadius: 14, padding: 16, gap: 10 },
  cardLabel: { fontSize: 11, fontWeight: '700', color: '#9E998F', letterSpacing: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#2E2D2B' },
  rank: { fontSize: 14, fontWeight: '700', color: '#FBBF24', width: 28 },
  itemTitle: { fontSize: 14, fontWeight: '600', color: '#EAE7DF' },
  muted: { fontSize: 12, color: '#9E998F', fontWeight: '400' },
  daysBadge: { fontSize: 14, fontWeight: '700', color: '#34D399' },
  feedItem: { gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#2E2D2B' },
  actions: { flexDirection: 'row', gap: 8 },
  reactBtn: { borderWidth: 1, borderColor: '#353431', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  reactActive: { borderColor: '#34D399', backgroundColor: 'rgba(16,185,129,0.15)' },
  reactText: { fontSize: 12, color: '#EAE7DF', fontWeight: '500' }
});
