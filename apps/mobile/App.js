import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { createMobileApiClient } from './src/lib/api';
import { registerForExpoPushAsync } from './src/lib/notifications';
import HomeScreen from './src/screens/HomeScreen';
import SocialScreen from './src/screens/SocialScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const TOKEN_KEY = 'duopulse_mobile_session';

export default function App() {
  const [token, setToken] = useState(null);
  const [handleInput, setHandleInput] = useState('');
  const [tab, setTab] = useState('home');
  const [user, setUser] = useState(null);
  const [overview, setOverview] = useState(null);
  const [friends, setFriends] = useState([]);
  const [feed, setFeed] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [quests, setQuests] = useState([]);
  const [prefs, setPrefs] = useState(null);
  const [pushToken, setPushToken] = useState(null);
  const [error, setError] = useState('');

  const api = useMemo(
    () => createMobileApiClient({ getToken: async () => token }),
    [token]
  );

  useEffect(() => {
    SecureStore.getItemAsync(TOKEN_KEY).then((stored) => {
      if (stored) setToken(stored);
    });
  }, []);

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [me, ov, fl, fd, lb, qs, np] = await Promise.all([
        api.getMe(),
        api.getOverview('7d'),
        api.listFriends(),
        api.getFriendsFeed(),
        api.getWeeklyLeaderboard(),
        api.listQuests(),
        api.getNotificationPreferences()
      ]);
      setUser(me);
      setOverview(ov);
      setFriends(fl);
      setFeed(fd);
      setLeaderboard(lb);
      setQuests(qs);
      setPrefs(np);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [api, token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleDevSignIn() {
    setError('');
    try {
      const res = await api.devLogin(handleInput.trim(), handleInput.trim());
      await SecureStore.setItemAsync(TOKEN_KEY, res.sessionToken);
      setToken(res.sessionToken);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSignOut() {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }

  if (!token) {
    return (
      <SafeAreaView style={styles.authRoot}>
        <StatusBar style="light" />
        <View style={styles.authCard}>
          <Text style={styles.eyebrow}>DUO PULSE COMPANION</Text>
          <Text style={styles.title}>Stay on top of your coding streak</Text>
          <Text style={styles.muted}>
            Sign in with your handle (when local dev auth is enabled) to view streaks, friends, and push alerts.
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Developer handle (e.g. maya)"
            placeholderTextColor="#6B7280"
            autoCapitalize="none"
            value={handleInput}
            onChangeText={setHandleInput}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <TouchableOpacity style={styles.primaryBtn} onPress={handleDevSignIn}>
            <Text style={styles.primaryBtnText}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.body}>
        {tab === 'home' && (
          <HomeScreen
            user={user}
            overview={overview}
            friends={friends}
            quests={quests}
            onJoinQuest={async (id) => {
              await api.joinQuest(id);
              await loadAll();
            }}
            onRefresh={loadAll}
          />
        )}
        {tab === 'social' && (
          <SocialScreen
            leaderboard={leaderboard}
            feed={feed}
            onReact={async (id, type) => {
              await api.reactToMilestone(id, type);
              await loadAll();
            }}
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            user={user}
            prefs={prefs}
            pushToken={pushToken}
            onTogglePref={async (patch) => {
              const updated = await api.updateNotificationPreferences(patch);
              setPrefs(updated);
            }}
            onEnablePush={async () => {
              const tok = await registerForExpoPushAsync(api);
              if (tok) setPushToken(tok);
            }}
            onSignOut={handleSignOut}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        {[
          ['home', 'Home'],
          ['social', 'Social'],
          ['settings', 'Settings']
        ].map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tabItem, tab === key && styles.tabItemActive]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0F14' },
  body: { flex: 1 },
  authRoot: { flex: 1, backgroundColor: '#0B0F14', justifyContent: 'center', padding: 20 },
  authCard: { backgroundColor: '#11161D', borderWidth: 1, borderColor: '#1F2937', borderRadius: 14, padding: 20, gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#F59E0B', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '700', color: '#FFFFFF' },
  muted: { fontSize: 13, color: '#9CA3AF' },
  input: { backgroundColor: '#0B0F14', borderWidth: 1, borderColor: '#1F2937', borderRadius: 8, padding: 12, color: '#FFFFFF' },
  errorText: { fontSize: 12, color: '#F87171' },
  primaryBtn: { backgroundColor: '#10B981', borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#0B0F14', fontWeight: '700', fontSize: 14 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#1F2937', backgroundColor: '#0E1319', padding: 8, gap: 8 },
  tabItem: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabItemActive: { backgroundColor: '#161C24' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#9CA3AF' },
  tabTextActive: { color: '#FFFFFF' }
});
