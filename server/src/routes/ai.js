import express from 'express';
import {
  generateAiChatResponse,
  breakDownFeatureWithAi,
  suggestCommitMessage,
  validateGeminiKey,
  validateOllamaConnection,
  listOllamaModels
} from '../services/aiService.js';
import prisma from '../prisma.js';

const router = express.Router();

// Helper to extract AI config from headers or body
const getAiConfig = (req) => {
  const provider    = req.headers['x-ai-provider'] || req.body?.provider || process.env.AI_PROVIDER || 'ollama';
  const apiKey      = req.headers['x-gemini-key'] || req.body?.apiKey || process.env.GEMINI_API_KEY || '';
  const geminiModel = req.headers['x-gemini-model'] || req.body?.geminiModel || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const ollamaUrl   = req.headers['x-ollama-url'] || req.body?.ollamaUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const ollamaModel = req.headers['x-ollama-model'] || req.body?.ollamaModel || process.env.OLLAMA_MODEL || 'llama3.2';
  return { provider, apiKey, geminiModel, ollamaUrl, ollamaModel };
};

// AI Chatbot Assistant endpoint
router.post('/chat', async (req, res) => {
  try {
    const { message, context = {} } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const aiConfig = getAiConfig(req);
    const reply = await generateAiChatResponse({ message, context, ...aiConfig });
    res.json({
      reply,
      provider: aiConfig.provider,
      isLive: true
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Break down a feature into Kanban tasks
router.post('/breakdown', async (req, res) => {
  try {
    const { featureDescription, projectId, autoCreate = false, defaultAssigneeId } = req.body;
    if (!featureDescription) {
      return res.status(400).json({ error: 'featureDescription is required' });
    }

    let project = null;
    if (projectId) {
      project = await prisma.project.findUnique({ where: { id: projectId } });
    }

    const aiConfig = getAiConfig(req);
    const generatedTasks = await breakDownFeatureWithAi({
      featureDescription,
      projectKey: project?.key || 'TASK',
      ...aiConfig
    });

    // If autoCreate is true and projectId is present, insert into database directly
    if (autoCreate && projectId) {
      const createdTasks = [];
      const currentCount = await prisma.task.count({ where: { projectId } });

      for (let i = 0; i < generatedTasks.length; i++) {
        const item = generatedTasks[i];
        const nextKey = `${project?.key || 'TASK'}-${101 + currentCount + i}`;

        const created = await prisma.task.create({
          data: {
            key: nextKey,
            title: item.title,
            description: item.description,
            priority: item.priority || 'MEDIUM',
            type: item.type || 'FEATURE',
            status: 'TODO',
            storyPoints: item.storyPoints || 3,
            projectId,
            assigneeId: defaultAssigneeId || null,
            subtasks: {
              create: (item.subtasks || []).map((st) => ({
                title: typeof st === 'string' ? st : st.title,
                completed: false
              }))
            }
          },
          include: {
            assignee: true,
            subtasks: true
          }
        });
        createdTasks.push(created);
      }

      // Notify clients
      const io = req.app.get('io');
      if (io) {
        io.to(`project:${projectId}`).emit('tasks:bulk_created', createdTasks);
      }

      return res.status(201).json({ tasks: createdTasks, autoCreated: true });
    }

    res.json({ tasks: generatedTasks, autoCreated: false });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Suggest commit message
router.post('/suggest-commit', async (req, res) => {
  try {
    const { taskTitle, taskKey, changedFiles } = req.body;
    const { apiKey } = getAiConfig(req);
    const suggestion = await suggestCommitMessage({ taskTitle, taskKey, changedFiles, apiKey });
    res.json({ suggestion });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Test Gemini API key live
router.post('/test-key', async (req, res) => {
  try {
    const key = req.body.key || req.headers['x-gemini-key'] || process.env.GEMINI_API_KEY;
    const model = req.body.model || req.headers['x-gemini-model'] || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const result = await validateGeminiKey(key, model);
    res.json(result);
  } catch (error) {
    res.status(500).json({ valid: false, error: error.message });
  }
});

// Test Ollama connection & list models
router.post('/test-ollama', async (req, res) => {
  try {
    const baseUrl = req.body.baseUrl || req.headers['x-ollama-url'] || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    const model = req.body.model || req.headers['x-ollama-model'] || process.env.OLLAMA_MODEL || 'llama3.2';
    const result = await validateOllamaConnection({ baseUrl, model });
    res.json(result);
  } catch (error) {
    res.status(500).json({ valid: false, error: error.message });
  }
});

// Get locally available Ollama models
router.get('/ollama/models', async (req, res) => {
  try {
    const baseUrl = req.query.baseUrl || req.headers['x-ollama-url'] || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    const models = await listOllamaModels(baseUrl);
    res.json({ models });
  } catch (error) {
    res.status(500).json({ models: [], error: error.message });
  }
});

// Get AI configuration status
router.get('/status', async (req, res) => {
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
      : (apiKey ? 'Google Gemini Live AI (Cloud)' : 'Kyra Smart Engine (Intelligent Local AI)')
  });
});

export default router;
