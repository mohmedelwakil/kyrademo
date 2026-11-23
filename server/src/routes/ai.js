import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  suggestCommitMessage,
  validateGeminiKey,
  validateOllamaConnection,
  listOllamaModels
} from '../services/aiService.js';
import * as aiTaskService from '../services/aiTaskService.js';
import * as aiChatService from '../services/aiChatService.js';
import * as aiMergeService from '../services/aiMergeService.js';
import { config } from '../config/index.js';
import { asyncHandler, validate, badRequest } from '../lib/http.js';
import { requireProject, requirePermission, fromBody, fromBranch } from '../middleware/project.js';
import { zType, zPriority } from '../lib/taskRules.js';

const router = express.Router();

// AI calls are expensive — cap per user.
router.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => req.user?.id || req.ip,
    message: { error: 'AI rate limit reached. Please wait a moment.' }
  })
);

/**
 * Reject Ollama URLs pointing anywhere except the configured allowlist.
 * Prevents the server being used as an SSRF proxy via the x-ollama-url header.
 */
function safeOllamaUrl(raw) {
  const candidate = raw || config.ai.ollamaBaseUrl;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw badRequest('Invalid Ollama URL');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw badRequest('Ollama URL must use http or https');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!config.ai.ollamaAllowedHosts.includes(host)) {
    throw badRequest(`Ollama host "${host}" is not allowed. Add it to OLLAMA_ALLOWED_HOSTS on the server.`);
  }
  return url.origin;
}

const PROVIDERS = new Set(['ollama', 'gemini', 'local']);

function getAiConfig(req) {
  const rawProvider = String(req.headers['x-ai-provider'] || config.ai.defaultProvider).toLowerCase();
  const provider = PROVIDERS.has(rawProvider) ? rawProvider : 'ollama';
  let ollamaUrl;
  try {
    ollamaUrl = safeOllamaUrl(req.headers['x-ollama-url']);
  } catch (err) {
    // Only fatal when Ollama is the chosen provider; otherwise fall back to the server default.
    if (provider === 'ollama') throw err;
    ollamaUrl = safeOllamaUrl(config.ai.ollamaBaseUrl);
  }
  return {
    provider,
    // A user's own Gemini key may be supplied per request; it is never stored or logged server-side.
    apiKey: String(req.headers['x-gemini-key'] || config.ai.geminiApiKey || '').slice(0, 200),
    geminiModel: String(req.headers['x-gemini-model'] || config.ai.geminiModel).slice(0, 80),
    ollamaUrl,
    ollamaModel: String(req.headers['x-ollama-model'] || config.ai.ollamaModel).slice(0, 80)
  };
}

// ── Schemas ──────────────────────────────────────────────────────────────────
const chatSchema = z.object({
  message: z.string().trim().min(1).max(8000),
  projectId: z.string().min(1).optional(),
  taskId: z.string().min(1).optional()
});

const breakdownSchema = z.object({
  featureDescription: z.string().trim().min(3).max(8000),
  projectId: z.string().min(1)
});

const approveSchema = z.object({
  projectId: z.string().min(1),
  defaultAssigneeId: z.string().min(1).nullable().optional(),
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        description: z.string().max(20000).optional(),
        priority: zPriority.catch('MEDIUM'),
        type: zType.catch('FEATURE'),
        storyPoints: z.coerce.number().catch(3),
        assigneeId: z.string().min(1).nullable().optional(),
        subtasks: z
          .array(z.union([z.string().trim().min(1).max(200), z.object({ title: z.string().trim().min(1).max(200) })]))
          .max(30)
          .default([])
      })
    )
    .min(1)
    .max(30)
});

const suggestCommitSchema = z.object({
  taskTitle: z.string().max(300).optional(),
  taskKey: z.string().max(40).optional(),
  changedFiles: z.array(z.string().max(1024)).max(200).optional()
});

// ── Routes ───────────────────────────────────────────────────────────────────

// Copilot chat. Context is built SERVER-SIDE from the caller's memberships —
// the client can no longer inject arbitrary "context" (other projects' tasks, other users).
router.post(
  '/chat',
  validate(chatSchema),
  asyncHandler(async (req, res) => {
    res.json(await aiChatService.chat(req.user, req.body, getAiConfig(req)));
  })
);

// Generate a task breakdown PREVIEW. Never writes to the database (human-in-the-loop).
router.post(
  '/breakdown',
  validate(breakdownSchema),
  requireProject(fromBody('projectId')),
  requirePermission('ai:use'),
  asyncHandler(async (req, res) => {
    res.json(await aiTaskService.preview(req.projectId, req.body.featureDescription, getAiConfig(req)));
  })
);

// Approve reviewed AI-generated tasks onto the board — Admin/Owner only.
// The client sends back exactly the (possibly edited) tasks the human reviewed.
router.post(
  '/breakdown/approve',
  validate(approveSchema),
  requireProject(fromBody('projectId')),
  requirePermission('ai:approve'),
  asyncHandler(async (req, res) => {
    res.status(201).json(await aiTaskService.approve(req.actor, req.projectId, req.body));
  })
);

// Suggest a conventional commit message
router.post(
  '/suggest-commit',
  validate(suggestCommitSchema),
  asyncHandler(async (req, res) => {
    const { apiKey } = getAiConfig(req);
    const suggestion = await suggestCommitMessage({ ...req.body, apiKey });
    res.json({ suggestion });
  })
);

// Propose a combined version of one conflicting file. A preview only: the admin
// reviews it in the merge dialog, and merging re-checks it.
router.post(
  '/merge-proposal/:branchId',
  validate(z.object({ path: z.string().min(1).max(1024) })),
  requireProject(fromBranch('branchId')),
  requirePermission('branch:merge-main'),
  asyncHandler(async (req, res) => {
    res.json(await aiMergeService.propose(req.branch.id, req.body.path, getAiConfig(req)));
  })
);

// Test a Gemini API key
router.post(
  '/test-key',
  asyncHandler(async (req, res) => {
    const key = String(req.body?.key || req.headers['x-gemini-key'] || config.ai.geminiApiKey || '').slice(0, 200);
    const model = String(req.body?.model || req.headers['x-gemini-model'] || config.ai.geminiModel).slice(0, 80);
    res.json(await validateGeminiKey(key, model));
  })
);

// Test Ollama connection & list models (allowlisted hosts only)
router.post(
  '/test-ollama',
  asyncHandler(async (req, res) => {
    const baseUrl = safeOllamaUrl(req.body?.baseUrl || req.headers['x-ollama-url']);
    const model = String(req.body?.model || req.headers['x-ollama-model'] || config.ai.ollamaModel).slice(0, 80);
    res.json(await validateOllamaConnection({ baseUrl, model }));
  })
);

router.get(
  '/ollama/models',
  asyncHandler(async (req, res) => {
    const baseUrl = safeOllamaUrl(req.query.baseUrl || req.headers['x-ollama-url']);
    res.json({ models: await listOllamaModels(baseUrl) });
  })
);

// AI provider status
router.get(
  '/status',
  asyncHandler(async (req, res) => {
    const { provider, apiKey, ollamaUrl, ollamaModel } = getAiConfig(req);
    let ollamaStatus = null;
    if (provider === 'ollama' || (!apiKey && ollamaUrl)) {
      ollamaStatus = await validateOllamaConnection({ baseUrl: ollamaUrl, model: ollamaModel });
    }
    res.json({
      provider,
      ollamaAvailable: ollamaStatus?.valid || false,
      ollamaModels: ollamaStatus?.models || [],
      hasGeminiKey: Boolean(apiKey && apiKey.length > 5),
      mode: ollamaStatus?.valid
        ? `Ollama Local AI (${ollamaModel || 'llama3.2'})`
        : apiKey
          ? 'Google Gemini Live AI (Cloud)'
          : 'Kyra Smart Engine (Intelligent Local AI)'
    });
  })
);


export default router;
