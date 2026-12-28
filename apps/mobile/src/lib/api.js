const DEFAULT_API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://devora-ochre-five.vercel.app';

export function createMobileApiClient({ baseUrl = DEFAULT_API_URL, getToken, fetchFn = fetch }) {
  const root = baseUrl.replace(/\/+$/, '');

  async function request(path, options = {}) {
    const token = getToken ? await getToken() : null;
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };
    const res = await fetchFn(`${root}${path}`, {
      ...options,
      headers,
      body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
    });
    if (res.status === 204) {
      return null;
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error?.message || `HTTP ${res.status}`);
    }
    return data;
  }

  return {
    registerEmail: ({ email, handle, displayName, password }) =>
      request('/v1/auth/register', {
        method: 'POST',
        body: { email, handle, displayName, password }
      }),
    loginEmail: ({ identifier, password }) =>
      request('/v1/auth/login', {
        method: 'POST',
        body: { identifier, password }
      }),
    mfaChallenge: (challengeToken, code) =>
      request('/v1/auth/mfa/challenge', {
        method: 'POST',
        body: { challengeToken, code }
      }),
    devLogin: (handle, displayName) =>
      request('/v1/auth/dev-login', { method: 'POST', body: { handle, displayName } }),
    getMe: () => request('/v1/me'),
    getOverview: (range = '7d') => request(`/v1/analytics/overview?range=${range}`),
    listFriends: () => request('/v1/friends'),
    getFriendsFeed: () => request('/v1/friends/feed?limit=25'),
    reactToMilestone: (id, reactionType) =>
      request(`/v1/milestones/${id}/reactions`, { method: 'POST', body: { reactionType } }),
    getWeeklyLeaderboard: () => request('/v1/leaderboards/weekly'),
    listQuests: () => request('/v1/quests'),
    joinQuest: (id) => request(`/v1/quests/${id}/join`, { method: 'POST' }),
    registerPushDevice: (expoPushToken, platform) =>
      request('/v1/devices/push-token', { method: 'POST', body: { expoPushToken, platform } }),
    getNotificationPreferences: () => request('/v1/me/notifications'),
    updateNotificationPreferences: (patch) =>
      request('/v1/me/notifications', { method: 'PATCH', body: patch })
  };
}

export function computeGoalProgress(today, user) {
  if (!today || !user) {
    return { pct: 0, editsPct: 0, charsPct: 0, filesPct: 0 };
  }
  const editsPct = Math.min(100, Math.round((today.editEventCount / Math.max(1, user.goalMinEdits)) * 100));
  const charsPct = Math.min(100, Math.round((today.qualifyingChars / Math.max(1, user.goalMinChars)) * 100));
  const filesPct = Math.min(100, Math.round((today.filesModifiedEst / Math.max(1, user.goalMinFiles)) * 100));
  return {
    pct: Math.round((editsPct + charsPct + filesPct) / 3),
    editsPct,
    charsPct,
    filesPct
  };
}
