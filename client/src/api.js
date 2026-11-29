/**
 * Kyra — API Client
 * Central HTTP request layer for all server communication.
 */

const API_BASE = '/api';

function getAuthToken() {
  return localStorage.getItem('kyra_token') || '';
}

/** Thrown for non-2xx responses; carries the HTTP status for permission-aware UI. */
export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// ── Base Request ────────────────────────────────────────────────────────────
async function request(endpoint, options = {}) {
  const token = getAuthToken();
  // Identity and role are derived server-side from the JWT only — no client role headers.
  const headers = {
    'Content-Type': 'application/json',
    'x-kyra-client': 'web',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  const res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });

  if (!res.ok) {
    let errorMsg = `HTTP ${res.status}`;
    let details;
    try {
      const errJson = await res.json();
      if (errJson.error) errorMsg = errJson.error;
      details = errJson.details;
    } catch { /* empty */ }
    // Expired/invalid session anywhere except the credential endpoints → global logout.
    if (res.status === 401 && token && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/register')) {
      window.dispatchEvent(new CustomEvent('kyra:unauthorized'));
    }
    throw new ApiError(errorMsg, res.status, details);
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
  getProjectPermissions: (id) => request(`/projects/${id}/permissions`),
  /** Owner only. Returns the new extension state; the old code stops working at once. */
  regenerateConnectionCode: (id) => request(`/projects/${id}/regenerate-code`, { method: 'POST' }),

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
  // Author is the authenticated user (server-side); the legacy userId arg is ignored.
  // ── Task ↔ file links (shared through the server) ─────────────────────────
  linkTaskFile: (taskId, path) => request(`/tasks/${taskId}/file-links`, {
    method: 'POST',
    body: JSON.stringify({ path })
  }),
  unlinkTaskFile: (taskId, path) =>
    request(`/tasks/${taskId}/file-links?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),

  addComment: (taskId, content) => request(`/tasks/${taskId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content })
  }),

  // ── Commits ───────────────────────────────────────────────────────────────
  // ── Branches ──────────────────────────────────────────────────────────────
  getBranches: (projectId) => request(`/commits/branches?projectId=${encodeURIComponent(projectId)}`),
  createBranch: (projectId, name, fromCommitHash) => request('/branches', {
    method: 'POST',
    body: JSON.stringify({ projectId, name, ...(fromCommitHash ? { fromCommitHash } : {}) })
  }),
  requestMerge: (branchId) => request(`/branches/${branchId}/request-merge`, { method: 'POST' }),
  // A 409 carries err.details.conflicts: [{ path, mainContent, branchContent }].
  mergeBranch: (branchId, resolutions = {}) => request(`/branches/${branchId}/merge`, {
    method: 'POST',
    body: JSON.stringify({ resolutions })
  }),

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

  // Server builds the AI context from projectId/taskId after checking membership.
  aiChat: (message, { projectId, taskId } = {}) => {
    return request('/ai/chat', {
      method: 'POST',
      headers: api.getAiHeaders(),
      body: JSON.stringify({ message, projectId, taskId })
    });
  },
  // Generates a PREVIEW only — nothing is written until an admin approves.
  aiBreakdown: (featureDescription, projectId) => {
    return request('/ai/breakdown', {
      method: 'POST',
      headers: api.getAiHeaders(),
      body: JSON.stringify({ featureDescription, projectId })
    });
  },
  // Persist exactly the human-reviewed tasks (Admin/Owner only).
  approveAiTasks: (projectId, tasks, defaultAssigneeId) => {
    return request('/ai/breakdown/approve', {
      method: 'POST',
      body: JSON.stringify({ projectId, tasks, defaultAssigneeId: defaultAssigneeId || null })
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

  // Proposed combined version of one conflicting file. Preview only.
  aiMergeProposal: (branchId, path) => request(`/ai/merge-proposal/${branchId}`, {
    method: 'POST',
    headers: api.getAiHeaders(),
    body: JSON.stringify({ path })
  }),

  // ── Notifications (the caller's own) ──────────────────────────────────────
  getNotifications: () => request('/notifications'),
  markNotificationsRead: (ids) => request('/notifications/read', { method: 'POST', body: JSON.stringify(ids ? { ids } : {}) }),

  // ── Blockers ──────────────────────────────────────────────────────────────
  getBlockers: (projectId) => request(`/blockers?projectId=${encodeURIComponent(projectId)}`),
  reportBlocker: (data) => request('/blockers', { method: 'POST', body: JSON.stringify(data) }),
  resolveBlocker: (id) => request(`/blockers/${id}/resolve`, { method: 'POST' }),

  // ── Sprints ───────────────────────────────────────────────────────────────
  getSprints: (projectId) => request(`/sprints?projectId=${encodeURIComponent(projectId)}`),
  createSprint: (data) => request('/sprints', { method: 'POST', body: JSON.stringify(data) }),
  updateSprint: (id, data) => request(`/sprints/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  startSprint: (id) => request(`/sprints/${id}/start`, { method: 'POST' }),
  completeSprint: (id, carryOverTo = null) => request(`/sprints/${id}/complete`, { method: 'POST', body: JSON.stringify({ carryOverTo }) }),
  deleteSprint: (id) => request(`/sprints/${id}`, { method: 'DELETE' }),

  // ── Workload rebalancing: suggestion, then only the kept moves ────────────
  getRebalance: (projectId) => request(`/projects/${projectId}/rebalance`),
  applyRebalance: (projectId, moves) => request(`/projects/${projectId}/rebalance`, { method: 'POST', body: JSON.stringify({ moves }) }),

  // ── Users ─────────────────────────────────────────────────────────────────
  getUsers: () => request('/users'),

  // ── GitHub-Style Repositories ─────────────────────────────────────────────
  getRepositories: (params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/repositories${query ? `?${query}` : ''}`);
  },
  createRepository: (data) =>
    request('/repositories', { method: 'POST', body: JSON.stringify(data) }),
  acceptRepositoryInvite: (id) =>
    request(`/repositories/${id}/accept-invite`, { method: 'POST' }),
  declineRepositoryInvite: (id) =>
    request(`/repositories/${id}/decline-invite`, { method: 'POST' }),
  getRepository: (id, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/repositories/${id}${query ? `?${query}` : ''}`);
  },
  updateRepository: (id, data) =>
    request(`/repositories/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteRepository: (id) =>
    request(`/repositories/${id}`, { method: 'DELETE' }),

  getRepositoryFiles: (id, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/repositories/${id}/files${query ? `?${query}` : ''}`);
  },
  getRepositoryFile: (id, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/repositories/${id}/file${query ? `?${query}` : ''}`);
  },
  saveRepositoryFile: (id, data) =>
    request(`/repositories/${id}/file`, { method: 'POST', body: JSON.stringify(data) }),
  deleteRepositoryFile: (id, path) =>
    request(`/repositories/${id}/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),

  createRepositoryBranch: (id, data) =>
    request(`/repositories/${id}/branches`, { method: 'POST', body: JSON.stringify(data) }),

  pullRepository: (id, data = {}) =>
    request(`/repositories/${id}/pull`, { method: 'POST', body: JSON.stringify(data) }),
  pushRepository: (id, data) =>
    request(`/repositories/${id}/push`, { method: 'POST', body: JSON.stringify(data) }),
  syncRepositoryAction: (id, data) =>
    request(`/repositories/${id}/sync-action`, { method: 'POST', body: JSON.stringify(data) }),
  regenerateRepoSyncCode: (id) =>
    request(`/repositories/${id}/regenerate-code`, { method: 'POST' }),

  getPullRequests: (id, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/repositories/${id}/pull-requests${query ? `?${query}` : ''}`);
  },
  getPullRequest: (id, prId) =>
    request(`/repositories/${id}/pull-requests/${prId}`),
  createPullRequest: (id, data) =>
    request(`/repositories/${id}/pull-requests`, { method: 'POST', body: JSON.stringify(data) }),
  mergePullRequest: (id, prId, data = {}) =>
    request(`/repositories/${id}/pull-requests/${prId}/merge`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  closePullRequest: (id, prId) =>
    request(`/repositories/${id}/pull-requests/${prId}/close`, { method: 'POST' }),

  getRepositoryActivity: (id, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return request(`/repositories/${id}/activity${query ? `?${query}` : ''}`);
  },

  getRepositoryCollaborators: (id) =>
    request(`/repositories/${id}/collaborators`),
  inviteRepositoryCollaborator: (id, data) =>
    request(`/repositories/${id}/collaborators`, { method: 'POST', body: JSON.stringify(data) }),
  updateRepositoryCollaboratorRole: (id, memberId, role) =>
    request(`/repositories/${id}/collaborators/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role })
    }),
  removeRepositoryCollaborator: (id, memberId) =>
    request(`/repositories/${id}/collaborators/${memberId}`, { method: 'DELETE' }),
};
