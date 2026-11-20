/**
 * Kyra — API Client
 * Central HTTP request layer for all server communication.
 */

const API_BASE = '/api';

function getAuthToken() {
  return localStorage.getItem('kyra_token') || '';
}

function getAuthUser() {
  try {
    const raw = localStorage.getItem('kyra_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// ── Base Request ────────────────────────────────────────────────────────────
async function request(endpoint, options = {}) {
  const token = getAuthToken();
  const authUser = getAuthUser();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(authUser?.role ? { 'x-user-role': authUser.role } : {}),
    ...(authUser?.id ? { 'x-user-id': authUser.id } : {}),
    ...(authUser?.email ? { 'x-user-email': authUser.email } : {}),
    ...options.headers
  };

  const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });

  if (!res.ok) {
    let errorMsg = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson.error) errorMsg = errJson.error;
    } catch { /* empty */ }
    throw new Error(errorMsg);
  }

  return res.json();
}

// ── API Surface ─────────────────────────────────────────────────────────────
export const api = {

  // ── Auth & Profile ────────────────────────────────────────────────────────
  login: (email, password) => request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  }),
  register: (data) => request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  getMe: () => request('/auth/me'),
  updateProfile: (data) => request('/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  deleteProfile: () => request('/auth/profile', { method: 'DELETE' }),

  // ── Projects ──────────────────────────────────────────────────────────────
  getProjects:   ()       => request('/projects'),
  getProject:    (id)     => request(`/projects/${id}`),
  createProject: (data)   => request('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id, data) => request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProject: (id)     => request(`/projects/${id}`, { method: 'DELETE' }),
  getTimeline:   (id)     => request(`/projects/${id}/timeline`),
  getActivity:   (id)     => request(`/projects/${id}/activity`),

  // ── Project Members ───────────────────────────────────────────────────────
  getProjectMembers: (projectId) => request(`/projects/${projectId}/members`),
  addProjectMember:  (projectId, data) => request(`/projects/${projectId}/members`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  updateProjectMemberRole: (projectId, memberId, role) =>
    request(`/projects/${projectId}/members/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role })
    }),
  removeProjectMember: (projectId, memberId) =>
    request(`/projects/${projectId}/members/${memberId}`, { method: 'DELETE' }),
  resendProjectInvite: (projectId, memberId, data = {}) =>
    request(`/projects/${projectId}/members/${memberId}/resend`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  // ── Tasks ─────────────────────────────────────────────────────────────────
  getTasks: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/tasks${query ? `?${query}` : ''}`);
  },
  getTask:          (id)       => request(`/tasks/${id}`),
  createTask:       (data)     => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateTask:       (id, data) => request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateTaskStatus: (id, status, order) => request(`/tasks/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status, order })
  }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  // ── Subtasks ──────────────────────────────────────────────────────────────
  addSubtask: (taskId, title) => request(`/tasks/${taskId}/subtasks`, {
    method: 'POST',
    body: JSON.stringify({ title })
  }),
  updateSubtask: (subtaskId, data) => request(`/tasks/subtasks/${subtaskId}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  deleteSubtask: (subtaskId) => request(`/tasks/subtasks/${subtaskId}`, { method: 'DELETE' }),

  // ── Comments ──────────────────────────────────────────────────────────────
  addComment: (taskId, content, userId) => request(`/tasks/${taskId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content, userId })
  }),

  // ── Commits ───────────────────────────────────────────────────────────────
  getCommits: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/commits${query ? `?${query}` : ''}`);
  },
  createCommit: (data) => request('/commits', { method: 'POST', body: JSON.stringify(data) }),

  // ── Repository Files ──────────────────────────────────────────────────────
  getRepoFiles:       (projectId)       => request(`/repo/${projectId}/files`),
  getRepoFileContent: (projectId, path) => request(`/repo/${projectId}/file?path=${encodeURIComponent(path)}`),
  saveRepoFile:       (projectId, data) => request(`/repo/${projectId}/file`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),
  deleteRepoFile: (projectId, path) => request(`/repo/${projectId}/file?path=${encodeURIComponent(path)}`, {
    method: 'DELETE'
  }),
  importRepoWorkspace: (projectId, payload) => request(`/repo/${projectId}/import`, {
    method: 'POST',
    body: JSON.stringify(payload)
  }),

  // ── Team Chat ─────────────────────────────────────────────────────────────
  getChatMessages: (projectId)       => request(`/chat/${projectId}`),
  sendChatMessage: (projectId, data) => request(`/chat/${projectId}`, {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  // ── AI Copilot ────────────────────────────────────────────────────────────
  getAiHeaders: () => {
    const provider    = localStorage.getItem('kyra_ai_provider') || 'ollama';
    const geminiKey   = localStorage.getItem('kyra_gemini_key') || '';
    const geminiModel = localStorage.getItem('kyra_gemini_model') || 'gemini-2.5-flash';
    const ollamaUrl   = localStorage.getItem('kyra_ollama_url') || 'http://localhost:11434';
    const ollamaModel = localStorage.getItem('kyra_ollama_model') || 'llama3.2';

    const headers = {
      'x-ai-provider': provider,
      'x-ollama-url': ollamaUrl,
      'x-ollama-model': ollamaModel,
      'x-gemini-model': geminiModel,
    };
    if (geminiKey) headers['x-gemini-key'] = geminiKey;
    return headers;
  },

  aiChat: (message, context) => {
    return request('/ai/chat', {
      method: 'POST',
      headers: api.getAiHeaders(),
      body: JSON.stringify({ message, context })
    });
  },
  aiBreakdown: (featureDescription, projectId, autoCreate = false, defaultAssigneeId) => {
    return request('/ai/breakdown', {
      method: 'POST',
      headers: api.getAiHeaders(),
      body: JSON.stringify({ featureDescription, projectId, autoCreate, defaultAssigneeId })
    });
  },
  aiSuggestCommit: (data) => {
    return request('/ai/suggest-commit', {
      method: 'POST',
      headers: api.getAiHeaders(),
      body: JSON.stringify(data)
    });
  },
  testGeminiKey: (key, model) => request('/ai/test-key', {
    method: 'POST',
    body: JSON.stringify({ key, model })
  }),
  testOllama: (baseUrl, model) => request('/ai/test-ollama', {
    method: 'POST',
    body: JSON.stringify({ baseUrl, model })
  }),
  getOllamaModels: (baseUrl) => {
    const query = baseUrl ? `?baseUrl=${encodeURIComponent(baseUrl)}` : '';
    return request(`/ai/ollama/models${query}`);
  },
  getAiStatus: () => {
    return request('/ai/status', {
      headers: api.getAiHeaders()
    });
  },

  // ── Users ─────────────────────────────────────────────────────────────────
  getUsers:   ()     => request('/users'),
  createUser: (data) => request('/users', { method: 'POST', body: JSON.stringify(data) }),
};
