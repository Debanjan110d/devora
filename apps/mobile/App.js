import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { createMobileApiClient } from './src/lib/api';
import { registerForExpoPushAsync } from './src/lib/notifications';
import HomeScreen from './src/screens/HomeScreen';
import SocialScreen from './src/screens/SocialScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const TOKEN_KEY = 'devora_mobile_session';

class CrashBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={styles.authRoot}>
          <View style={styles.authCard}>
            <Text style={styles.eyebrow}>DEVORΛ · RECOVERY</Text>
            <Text style={styles.title}>Something went wrong</Text>
            <Text style={styles.muted}>{String(this.state.error?.message || this.state.error)}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => this.setState({ error: null })}>
              <Text style={styles.primaryBtnText}>Reload App</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

function DevoraMobileApp() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState(null);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'mfa'
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);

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
    SecureStore.getItemAsync(TOKEN_KEY)
      .then((stored) => {
        if (stored) setToken(stored);
      })
      .catch(() => {})
      .finally(() => setBooting(false));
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

  async function saveSession(sessionToken, loadedUser) {
    await SecureStore.setItemAsync(TOKEN_KEY, sessionToken);
    setToken(sessionToken);
    if (loadedUser) setUser(loadedUser);
  }

  async function handleAuthSubmit() {
    setError('');
    setBusy(true);
    try {
      if (authMode === 'mfa') {
        const res = await api.mfaChallenge(mfaToken, mfaCode.trim());
        await saveSession(res.sessionToken, res.user);
        setMfaToken('');
        setMfaCode('');
        return;
      }
      if (authMode === 'register') {
        const res = await api.registerEmail({
          email: email.trim(),
          handle: handleInput.trim(),
          displayName: displayName.trim() || undefined,
          password
        });
        await saveSession(res.sessionToken, res.user);
        return;
      }
      const res = await api.loginEmail({
        identifier: identifier.trim(),
        password
      });
      if (res.mfaRequired) {
        setMfaToken(res.mfaChallengeToken);
        setAuthMode('mfa');
        return;
      }
      await saveSession(res.sessionToken, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    setToken(null);
    setUser(null);
    setOverview(null);
    setAuthMode('login');
  }

  const androidTopPad = Platform.OS === 'android' ? NativeStatusBar.currentHeight || 0 : 0;

  if (booting) {
    return (
      <SafeAreaView style={[styles.authRoot, { paddingTop: androidTopPad }]}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color="#202020" />
      </SafeAreaView>
    );
  }

  if (!token) {
    return (
      <SafeAreaView style={[styles.authRoot, { paddingTop: androidTopPad }]}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.authScroll} keyboardShouldPersistTaps="handled">
          <View style={styles.authCard}>
            <Text style={styles.eyebrow}>DEVORΛ · CODE. GROW. REPEAT.</Text>
            <Text style={styles.title}>
              {authMode === 'mfa'
                ? 'Two-Factor Verification'
                : authMode === 'register'
                ? 'Create Devora Account'
                : 'Sign In to Devora'}
            </Text>
            <Text style={styles.muted}>
              Track coding streaks, friend milestones, and daily goal alerts from Android.
            </Text>

            {authMode !== 'mfa' && (
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[styles.modeBtn, authMode === 'login' && styles.modeBtnActive]}
                  onPress={() => {
                    setAuthMode('login');
                    setError('');
                  }}
                >
                  <Text style={[styles.modeText, authMode === 'login' && styles.modeTextActive]}>Sign In</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, authMode === 'register' && styles.modeBtnActive]}
                  onPress={() => {
                    setAuthMode('register');
                    setError('');
                  }}
                >
                  <Text style={[styles.modeText, authMode === 'register' && styles.modeTextActive]}>Create Account</Text>
                </TouchableOpacity>
              </View>
            )}

            {authMode === 'mfa' ? (
              <TextInput
                style={styles.input}
                placeholder="6-digit authenticator or recovery code"
                placeholderTextColor="#77736C"
                autoCapitalize="none"
                value={mfaCode}
                onChangeText={setMfaCode}
              />
            ) : authMode === 'register' ? (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Email address"
                  placeholderTextColor="#77736C"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Handle (e.g. maya_dev)"
                  placeholderTextColor="#77736C"
                  autoCapitalize="none"
                  value={handleInput}
                  onChangeText={setHandleInput}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Display name"
                  placeholderTextColor="#77736C"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password (10+ chars)"
                  placeholderTextColor="#77736C"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </>
            ) : (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Email or handle"
                  placeholderTextColor="#77736C"
                  autoCapitalize="none"
                  value={identifier}
                  onChangeText={setIdentifier}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="#77736C"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity style={styles.primaryBtn} disabled={busy} onPress={handleAuthSubmit}>
              <Text style={styles.primaryBtnText}>
                {busy
                  ? 'Please wait...'
                  : authMode === 'mfa'
                  ? 'Verify & Sign In'
                  : authMode === 'register'
                  ? 'Create Account'
                  : 'Sign In'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { paddingTop: androidTopPad }]}>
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

export default function App() {
  return (
    <CrashBoundary>
      <DevoraMobileApp />
    </CrashBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#141413' },
  body: { flex: 1 },
  authRoot: { flex: 1, backgroundColor: '#EAE7DF' },
  authScroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  authCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D6D1C6', borderRadius: 16, padding: 22, gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#77736C', letterSpacing: 1.4 },
  title: { fontSize: 22, fontWeight: '700', color: '#202020' },
  muted: { fontSize: 13, color: '#77736C' },
  modeRow: { flexDirection: 'row', backgroundColor: '#F4F1EA', borderRadius: 10, padding: 4, gap: 4 },
  modeBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#FFFFFF' },
  modeText: { fontSize: 13, fontWeight: '600', color: '#77736C' },
  modeTextActive: { color: '#202020' },
  input: { backgroundColor: '#F4F1EA', borderWidth: 1, borderColor: '#D6D1C6', borderRadius: 10, padding: 12, color: '#202020' },
  errorText: { fontSize: 12, color: '#B91C1C' },
  primaryBtn: { backgroundColor: '#202020', borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { color: '#EAE7DF', fontWeight: '700', fontSize: 14 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#2E2D2B', backgroundColor: '#1A1A18', padding: 8, gap: 8 },
  tabItem: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabItemActive: { backgroundColor: '#202020' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#9E998F' },
  tabTextActive: { color: '#EAE7DF' }
});
