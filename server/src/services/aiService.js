import dotenv from 'dotenv';
import { redact } from '../lib/redact.js';
import { HttpError } from '../lib/http.js';
dotenv.config();

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

// In-memory cache of resolved model per API key
const resolvedModelCache = new Map();

/**
 * Discovers the best supported Gemini model for the given API key.
 * Queries Google's ListModels endpoint to see what models this specific key can access,
 * resolving the error where gemini-1.5-flash is retired or not supported for v1beta.
 */
async function resolveWorkingGeminiModel(apiKey, requestedModel = '') {
  if (!apiKey) return 'gemini-2.5-flash';

  const cacheKey = `${apiKey}_${requestedModel || 'default'}`;
  if (resolvedModelCache.has(cacheKey)) {
    return resolvedModelCache.get(cacheKey);
  }

  const PREFERRED_MODELS = [
    'gemini-2.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-2.0-flash',
    'gemini-1.5-flash',
    'gemini-2.5-pro'
  ];

  try {
    const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }
    });

    if (listRes.ok) {
      const data = await listRes.json();
      const availableModels = (data.models || [])
        .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map(m => m.name.replace('models/', ''));

      // If user requested a model and it's available, use it
      const cleanReq = requestedModel?.trim();
      if (cleanReq && availableModels.includes(cleanReq)) {
        resolvedModelCache.set(cacheKey, cleanReq);
        return cleanReq;
      }

      // Check if any preferred models are in the list
      for (const pref of PREFERRED_MODELS) {
        if (availableModels.includes(pref)) {
          resolvedModelCache.set(cacheKey, pref);
          return pref;
        }
      }

      // Match any flash model
      const anyFlash = availableModels.find(m => m.includes('flash') && !m.includes('lite-preview'));
      if (anyFlash) {
        resolvedModelCache.set(cacheKey, anyFlash);
        return anyFlash;
      }

      // Match any gemini model
      const anyGemini = availableModels.find(m => m.includes('gemini'));
      if (anyGemini) {
        resolvedModelCache.set(cacheKey, anyGemini);
        return anyGemini;
      }

      if (availableModels.length > 0) {
        resolvedModelCache.set(cacheKey, availableModels[0]);
        return availableModels[0];
      }
    }
  } catch (err) {
    console.warn('Could not query ListModels, falling back to candidate probe:', err.message);
  }

  return requestedModel?.trim() || 'gemini-2.5-flash';
}

/**
 * Validates a user-supplied Gemini API key with dynamic Google ListModels discovery.
 */
export async function validateGeminiKey(key, requestedModel = '') {
  const activeKey = key?.trim() || GEMINI_API_KEY;
  if (!activeKey || activeKey.length < 10) {
    return { valid: false, error: 'Gemini API key is missing or too short.' };
  }

  try {
    // Step 1: Validate key directly using Google's ListModels endpoint (zero token cost)
    const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': activeKey }
    });

    if (!listRes.ok) {
      const err = await listRes.json().catch(() => ({}));
      const msg = err.error?.message || `Google API Error: HTTP ${listRes.status} ${listRes.statusText}`;
      return { valid: false, error: msg };
    }

    const data = await listRes.json();
    const availableModels = (data.models || [])
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => m.name.replace('models/', ''));

    if (availableModels.length === 0) {
      return {
        valid: false,
        error: 'API key is valid, but no text generation models are enabled on this Google AI Studio project.'
      };
    }

    // Step 2: Pick the best active model
    const PREFERRED_MODELS = [
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-2.0-flash',
      'gemini-1.5-flash',
      'gemini-2.5-pro'
    ];

    const cleanRequested = requestedModel?.trim();
    let targetModel = '';

    if (cleanRequested && availableModels.includes(cleanRequested)) {
      targetModel = cleanRequested;
    } else {
      targetModel = PREFERRED_MODELS.find(p => availableModels.includes(p)) ||
                    availableModels.find(m => m.includes('flash') && !m.includes('lite-preview')) ||
                    availableModels[0];
    }

    // Step 3: Test generateContent with targetModel
    const testList = [targetModel, ...availableModels.filter(m => m !== targetModel)].slice(0, 4);
    let probeErrMsg = '';

    for (const model of testList) {
      try {
        const probeRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': activeKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Ping' }] }]
          })
        });

        if (probeRes.ok) {
          resolvedModelCache.set(activeKey, model);
          const note = (cleanRequested && cleanRequested !== model)
            ? ` (${cleanRequested} was unavailable, using ${model})`
            : '';
          return {
            valid: true,
            model,
            availableModels: availableModels.slice(0, 8),
            message: `Gemini API key is active! Connected to Google ${model}${note}.`
          };
        } else {
          const errBody = await probeRes.json().catch(() => ({}));
          probeErrMsg = errBody.error?.message || `HTTP ${probeRes.status}`;
        }
      } catch (err) {
        probeErrMsg = err.message;
      }
    }

    return {
      valid: false,
      error: probeErrMsg || 'Could not generate content with available models for this key.'
    };
  } catch (err) {
    return {
      valid: false,
      error: err.message || 'Network error reaching Google Generative AI API.'
    };
  }
}

/**
 * Validates connection to local or containerized Ollama instance.
 */
export async function validateOllamaConnection({ baseUrl = 'http://localhost:11434', model = '' }) {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${cleanUrl}/api/tags`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(4000)
    });

    if (res.ok) {
      const data = await res.json();
      const models = (data.models || []).map(m => m.name);
      const activeModel = model || models[0] || 'llama3.2';
      const modelExists = models.some(m => m === activeModel || m.startsWith(activeModel + ':'));

      return {
        valid: true,
        baseUrl: cleanUrl,
        models,
        activeModel,
        modelExists,
        message: models.length > 0
          ? `Connected to Ollama! Found ${models.length} local model(s): ${models.slice(0, 3).join(', ')}${models.length > 3 ? '...' : ''}`
          : 'Connected to Ollama server, but no models found yet. Run `ollama pull llama3.2` to download one.'
      };
    }

    return {
      valid: false,
      error: `Ollama returned status ${res.status}: ${res.statusText}`
    };
  } catch (err) {
    return {
      valid: false,
      error: `Cannot reach Ollama at ${cleanUrl}. Make sure Ollama is running ('ollama serve' or Docker container).`
    };
  }
}

/**
 * Lists available models from the local Ollama instance.
 */
export async function listOllamaModels(baseUrl = 'http://localhost:11434') {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${cleanUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(3000)
    });
    if (res.ok) {
      const data = await res.json();
      return (data.models || []).map(m => ({
        name: m.name,
        size: m.size,
        modified_at: m.modified_at
      }));
    }
  } catch (_) {
    // Ollama unreachable: report no models.
  }
  return [];
}

/**
 * Intelligent AI Assistant service for Kyra.
 * Supports Ollama (local/docker), Google Gemini (cloud), or intelligent local heuristic fallback.
 */
export async function generateAiChatResponse({
  message,
  context = {},
  provider = 'ollama',
  apiKey = '',
  geminiModel = 'gemini-2.5-flash',
  ollamaUrl = 'http://localhost:11434',
  ollamaModel = 'llama3.2'
}) {
  const { projectName, currentTask, activeUser } = context;
  const systemInstruction = `You are Kyra AI, an intelligent agile project copilot and tech lead embedded in Kyra (a hybrid of Jira & GitHub designed for startups and university project teams).
You assist developers, students, and product leads with:
1. Breaking down features into actionable tasks and subtasks.
2. Technical implementation advice (React, Node.js, databases, REST APIs, architecture).
3. Code review, debugging, and git commit recommendations.
4. Estimating story points and setting realistic deadlines.
Be encouraging, concise, technically sound, and format responses with clean markdown and bullet points.`;

  // Redacted: messages and task titles can carry pasted credentials.
  const promptText = redact(`Project: ${projectName || 'Current Project'}
Current Task: ${currentTask ? currentTask.title + ' (' + currentTask.key + ')' : 'General inquiry'}
User: ${activeUser?.name || 'Developer'} (${activeUser?.role || 'Team Member'})
User Message: ${message}`);

  let errorMsg = null;

  // 1. If provider is Gemini, run Gemini first
  if (provider === 'gemini' || (apiKey?.trim() && provider !== 'ollama')) {
    const keyToUse = apiKey?.trim() || process.env.GEMINI_API_KEY || '';
    if (keyToUse) {
      try {
        const resolvedModel = await resolveWorkingGeminiModel(keyToUse, geminiModel);
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${resolvedModel}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keyToUse },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemInstruction}\n\n${promptText}` }]
              }
            ]
          })
        });

        if (res.ok) {
          const data = await res.json();
          const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (reply) return reply;
        } else {
          const errBody = await res.json().catch(() => ({}));
          const errMsg = errBody.error?.message || `HTTP ${res.status}`;
          console.warn(`Gemini API returned error (${resolvedModel}):`, errMsg);
          errorMsg = `Gemini API Error: ${errMsg}`;
        }
      } catch (err) {
        console.warn('Gemini API request failed:', err.message);
        errorMsg = `Gemini API Connection Failed: ${err.message}`;
      }
    } else {
      errorMsg = "Gemini API key is missing. Please add it in Settings.";
    }
  }

  // 2. If provider is Ollama (or fallback)
  if (provider === 'ollama' || (provider !== 'gemini' && !apiKey && ollamaUrl)) {
    try {
      const cleanUrl = (ollamaUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '');
      const modelToUse = ollamaModel || process.env.OLLAMA_MODEL || 'llama3.2';

      const res = await fetch(`${cleanUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelToUse,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: promptText }
          ],
          stream: false
        }),
        signal: AbortSignal.timeout(30000)
      });

      if (res.ok) {
        const data = await res.json();
        const reply = data.message?.content;
        if (reply) return reply;
      } else {
        errorMsg = `Ollama Error: Status ${res.status}`;
      }
    } catch (err) {
      console.warn('Ollama request failed:', err.message);
      errorMsg = `Ollama Connection Failed: Ensure Ollama is running at ${ollamaUrl}.`;
    }
  }

  // If there was an error with the strictly chosen provider, return the error instead of fallback greeting
  if (errorMsg && (provider === 'gemini' || provider === 'ollama')) {
    return `⚠️ **${provider === 'gemini' ? 'Google Gemini' : 'Ollama'} Engine Offline**\n\n${errorMsg}\n\nPlease check your Settings or switch your active AI engine.`;
  }

  // 3. Smart Context-Aware Fallback Engine
  return generateIntelligentFallback(message, context);
}

/**
 * Decomposes a feature or user story into structured tasks for the Kanban board.
 */
export async function breakDownFeatureWithAi({
  featureDescription,
  provider = 'ollama',
  apiKey = '',
  geminiModel = 'gemini-2.5-flash',
  ollamaUrl = 'http://localhost:11434',
  ollamaModel = 'llama3.2'
}) {
  const prompt = `You are Kyra AI. Break down the following software feature into 3 to 5 realistic, granular development tasks.
Feature: "${redact(featureDescription)}"
Return ONLY valid JSON matching this exact format:
{
  "tasks": [
    {
      "title": "Short descriptive title",
      "description": "Clear acceptance criteria and technical implementation instructions.",
      "priority": "LOW" | "MEDIUM" | "HIGH" | "URGENT",
      "type": "FEATURE" | "TASK" | "BUG",
      "storyPoints": 1 | 2 | 3 | 5 | 8,
      "subtasks": ["Step 1", "Step 2", "Step 3"]
    }
  ]
}`;

  // 1. If provider is Gemini, run Gemini
  if (provider === 'gemini' || (apiKey?.trim() && provider !== 'ollama')) {
    const keyToUse = apiKey?.trim() || process.env.GEMINI_API_KEY || '';
    if (keyToUse) {
      try {
        const resolvedModel = await resolveWorkingGeminiModel(keyToUse, geminiModel);
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${resolvedModel}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keyToUse },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        });

        if (res.ok) {
          const data = await res.json();
          const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (jsonText) {
            const parsed = JSON.parse(jsonText);
            if (Array.isArray(parsed.tasks)) return parsed.tasks;
          }
        } else {
          const errBody = await res.json().catch(() => ({}));
          console.warn(`Gemini breakdown failed (${resolvedModel}):`, errBody.error?.message);
        }
      } catch (err) {
        console.warn('Gemini task breakdown failed:', err.message);
      }
    }
  }

  // 2. If provider is Ollama
  if (provider === 'ollama' || (!apiKey && ollamaUrl)) {
    try {
      const cleanUrl = (ollamaUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '');
      const modelToUse = ollamaModel || process.env.OLLAMA_MODEL || 'llama3.2';

      const res = await fetch(`${cleanUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelToUse,
          messages: [{ role: 'user', content: prompt }],
          format: 'json',
          stream: false
        }),
        signal: AbortSignal.timeout(35000)
      });

      if (res.ok) {
        const data = await res.json();
        const jsonText = data.message?.content;
        if (jsonText) {
          const parsed = JSON.parse(jsonText);
          if (Array.isArray(parsed.tasks)) return parsed.tasks;
        }
      }
    } catch (err) {
      console.warn('Ollama task breakdown failed:', err.message);
    }
  }

  return generateHeuristicTasks(featureDescription);
}

/**
 * Generates a clean git commit message and summary based on changed files and linked task.
 */
export async function suggestCommitMessage({ taskTitle, taskKey, changedFiles }) {
  const fileNames = Array.isArray(changedFiles) ? changedFiles.join(', ') : 'modified files';
  return `feat(${taskKey || 'core'}): ${taskTitle || 'update components'} [fixes ${taskKey || ''}]\n\n- Updated ${fileNames}\n- Verified unit tests and layout compatibility\n- Completed acceptance criteria`;
}

// Heuristic fallback response generator
function generateIntelligentFallback(message, context) {
  const lower = message.toLowerCase();
  const userName = context.activeUser?.name || 'there';
  const task = context.currentTask;

  if (lower.includes('task') && (lower.includes('break') || lower.includes('create') || lower.includes('generate'))) {
    return `Hello ${userName}! 👋 I can instantly break down this feature into actionable Kanban tasks for you.

Here is a recommended agile structure:
1. **Design & Schema Definition**: Define database models, validation rules, and API contracts.
2. **Backend API Implementation**: Build REST endpoints, handle authentication, and write service tests.
3. **Frontend Component & State**: Construct the UI with responsive states, loading spinners, and error alerts.
4. **Integration & Code Commit**: Link the commit using \`fixes #${task ? task.key : 'TASK-ID'}\` to automatically mark the card Done!

👉 *Tip: You can also use the **"AI Task Generator"** button on the Kanban board to auto-create cards in 1 click!*`;
  }

  if (lower.includes('commit') || lower.includes('github') || lower.includes('git') || lower.includes('upload')) {
    return `### DevOrbit Git & Commit Workflow 🚀

In DevOrbit, your code is directly tied to task progress:
1. Open the **Code Repository** tab in your project.
2. Click **"New Commit / Upload"** or select a file to edit.
3. Choose the task you worked on (e.g., \`${task ? task.key : 'DEV-101'}\`).
4. Enter your commit message and click **"Commit Changes"**.

⚡ **Magic Automation**: DevOrbit will automatically transition the task to **"DONE"**, record your commit hash, author name, and attach the code diff right onto the task card!`;
  }

  if (lower.includes('bug') || lower.includes('error') || lower.includes('debug')) {
    return `### 🔍 Debugging Assistant for ${context.projectName || 'your project'}

Here is a quick checklist to diagnose and resolve the issue:
1. **Console & Network Inspection**: Check the browser DevTools Console for uncaught exceptions and the Network tab for non-200 responses.
2. **Server Logs**: Verify API payload structures in \`server/src/routes/\` and check database queries.
3. **Reproduce with Minimal State**: Isolate whether the bug comes from state desynchronization or a missing field in the request body.

Would you like me to generate a bug ticket with reproduction steps for your team board?`;
  }

  if (lower.includes('college') || lower.includes('university') || lower.includes('student') || lower.includes('startup')) {
    return `🎓 **Tailored for University Teams & Startups**:
DevOrbit removes the clutter of legacy tools like Jira:
- **No Complex Configuration**: Instant Kanban boards with zero admin overhead.
- **Unified Code & Tasks**: No need to fiddle with external webhooks — upload code or commit diffs directly in your workspace.
- **Built-in Team Chat**: Keep everyone synced without juggling 5 different apps.
- **Sprint Clarity**: Clear story points, progress bars, and automated activity logs.`;
  }

  if (task) {
    return `I see you are viewing **[${task.key}] ${task.title}**!
- **Status**: \`${task.status}\` | **Priority**: \`${task.priority}\`
- **Story Points**: ${task.storyPoints || 3} pts

💡 **Next Step**: You can implement this feature, head over to the **Code** tab, and commit your code referencing \`${task.key}\` to mark it finished. Let me know if you need code snippets or architecture suggestions!`;
  }

  return `Hi ${userName}! I'm **Orbit AI**, your project copilot. 🤖

I'm here to help you and your team deliver top-tier software:
- 📋 **Break down user stories** into Kanban tasks & acceptance criteria
- 💻 **Review code** and structure clean Git commit messages
- 🎯 **Plan milestones** and track team velocity
- 💬 **Answer technical questions** across fullstack web development

What are you working on today?`;
}

function generateHeuristicTasks(featureDescription) {
  const desc = featureDescription.trim();
  return [
    {
      title: `Architect & Design: ${desc.slice(0, 45)}`,
      description: `Establish data models, API endpoints, and interface wireframes for ${desc}.`,
      priority: 'HIGH',
      type: 'FEATURE',
      storyPoints: 3,
      subtasks: [
        'Document API contract & payload schema',
        'Design UI mockups & component layout',
        'Review architecture with team lead'
      ]
    },
    {
      title: `Implement Backend Logic & Database APIs`,
      description: `Create secure REST endpoints and database queries supporting ${desc}.`,
      priority: 'MEDIUM',
      type: 'TASK',
      storyPoints: 5,
      subtasks: [
        'Build controllers and validation middleware',
        'Connect Prisma / database operations',
        'Write integration test for happy & error paths'
      ]
    },
    {
      title: `Build Responsive Frontend UI Components`,
      description: `Develop intuitive user interface, reactive state handling, and error feedback for ${desc}.`,
      priority: 'MEDIUM',
      type: 'FEATURE',
      storyPoints: 3,
      subtasks: [
        'Construct interactive React components',
        'Connect API client with loading and error states',
        'Validate responsiveness on mobile and desktop'
      ]
    },
    {
      title: `Testing, Code Review & Commit Verification`,
      description: `Perform end-to-end verification, upload code commit, and close out ${desc}.`,
      priority: 'LOW',
      type: 'TASK',
      storyPoints: 2,
      subtasks: [
        'Perform cross-browser testing',
        'Commit source code linking task ID to auto-resolve',
        'Demo completed deliverable to stakeholders'
      ]
    }
  ];
}

/**
 * One completion from the configured provider, for features that need a real
 * model or nothing (no canned fallback). The prompt is redacted here.
 *
 * @returns {Promise<string>} the reply text
 * @throws {HttpError} 503 when no provider answered
 */
export async function callModel({ system, prompt, provider = 'ollama', apiKey = '', geminiModel = 'gemini-2.5-flash', ollamaUrl, ollamaModel }) {
  const text = redact(prompt);
  if (provider === 'gemini' || (apiKey?.trim() && provider !== 'ollama')) {
    const key = apiKey?.trim() || process.env.GEMINI_API_KEY || '';
    if (key) {
      try {
        const model = await resolveWorkingGeminiModel(key, geminiModel);
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: `${system}\n\n${text}` }] }] }),
          signal: AbortSignal.timeout(60000)
        });
        const reply = res.ok ? (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text : null;
        if (reply) return reply;
      } catch (err) {
        console.warn('Gemini call failed:', err.message);
      }
    }
  }
  if (provider === 'ollama' || (!apiKey && ollamaUrl)) {
    try {
      const base = (ollamaUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel || process.env.OLLAMA_MODEL || 'llama3.2',
          messages: [{ role: 'system', content: system }, { role: 'user', content: text }],
          stream: false
        }),
        signal: AbortSignal.timeout(60000)
      });
      const reply = res.ok ? (await res.json()).message?.content : null;
      if (reply) return reply;
    } catch (err) {
      console.warn('Ollama call failed:', err.message);
    }
  }
  throw new HttpError(503, 'No AI engine answered. Check the AI provider in Settings.');
}
