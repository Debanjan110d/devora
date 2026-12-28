import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';

export default function SettingsScreen({
  user,
  prefs,
  pushToken,
  onTogglePref,
  onEnablePush,
  onSignOut
}) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>PREFERENCES</Text>
      <Text style={styles.title}>Notifications &amp; Account</Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>PUSH NOTIFICATIONS</Text>
        <Text style={styles.muted}>
          {pushToken
            ? `Device registered: ${pushToken.slice(0, 24)}...`
            : 'Enable push notifications for streak reminders and coalesced friend digests.'}
        </Text>
        {!pushToken && (
          <TouchableOpacity style={styles.primaryBtn} onPress={onEnablePush}>
            <Text style={styles.primaryBtnText}>Enable Push Notifications</Text>
          </TouchableOpacity>
        )}
      </View>

      {prefs && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>CATEGORIES &amp; QUIET HOURS</Text>
          {[
            ['streakReminders', 'Streak-at-risk reminder'],
            ['friendMilestones', 'Coalesced friend milestone digests'],
            ['leaderboardOvertakes', 'Leaderboard updates'],
            ['weeklyDigest', 'Weekly summary digest']
          ].map(([key, label]) => (
            <View key={key} style={styles.toggleRow}>
              <Text style={styles.itemTitle}>{label}</Text>
              <Switch
                value={Boolean(prefs[key])}
                onValueChange={(val) => onTogglePref({ [key]: val })}
                trackColor={{ false: '#1F2937', true: '#10B981' }}
              />
            </View>
          ))}
          <Text style={styles.muted}>
            Reminder hour: {prefs.reminderHourLocal}:00 · Quiet Hours: {prefs.quietHoursStartLocal} –{' '}
            {prefs.quietHoursEndLocal}
          </Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardLabel}>ACCOUNT</Text>
        <Text style={styles.muted}>
          Signed in as @{user?.handle || 'developer'} ({user?.timezone || 'UTC'})
        </Text>
        <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#141413' },
  content: { padding: 16, gap: 16 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#9E998F', letterSpacing: 1.2 },
  title: { fontSize: 22, fontWeight: '700', color: '#EAE7DF' },
  card: { backgroundColor: '#202020', borderWidth: 1, borderColor: '#2E2D2B', borderRadius: 14, padding: 16, gap: 10 },
  cardLabel: { fontSize: 11, fontWeight: '700', color: '#9E998F', letterSpacing: 0.8 },
  itemTitle: { fontSize: 14, color: '#EAE7DF', flex: 1, paddingRight: 12 },
  muted: { fontSize: 12, color: '#9E998F' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  primaryBtn: { backgroundColor: '#EAE7DF', borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  primaryBtnText: { color: '#202020', fontWeight: '700', fontSize: 13 },
  signOutBtn: { borderWidth: 1, borderColor: '#7F1D1D', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  signOutText: { color: '#FCA5A5', fontWeight: '600', fontSize: 13 }
});
