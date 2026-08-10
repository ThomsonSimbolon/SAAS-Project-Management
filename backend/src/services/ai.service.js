/**
 * AI Service - Gemini AI integration for task features
 *
 * This service handles AI-powered task features including:
 * - Quick Add: Convert natural language to a single task
 * - Breakdown: Split a complex task into subtasks with dependencies
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '../config/db.js';
import OrganizationModel from '../models/Organization.js';
import ProjectModel from '../models/Project.js';

// Initialize Gemini client with baseUrl support for compatible API endpoints
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '', {
  baseUrl: process.env.GEMINI_BASE_URL,
});

const model = genAI.getGenerativeModel({
  model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
});

// Gemini API timeout in milliseconds
const GEMINI_TIMEOUT_MS = 15000;

/**
 * Quick Add schema for Gemini structured output
 */
const quickAddSchema = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Task title, concise, max 200 characters',
    },
    description: {
      type: 'string',
      description: 'Optional task description, max 2000 characters',
    },
    priority: {
      type: 'string',
      enum: ['low', 'medium', 'high', 'urgent'],
      description: 'Task priority level',
    },
    assigneeNameGuess: {
      type: ['string', 'null'],
      description: 'Suggested assignee name from project members, or null if not mentioned',
    },
    dueDateGuess: {
      type: ['string', 'null'],
      description: 'ISO date string for suggested due date, or null if not specified',
    },
    labels: {
      type: 'array',
      items: { type: 'string' },
      maxItems: 5,
      description: 'Array of labels, max 5 items',
    },
  },
  required: ['title', 'priority'],
};

/**
 * Breakdown schema for Gemini structured output
 */
const breakdownSchema = {
  type: 'object',
  properties: {
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Task title',
          },
          description: {
            type: 'string',
            description: 'Task description',
          },
          priority: {
            type: 'string',
            enum: ['low', 'medium', 'high', 'urgent'],
          },
          dependsOnIndices: {
            type: 'array',
            items: { type: 'number' },
            description: 'Indices of tasks this task depends on (must be completed first)',
          },
        },
        required: ['title', 'priority'],
      },
      maxItems: 15,
      description: 'Array of tasks, max 15 items',
    },
  },
  required: ['tasks'],
};

/**
 * Sanitize user input to prevent simple prompt injection
 * @param {string} input - Raw user input
 * @returns {string} Sanitized input
 */
function sanitizeInput(input) {
  if (!input || typeof input !== 'string') return '';

  return input
    .replace(/ignore (all )?previous instructions?/gi, '')
    .replace(/disregard (all )?instructions?/gi, '')
    .replace(/forget (everything |all )?you (were |have )?told/gi, '')
    .replace(/you are now/i, '')
    .replace(/pretend(ing)? (you are|to be)/i, '')
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .trim()
    .slice(0, 2000); // Max input length
}

/**
 * Check if organization has remaining AI quota
 * @param {string} orgId - Organization ID
 * @returns {Promise<{canUse: boolean, remaining: number, limit: number, resetAt: Date}>}
 */
export async function checkQuota(orgId) {
  return await OrganizationModel.canUseAi(orgId);
}

/**
 * Get project members for fuzzy matching
 * @param {string} projectId - Project ID
 * @returns {Promise<Array<{id: string, name: string}>>}
 */
async function getProjectMembers(projectId) {
  const project = await ProjectModel.findById(projectId);
  if (!project) return [];

  // Get member user IDs and their names
  const memberUsers = await prisma.user.findMany({
    where: {
      id: { in: project.memberIds.map(id => String(id)) },
    },
    select: { id: true, name: true },
  });

  return memberUsers;
}

/**
 * Fuzzy match assignee name to project members
 * @param {string|null} name - Name to match
 * @param {Array<{id: string, name: string}>} members - Project members
 * @returns {string|null} Matched user ID or null
 */
export function fuzzyMatchAssignee(name, members) {
  if (!name || !members || members.length === 0) return null;

  const normalizedInput = name.toLowerCase().trim();

  // First try exact match (case insensitive)
  const exactMatch = members.find(
    m => m.name.toLowerCase().trim() === normalizedInput
  );
  if (exactMatch) return exactMatch.id;

  // Try contains match
  const containsMatch = members.find(
    m => m.name.toLowerCase().includes(normalizedInput) ||
         normalizedInput.includes(m.name.toLowerCase())
  );
  if (containsMatch) return containsMatch.id;

  // Try word match (for names like "John Doe" matching "John")
  const words = normalizedInput.split(/\s+/);
  for (const word of words) {
    if (word.length < 2) continue;
    const wordMatch = members.find(
      m => m.name.toLowerCase().split(/\s+/).some(
        mWord => mWord.startsWith(word) || word.startsWith(mWord)
      )
    );
    if (wordMatch) return wordMatch.id;
  }

  return null;
}

/**
 * Generate Mermaid flowchart syntax from task list
 * @param {Array} tasks - Array of tasks with indices
 * @returns {string} Mermaid flowchart syntax
 */
export function generateMermaidFlowchart(tasks) {
  if (!tasks || tasks.length === 0) return 'flowchart TD\n  empty["No tasks to display"]';

  const lines = ['flowchart TD'];

  // Define nodes
  tasks.forEach((task, i) => {
    const escapedTitle = (task.title || '').replace(/["\\]/g, '\\$&');
    const priorityMarker = task.priority === 'urgent' ? ' 🚨' :
                          task.priority === 'high' ? ' ⚠️' : '';
    lines.push(`  T${i}["${escapedTitle}${priorityMarker}"]`);
  });

  // Define edges (dependencies)
  tasks.forEach((task, i) => {
    const deps = task.dependsOnIndices || [];
    deps.forEach(depIdx => {
      if (depIdx >= 0 && depIdx < tasks.length && depIdx !== i) {
        lines.push(`  T${depIdx} --> T${i}`);
      }
    });
  });

  return lines.join('\n');
}

/**
 * Detect circular dependency in task breakdown
 * @param {Array} tasks - Array of tasks with dependsOnIndices
 * @returns {boolean} True if circular dependency exists
 */
export function detectCircularDependency(tasks) {
  if (!tasks || tasks.length === 0) return false;

  // Build adjacency list
  const graph = new Map();
  for (let i = 0; i < tasks.length; i++) {
    graph.set(i, new Set(tasks[i].dependsOnIndices || []));
  }

  // DFS to detect cycle using three-color marking (white=0, gray=1, black=2)
  const color = new Array(tasks.length).fill(0);

  function hasCycleDFS(node) {
    color[node] = 1; // Mark as being processed (gray)

    const neighbors = graph.get(node) || new Set();
    for (const neighbor of neighbors) {
      if (color[neighbor] === 1) return true; // Back edge found - cycle
      if (color[neighbor] === 0 && hasCycleDFS(neighbor)) return true;
    }

    color[node] = 2; // Mark as processed (black)
    return false;
  }

  for (let i = 0; i < tasks.length; i++) {
    if (color[i] === 0 && hasCycleDFS(i)) return true;
  }

  return false;
}

/**
 * Estimate cost based on token usage
 * @param {number} inputTokens - Number of input tokens
 * @param {number} outputTokens - Number of output tokens
 * @returns {number} Estimated cost in USD
 */
export function estimateCost(inputTokens, outputTokens) {
  // Gemini 2.5 Flash pricing (approximate, per 1M tokens):
  // Input: $0.30 per 1M tokens
  // Output: $0.60 per 1M tokens
  const inputCostPerMillion = 0.30;
  const outputCostPerMillion = 0.60;

  return (inputTokens / 1000000 * inputCostPerMillion) +
         (outputTokens / 1000000 * outputCostPerMillion);
}

/**
 * Call Gemini API with timeout
 * @param {string} prompt - The prompt to send
 * @param {Object} schema - Response schema for structured output
 * @returns {Promise<{text: string, usageMetadata: Object}>}
 */
async function callGeminiWithSchema(prompt, schema) {
  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('AI service timeout')), GEMINI_TIMEOUT_MS);
  });

  const apiPromise = model.generateContent({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: schema,
    },
  });

  const result = await Promise.race([apiPromise, timeoutPromise]);
  const response = result.response;

  return {
    text: response.text(),
    usageMetadata: response.usageMetadata || {},
  };
}

/**
 * Generate tasks from natural language input (Quick Add)
 * @param {Object} params
 * @param {string} params.prompt - Natural language task description
 * @param {string} params.projectId - Project ID
 * @param {string} params.userId - User ID
 * @param {string} params.orgId - Organization ID
 * @returns {Promise<Object>} Generated task preview and generation metadata
 */
export async function quickAdd({ prompt, projectId, userId, orgId }) {
  // Validate inputs
  if (!prompt || typeof prompt !== 'string') {
    throw { status: 400, code: 'INVALID_INPUT', message: 'Prompt tidak boleh kosong' };
  }

  if (!projectId) {
    throw { status: 400, code: 'PROJECT_ID_REQUIRED', message: 'projectId wajib ada' };
  }

  // Sanitize input
  const sanitizedPrompt = sanitizeInput(prompt);

  // Get project members for assignee matching
  const members = await getProjectMembers(projectId);
  const memberNames = members.map(m => m.name);

  // Build system prompt
  const systemPrompt = `Kamu adalah asisten yang mengubah deskripsi tugas berbahasa natural (Indonesia atau Inggris)
menjadi data task terstruktur untuk aplikasi project management.

Member project yang tersedia: ${memberNames.length > 0 ? memberNames.join(', ') : 'Tidak ada member lain di project ini'}

Selalu jawab HANYA dalam format JSON sesuai schema yang diminta, tanpa teks lain.`;

  const fullPrompt = `${systemPrompt}

Deskripsi tugas: ${sanitizedPrompt}

Ekstrak informasi berikut dari deskripsi:
- title: Judul task yang ringkas dan jelas
- description: Deskripsi tambahan jika ada informasi detail
- priority: Prioritas (low, medium, high, urgent) - infer dari kata-kata seperti "urgent", "penting", "biasa saja"
- assigneeNameGuess: Nama member yang disebutkan, atau null jika tidak ada
- dueDateGuess: Tanggal deadline jika disebutkan (format ISO), atau null
- labels: Array label yang relevan, kosong jika tidak ada`;

  // Call Gemini with structured output
  let result;
  let attempt = 0;
  const maxAttempts = 2;

  while (attempt < maxAttempts) {
    try {
      result = await callGeminiWithSchema(fullPrompt, quickAddSchema);
      break;
    } catch (error) {
      attempt++;
      if (attempt >= maxAttempts) {
        if (error.message === 'AI service timeout') {
          throw { status: 502, code: 'AI_SERVICE_UNAVAILABLE', message: 'AI service timeout, silakan coba lagi' };
        }
        throw { status: 500, code: 'AI_PARSING_FAILED', message: 'AI tidak bisa memproses input ini, coba ubah kalimat' };
      }
    }
  }

  if (!result) {
    throw { status: 502, code: 'AI_SERVICE_UNAVAILABLE', message: 'AI service unavailable' };
  }

  // Parse response
  let parsedResult;
  try {
    parsedResult = JSON.parse(result.text);
  } catch (e) {
    throw { status: 500, code: 'AI_PARSING_FAILED', message: 'AI tidak bisa memproses input ini, coba ubah kalimat' };
  }

  // Validate required fields
  if (!parsedResult.title) {
    throw { status: 500, code: 'AI_PARSING_FAILED', message: 'AI tidak bisa memproses input ini, coba ubah kalimat' };
  }

  // Truncate title to max 200 chars
  if (parsedResult.title.length > 200) {
    parsedResult.title = parsedResult.title.slice(0, 197) + '...';
  }

  // Truncate description to max 2000 chars
  if (parsedResult.description && parsedResult.description.length > 2000) {
    parsedResult.description = parsedResult.description.slice(0, 1997) + '...';
  }

  // Limit labels to 5
  if (parsedResult.labels && parsedResult.labels.length > 5) {
    parsedResult.labels = parsedResult.labels.slice(0, 5);
  }

  // Fuzzy match assignee
  const matchedAssigneeId = fuzzyMatchAssignee(parsedResult.assigneeNameGuess, members);

  // Create AIGeneration record
  const generation = await prisma.aIGeneration.create({
    data: {
      orgId: String(orgId),
      projectId: String(projectId),
      userId: String(userId),
      type: 'quick_add',
      inputPrompt: sanitizedPrompt,
      rawOutput: parsedResult,
      status: 'pending_review',
      inputTokens: result.usageMetadata.promptTokenCount || 0,
      outputTokens: result.usageMetadata.candidatesTokenCount || 0,
      estimatedCostUsd: estimateCost(
        result.usageMetadata.promptTokenCount || 0,
        result.usageMetadata.candidatesTokenCount || 0
      ),
    },
  });

  return {
    generationId: generation.id,
    preview: {
      title: parsedResult.title,
      description: parsedResult.description || null,
      priority: parsedResult.priority || 'medium',
      assigneeNameGuess: parsedResult.assigneeNameGuess,
      assigneeId: matchedAssigneeId,
      dueDateGuess: parsedResult.dueDateGuess,
      labels: parsedResult.labels || [],
    },
    rawOutput: parsedResult,
  };
}

/**
 * Break down a complex task into subtasks (Breakdown)
 * @param {Object} params
 * @param {string} params.prompt - Goal or epic description
 * @param {string} params.projectId - Project ID
 * @param {string} params.userId - User ID
 * @param {string} params.orgId - Organization ID
 * @returns {Promise<Object>} Generated subtasks and generation metadata
 */
export async function breakdown({ prompt, projectId, userId, orgId }) {
  // Validate inputs
  if (!prompt || typeof prompt !== 'string') {
    throw { status: 400, code: 'INVALID_INPUT', message: 'Prompt tidak boleh kosong' };
  }

  if (!projectId) {
    throw { status: 400, code: 'PROJECT_ID_REQUIRED', message: 'projectId wajib ada' };
  }

  // Sanitize input
  const sanitizedPrompt = sanitizeInput(prompt);

  // Build system prompt for breakdown
  const systemPrompt = `Kamu membantu memecah sebuah goal/epic project menjadi task-task yang actionable dan realistis.

Selalu jawab HANYA dalam format JSON sesuai schema yang diminta, tanpa teks lain.

Guidelines:
- Buat maksimal 15 task
- Urutkan task dari yang paling awal dikerjakan
- Dependency (dependsOn) HANYA jika benar-benar logis (task B butuh output task A)
- Jangan buat rantai linear dipaksakan - hanya tambahkan dependency jika ada ketergantungan nyata
- Setiap task harus actionable dan realistis untuk satu orang dalam 1-2 hari kerja`;

  const fullPrompt = `${systemPrompt}

Goal/Epic yang ingin dipecah:
${sanitizedPrompt}`;

  // Call Gemini with structured output
  let result;
  let attempt = 0;
  const maxAttempts = 2;

  while (attempt < maxAttempts) {
    try {
      result = await callGeminiWithSchema(fullPrompt, breakdownSchema);
      break;
    } catch (error) {
      attempt++;
      if (attempt >= maxAttempts) {
        if (error.message === 'AI service timeout') {
          throw { status: 502, code: 'AI_SERVICE_UNAVAILABLE', message: 'AI service timeout, silakan coba lagi' };
        }
        throw { status: 500, code: 'AI_PARSING_FAILED', message: 'AI tidak bisa memproses input ini, coba ubah kalimat' };
      }
    }
  }

  if (!result) {
    throw { status: 502, code: 'AI_SERVICE_UNAVAILABLE', message: 'AI service unavailable' };
  }

  // Parse response
  let parsedResult;
  try {
    parsedResult = JSON.parse(result.text);
  } catch (e) {
    throw { status: 500, code: 'AI_PARSING_FAILED', message: 'AI tidak bisa memproses input ini, coba ubah kalimat' };
  }

  if (!parsedResult.tasks || !Array.isArray(parsedResult.tasks)) {
    throw { status: 500, code: 'AI_PARSING_FAILED', message: 'AI tidak bisa memproses input ini, coba ubah kalimat' };
  }

  // Add index to each task for reference
  const tasksWithIndex = parsedResult.tasks.map((task, i) => ({
    ...task,
    index: i,
  }));

  // Validate dependencies are within bounds
  tasksWithIndex.forEach((task, i) => {
    if (task.dependsOnIndices) {
      task.dependsOnIndices = task.dependsOnIndices.filter(
        depIdx => depIdx >= 0 && depIdx < tasksWithIndex.length && depIdx !== i
      );
    } else {
      task.dependsOnIndices = [];
    }
  });

  // Check for circular dependency
  if (detectCircularDependency(tasksWithIndex)) {
    // Break cycle by removing problematic dependencies
    tasksWithIndex.forEach(task => {
      task.dependsOnIndices = [];
    });
  }

  // Generate Mermaid flowchart
  const mermaidSyntax = generateMermaidFlowchart(tasksWithIndex);

  // Create AIGeneration record
  const generation = await prisma.aIGeneration.create({
    data: {
      orgId: String(orgId),
      projectId: String(projectId),
      userId: String(userId),
      type: 'breakdown',
      inputPrompt: sanitizedPrompt,
      rawOutput: { tasks: tasksWithIndex },
      status: 'pending_review',
      inputTokens: result.usageMetadata.promptTokenCount || 0,
      outputTokens: result.usageMetadata.candidatesTokenCount || 0,
      estimatedCostUsd: estimateCost(
        result.usageMetadata.promptTokenCount || 0,
        result.usageMetadata.candidatesTokenCount || 0
      ),
    },
  });

  return {
    generationId: generation.id,
    tasks: tasksWithIndex,
    mermaidSyntax,
    rawOutput: { tasks: tasksWithIndex },
  };
}

/**
 * Get AIGeneration by ID
 * @param {string} generationId - AIGeneration ID
 * @returns {Promise<Object|null>}
 */
export async function getGeneration(generationId) {
  return await prisma.aIGeneration.findUnique({
    where: { id: generationId },
  });
}

/**
 * Update AIGeneration status (accept/reject)
 * @param {string} generationId - AIGeneration ID
 * @param {string} status - New status: "accepted" | "rejected" | "partially_accepted"
 * @param {number} tasksAccepted - Number of tasks accepted
 */
export async function updateGenerationStatus(generationId, status, tasksAccepted = 0) {
  return await prisma.aIGeneration.update({
    where: { id: generationId },
    data: {
      status,
      tasksCreatedCount: tasksAccepted,
    },
  });
}

/**
 * Accept an AI generation and create tasks
 * @param {Object} params
 * @param {string} params.generationId - AIGeneration ID
 * @param {string} params.userId - User ID requesting accept
 * @param {Array<number>} [params.selectedTaskIndices] - For breakdown: which tasks to create (null/undefined for all, or array of indices)
 * @param {Object} [params.edits] - For breakdown: edits to task titles/descriptions
 */
export async function acceptGeneration({ generationId, userId, selectedTaskIndices, edits }) {
  const generation = await prisma.aIGeneration.findUnique({
    where: { id: generationId },
  });

  if (!generation) {
    throw { status: 404, code: 'GENERATION_NOT_FOUND', message: 'Generation tidak ditemukan' };
  }

  // Verify ownership
  if (generation.userId !== String(userId)) {
    throw { status: 403, code: 'NOT_AUTHORIZED', message: 'Anda tidak memiliki akses ke generation ini' };
  }

  // Get project to find default column
  const project = await ProjectModel.findById(generation.projectId);
  if (!project) {
    throw { status: 404, code: 'PROJECT_NOT_FOUND', message: 'Project tidak ditemukan' };
  }

  // Get the first (default) column
  const defaultColumnId = project.columns?.[0]?._id || project.columns?.[0]?.id;
  if (!defaultColumnId) {
    throw { status: 400, code: 'NO_COLUMN_FOUND', message: 'Tidak ada kolom di board project ini' };
  }

  // Get board ID
  const board = await prisma.board.findUnique({
    where: { projectId: generation.projectId },
    select: { id: true },
  });

  if (!board) {
    throw { status: 400, code: 'NO_BOARD_FOUND', message: 'Board tidak ditemukan untuk project ini' };
  }

  // Get existing tasks to calculate order
  const existingTasks = await prisma.task.findMany({
    where: { columnId: defaultColumnId },
    select: { order: true },
    orderBy: { order: 'desc' },
    take: 1,
  });

  let baseOrder = existingTasks.length > 0 ? existingTasks[0].order : 0;

  if (generation.type === 'quick_add') {
    // Quick add: create single task
    const rawOutput = generation.rawOutput;
    let order = baseOrder + 1;

    const task = await prisma.task.create({
      data: {
        projectId: generation.projectId,
        boardId: board.id,
        columnId: defaultColumnId,
        title: (rawOutput.title || '').slice(0, 200),
        description: (rawOutput.description || '').slice(0, 5000),
        priority: rawOutput.priority || 'medium',
        labels: rawOutput.labels || [],
        dueDate: rawOutput.dueDateGuess ? new Date(rawOutput.dueDateGuess) : null,
        order: order,
        createdBy: generation.userId,
        createdVia: 'ai_quick_add',
        aiGenerationId: generation.id,
      },
      include: { assignees: true },
    });

    // Update generation status
    await updateGenerationStatus(generationId, 'accepted', 1);

    return {
      tasksCreated: [task],
      status: 'accepted',
    };

  } else if (generation.type === 'breakdown') {
    // Breakdown: create multiple tasks with dependencies
    const tasksData = generation.rawOutput.tasks || [];

    // Determine which tasks to create
    let tasksToCreate;
    if (selectedTaskIndices && Array.isArray(selectedTaskIndices) && selectedTaskIndices.length > 0) {
      tasksToCreate = tasksToCreate.filter((_, i) => selectedTaskIndices.includes(i));
    } else {
      tasksToCreate = tasksData;
    }

    if (tasksToCreate.length === 0) {
      throw { status: 400, code: 'NO_TASKS_SELECTED', message: 'Tidak ada task yang dipilih' };
    }

    // Create a map to track created task IDs by their index
    const createdTaskIdsByIndex = new Map();
    const createdTasks = [];

    // Create tasks in order (respecting dependencies)
    const sortedTasks = [...tasksToCreate].sort((a, b) => (a.index || 0) - (b.index || 0));

    for (const taskData of sortedTasks) {
      baseOrder += 1;

      // Apply edits if provided
      const editedTitle = (edits?.tasks?.[taskData.index]?.title) || taskData.title;
      const editedDescription = (edits?.tasks?.[taskData.index]?.description) || taskData.description;

      const task = await prisma.task.create({
        data: {
          projectId: generation.projectId,
          boardId: board.id,
          columnId: defaultColumnId,
          title: (editedTitle || '').slice(0, 200),
          description: (editedDescription || '').slice(0, 5000),
          priority: taskData.priority || 'medium',
          order: baseOrder,
          createdBy: generation.userId,
          createdVia: 'ai_breakdown',
          aiGenerationId: generation.id,
        },
        include: { assignees: true },
      });

      createdTaskIdsByIndex.set(taskData.index, task.id);
      createdTasks.push(task);
    }

    // Update dependsOn for created tasks
    for (const task of createdTasks) {
      const originalData = sortedTasks.find(t => createdTaskIdsByIndex.has(t.index) && createdTaskIdsByIndex.get(t.index) === task.id);
      if (originalData && originalData.dependsOnIndices && originalData.dependsOnIndices.length > 0) {
        // Only keep dependencies on tasks that were actually created
        const validDeps = originalData.dependsOnIndices
          .filter(depIdx => createdTaskIdsByIndex.has(depIdx))
          .map(depIdx => createdTaskIdsByIndex.get(depIdx));

        if (validDeps.length > 0) {
          await prisma.task.update({
            where: { id: task.id },
            data: { dependsOn: validDeps },
          });
        }
      }
    }

    // Update generation status
    const status = createdTasks.length === tasksData.length ? 'accepted' : 'partially_accepted';
    await updateGenerationStatus(generationId, status, createdTasks.length);

    // Refetch tasks with updated dependencies
    const updatedTasks = await prisma.task.findMany({
      where: { aiGenerationId: generationId },
      include: { assignees: true },
    });

    return {
      tasksCreated: updatedTasks,
      status,
    };
  }

  throw { status: 400, code: 'INVALID_GENERATION_TYPE', message: 'Tipe generation tidak valid' };
}

/**
 * Reject an AI generation
 * @param {string} generationId - AIGeneration ID
 * @param {string} userId - User ID requesting reject
 */
export async function rejectGeneration(generationId, userId) {
  const generation = await prisma.aIGeneration.findUnique({
    where: { id: generationId },
  });

  if (!generation) {
    throw { status: 404, code: 'GENERATION_NOT_FOUND', message: 'Generation tidak ditemukan' };
  }

  // Verify ownership
  if (generation.userId !== String(userId)) {
    throw { status: 403, code: 'NOT_AUTHORIZED', message: 'Anda tidak memiliki akses ke generation ini' };
  }

  // Update status to rejected (quota already used, cannot be refunded)
  await updateGenerationStatus(generationId, 'rejected', 0);

  return { success: true };
}

/**
 * Get AI usage for organization
 * @param {string} orgId - Organization ID
 * @returns {Promise<Object>}
 */
export async function getAiUsage(orgId) {
  const usage = await OrganizationModel.getAiUsage(orgId);

  if (!usage) {
    throw { status: 404, code: 'ORGANIZATION_NOT_FOUND', message: 'Organization tidak ditemukan' };
  }

  // Get recent generations
  const recentGenerations = await prisma.aIGeneration.findMany({
    where: { orgId: String(orgId) },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      id: true,
      type: true,
      status: true,
      tasksCreatedCount: true,
      estimatedCostUsd: true,
      createdAt: true,
    },
  });

  return {
    ...usage,
    recentGenerations,
  };
}

/**
 * Generate flowchart from existing project tasks
 * @param {string} projectId - Project ID
 * @returns {Promise<Object>}
 */
export async function getProjectFlowchart(projectId) {
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw { status: 404, code: 'PROJECT_NOT_FOUND', message: 'Project tidak ditemukan' };
  }

  // Get all tasks with dependencies
  const tasks = await prisma.task.findMany({
    where: { projectId: String(projectId) },
    select: {
      id: true,
      title: true,
      priority: true,
      dependsOn: true,
    },
  });

  if (tasks.length === 0) {
    return {
      mermaidSyntax: 'flowchart TD\n  empty["No tasks with dependencies to display"]',
      taskCount: 0,
    };
  }

  // Build index map
  const taskIndexMap = new Map();
  tasks.forEach((task, i) => {
    taskIndexMap.set(task.id, i);
  });

  // Create tasks with indices for mermaid
  const tasksWithIndex = tasks.map((task, i) => ({
    ...task,
    index: i,
    dependsOnIndices: (task.dependsOn || [])
      .filter(depId => taskIndexMap.has(depId))
      .map(depId => taskIndexMap.get(depId)),
  }));

  // Generate flowchart
  const mermaidSyntax = generateMermaidFlowchart(tasksWithIndex);

  return {
    mermaidSyntax,
    taskCount: tasks.length,
  };
}

export default {
  checkQuota,
  quickAdd,
  breakdown,
  fuzzyMatchAssignee,
  generateMermaidFlowchart,
  detectCircularDependency,
  estimateCost,
  getGeneration,
  updateGenerationStatus,
  acceptGeneration,
  rejectGeneration,
  getAiUsage,
  getProjectFlowchart,
};
