const RAW_API_URL = process.env.NEXT_PUBLIC_API_URL;
const RAW_AI_URL = process.env.NEXT_PUBLIC_AI_URL;
const API_BASE = (RAW_API_URL !== undefined ? RAW_API_URL : 'http://localhost:8080').replace(/\/+$/, '');
const AI_BASE = (RAW_AI_URL !== undefined ? RAW_AI_URL : 'http://localhost:8090').replace(/\/+$/, '');
const SESSION_KEY = 'devora_session_token';

export function getApiUrl() {
  if (API_BASE) {
    return API_BASE;
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return '';
}

export function getSessionToken() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.localStorage.getItem(SESSION_KEY);
}

export function setSessionToken(token) {
  if (typeof window === 'undefined') {
    return;
  }
  if (token) {
    window.localStorage.setItem(SESSION_KEY, token);
  } else {
    window.localStorage.removeItem(SESSION_KEY);
  }
}

export function getCsrfCookie() {
  if (typeof document === 'undefined') {
    return '';
  }
  const match = document.cookie.match(/(?:^|;\s*)devora_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function apiFetch(path, options = {}) {
  const token = options.token !== undefined ? options.token : getSessionToken();
  const method = (options.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method);
  const csrf = isMutation ? getCsrfCookie() : '';

  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
  });

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export const api = {
  getAuthConfig: () => apiFetch('/v1/auth/config', { token: null }),
  registerEmail: (payload) =>
    apiFetch('/v1/auth/register', { method: 'POST', body: payload, token: null }),
  loginEmail: (payload) =>
    apiFetch('/v1/auth/login', { method: 'POST', body: payload, token: null }),
  logout: () => apiFetch('/v1/auth/logout', { method: 'POST' }),
  githubCallback: (payload) =>
    apiFetch('/v1/auth/github/callback', { method: 'POST', body: payload, token: null }),
  googleCallback: (payload) =>
    apiFetch('/v1/auth/google/callback', { method: 'POST', body: payload, token: null }),
  devLogin: (handle, displayName) =>
    apiFetch('/v1/auth/dev-login', {
      method: 'POST',
      body: { handle, displayName },
      token: null
    }),
  mfaSetup: () => apiFetch('/v1/auth/mfa/setup', { method: 'POST' }),
  mfaVerifySetup: (code) =>
    apiFetch('/v1/auth/mfa/verify-setup', { method: 'POST', body: { code } }),
  mfaChallenge: (challengeToken, code) =>
    apiFetch('/v1/auth/mfa/challenge', {
      method: 'POST',
      body: { challengeToken, code },
      token: null
    }),
  mfaDisable: (payload) => apiFetch('/v1/auth/mfa/disable', { method: 'POST', body: payload }),
  changePassword: (payload) => apiFetch('/v1/auth/password', { method: 'POST', body: payload }),
  getMe: () => apiFetch('/v1/me'),
  updateMe: (patch) => apiFetch('/v1/me', { method: 'PATCH', body: patch }),
  exportMe: () => apiFetch('/v1/me/export'),
  deleteMe: () => apiFetch('/v1/me', { method: 'DELETE' }),
  getMyAuditLogs: (limit = 20) => apiFetch(`/v1/me/audit-logs?limit=${limit}`),
  listTokens: () => apiFetch('/v1/auth/tokens'),
  createToken: (name, editor = 'vscode') =>
    apiFetch('/v1/auth/tokens', { method: 'POST', body: { name, editor } }),
  revokeToken: (id) => apiFetch(`/v1/auth/tokens/${id}`, { method: 'DELETE' }),
  getOverview: (range = '365d') => apiFetch(`/v1/analytics/overview?range=${range}`),
  getProfile: (handle) => apiFetch(`/v1/users/${encodeURIComponent(handle)}`),
  listFriends: () => apiFetch('/v1/friends'),
  sendFriendRequest: (handle) =>
    apiFetch('/v1/friends/requests', { method: 'POST', body: { handle } }),
  respondFriendRequest: (friendshipId, action) =>
    apiFetch(`/v1/friends/requests/${friendshipId}`, {
      method: 'PATCH',
      body: { action }
    }),
  removeFriend: (friendUserId) =>
    apiFetch(`/v1/friends/${friendUserId}`, { method: 'DELETE' }),
  getFriendsFeed: (limit = 30) => apiFetch(`/v1/friends/feed?limit=${limit}`),
  reactToMilestone: (milestoneId, reactionType) =>
    apiFetch(`/v1/milestones/${milestoneId}/reactions`, {
      method: 'POST',
      body: { reactionType }
    }),
  getWeeklyLeaderboard: () => apiFetch('/v1/leaderboards/weekly'),
  listQuests: () => apiFetch('/v1/quests'),
  createQuest: (payload) => apiFetch('/v1/quests', { method: 'POST', body: payload }),
  joinQuest: (questId) => apiFetch(`/v1/quests/${questId}/join`, { method: 'POST' }),
  getPracticeSummary: () => apiFetch('/v1/practice/summary'),
  recordPracticeAttempt: (payload) =>
    apiFetch('/v1/practice/attempts', { method: 'POST', body: payload })
};

async function aiFetch(path, options = {}) {
  const res = await fetch(`${AI_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    },
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.detail || `AI service request failed (${res.status})`);
  }
  return data;
}

export const aiApi = {
  listTopics: () => aiFetch('/v1/practice/topics'),
  recommendTopics: (languageEdits) =>
    aiFetch('/v1/practice/recommend', {
      method: 'POST',
      body: { language_edits: languageEdits, limit: 6 }
    }),
  startSession: (topicId, limit = 3) =>
    aiFetch('/v1/practice/session', {
      method: 'POST',
      body: { topic_id: topicId, limit }
    }),
  gradeSession: (topicId, answers) =>
    aiFetch('/v1/practice/grade', {
      method: 'POST',
      body: { topic_id: topicId, answers }
    })
};
