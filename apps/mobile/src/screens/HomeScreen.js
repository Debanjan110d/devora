import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { computeGoalProgress } from '../lib/api';

export default function HomeScreen({ user, overview, friends, quests, onJoinQuest, onRefresh }) {
  const today = overview?.today;
  const streak = overview?.streak;
  const progress = computeGoalProgress(today, user);
  const acceptedFriends = (friends || []).filter((f) => f.status === 'accepted');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.eyebrow}>TODAY&apos;S CONSISTENCY</Text>
          <Text style={styles.title}>{user ? `Hi, ${user.displayName}` : 'Devora'}</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardLabel}>CODING STREAK</Text>
          <Text style={styles.streakBadge}>{streak?.currentStreak || 0}d streak</Text>
        </View>
        <Text style={styles.bigNumber}>
          {today?.goalMet ? 'Goal Completed' : `${progress.pct}% of Daily Goal`}
        </Text>
        <Text style={styles.muted}>
          {today?.editEventCount || 0}/{user?.goalMinEdits || 30} edits ·{' '}
          {today?.qualifyingChars || 0}/{user?.goalMinChars || 250} chars ·{' '}
          {today?.filesModifiedEst || 0}/{user?.goalMinFiles || 1} files
        </Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.max(4, progress.pct)}%`,
                backgroundColor: today?.goalMet ? '#10B981' : '#F59E0B'
              }
            ]}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>FRIEND STREAKS</Text>
        {acceptedFriends.length === 0 ? (
          <Text style={styles.muted}>Add friends on Web or Social tab to start Friend Streaks.</Text>
        ) : (
          acceptedFriends.map((f) => (
            <View key={f.userId} style={styles.listItem}>
              <View>
                <Text style={styles.itemTitle}>{f.displayName}</Text>
                <Text style={styles.muted}>
                  @{f.handle} · {f.editsToday} edits today
                </Text>
              </View>
              <View style={styles.rightCol}>
                <Text style={styles.streakSmall}>{f.currentStreak}d</Text>
                {f.friendStreak > 0 && (
                  <Text style={styles.friendStreak}>Shared {f.friendStreak}d</Text>
                )}
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>ACTIVE FRIEND QUESTS</Text>
        {!quests || quests.length === 0 ? (
          <Text style={styles.muted}>No active co-op quests yet.</Text>
        ) : (
          quests.map((q) => (
            <View key={q.id} style={styles.listItem}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.itemTitle}>{q.title}</Text>
                <Text style={styles.muted}>
                  {q.totalProgress}/{q.targetValue} {q.goalType} {q.completed ? '· Completed' : ''}
                </Text>
              </View>
              {!q.joined && (
                <TouchableOpacity style={styles.joinBtn} onPress={() => onJoinQuest(q.id)}>
                  <Text style={styles.joinText}>Join</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#141413' },
  content: { padding: 16, gap: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#9E998F', letterSpacing: 1.2 },
  title: { fontSize: 22, fontWeight: '700', color: '#EAE7DF', marginTop: 2 },
  refreshBtn: { borderWidth: 1, borderColor: '#353431', backgroundColor: '#202020', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  refreshText: { color: '#EAE7DF', fontSize: 12, fontWeight: '600' },
  card: { backgroundColor: '#202020', borderWidth: 1, borderColor: '#2E2D2B', borderRadius: 14, padding: 16, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: { fontSize: 11, fontWeight: '700', color: '#9E998F', letterSpacing: 0.8 },
  streakBadge: { color: '#FBBF24', fontSize: 12, fontWeight: '700' },
  bigNumber: { fontSize: 22, fontWeight: '700', color: '#EAE7DF' },
  muted: { fontSize: 12, color: '#9E998F' },
  progressTrack: { height: 8, borderRadius: 999, backgroundColor: '#2B2A28', overflow: 'hidden', marginTop: 4 },
  progressFill: { height: '100%', borderRadius: 999 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#2E2D2B' },
  itemTitle: { fontSize: 14, fontWeight: '600', color: '#EAE7DF' },
  rightCol: { alignItems: 'flex-end' },
  streakSmall: { fontSize: 13, fontWeight: '700', color: '#FBBF24' },
  friendStreak: { fontSize: 11, color: '#34D399', marginTop: 2 },
  joinBtn: { backgroundColor: '#EAE7DF', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  joinText: { color: '#202020', fontSize: 12, fontWeight: '700' }
});
