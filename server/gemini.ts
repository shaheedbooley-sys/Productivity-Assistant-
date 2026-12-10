import { GoogleGenAI, Type } from '@google/genai';
import type {
  EmailGenerateRequest,
  EmailGenerateResponse,
  MeetingSummaryRequest,
  MeetingSummaryResponse,
  TaskPlanRequest,
  TaskPlanResponse,
} from '../src/types/workwise.ts';
import {
  MEETING_SUMMARIZER_SYSTEM_PROMPT,
  SMART_EMAIL_SYSTEM_PROMPT,
  TASK_PLANNER_SYSTEM_PROMPT,
} from './prompts.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

export class AiConfigError extends Error {
  statusCode = 503;
  code = 'API_KEY_MISSING';
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigError';
  }
}

export class AiUpstreamError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, statusCode = 502, code = 'UPSTREAM_ERROR') {
    super(message);
    this.name = 'AiUpstreamError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 0 && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new AiConfigError(
      'Gemini API key is not configured. Please add GEMINI_API_KEY in the Settings > Secrets panel.',
    );
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ETIMEDOUT');
      if (!isTransient || attempt === maxRetries) {
        break;
      }
      const delayMs = 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw mapGeminiError(lastError);
}

function mapGeminiError(error: unknown): AiUpstreamError {
  if (error instanceof AiConfigError || error instanceof AiUpstreamError) {
    return error as AiUpstreamError;
  }
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('400')) {
    return new AiUpstreamError(
      'The configured Gemini API key was rejected or invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
      400,
      'API_KEY_INVALID',
    );
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return new AiUpstreamError(
      'AI request quota has been reached temporarily. Please wait a moment and try again, or check your API billing tier in Settings > Secrets.',
      429,
      'RATE_LIMITED',
    );
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return new AiUpstreamError(
      'The requested AI model endpoint could not be reached. Please try again shortly.',
      502,
      'MODEL_NOT_FOUND',
    );
  }
  return new AiUpstreamError(
    'Unable to complete the AI request right now. Please try again.',
    502,
    'UPSTREAM_ERROR',
  );
}

function safeJsonParse<T>(rawText: string | undefined, fallbackErrorMsg: string): T {
  if (!rawText || !rawText.trim()) {
    throw new AiUpstreamError(fallbackErrorMsg, 502, 'EMPTY_RESPONSE');
  }
  try {
    return JSON.parse(rawText.trim()) as T;
  } catch {
    throw new AiUpstreamError(
      'The AI returned an unexpected response format. Please regenerate.',
      502,
      'INVALID_JSON',
    );
  }
}

export async function generateSmartEmail(input: EmailGenerateRequest): Promise<EmailGenerateResponse> {
  const ai = getGeminiClient();

  const userPromptParts = [
    `Recipient / Audience: ${input.recipient}`,
    `Subject / Purpose: ${input.subject}`,
    `Desired Tone: ${input.tone}`,
    `Desired Length: ${input.length}`,
    `Key Points to Communicate:\n${input.keyPoints}`,
  ];

  if (input.previousDraft && input.refinementInstruction) {
    userPromptParts.push(
      `Previous Draft:\n${input.previousDraft}`,
      `Refinement Request:\n${input.refinementInstruction}`,
    );
  } else if (input.refinementInstruction) {
    userPromptParts.push(`Additional Guidance:\n${input.refinementInstruction}`);
  }

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: userPromptParts.join('\n\n'),
      config: {
        systemInstruction: SMART_EMAIL_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subjectLine: { type: Type.STRING, description: 'Email subject line.' },
            greeting: { type: Type.STRING, description: 'Opening salutation.' },
            bodyParagraphs: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Body paragraphs of the email.',
            },
            signOff: { type: Type.STRING, description: 'Closing sign-off block.' },
            fullEmailText: { type: Type.STRING, description: 'Complete formatted email text.' },
            etiquetteNotes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Brief verification or etiquette reminders before sending.',
            },
          },
          required: ['subjectLine', 'greeting', 'bodyParagraphs', 'signOff', 'fullEmailText', 'etiquetteNotes'],
        },
      },
    });

    return safeJsonParse<EmailGenerateResponse>(
      response.text,
      'Failed to generate an email response from AI.',
    );
  });
}

export async function summarizeMeetingNotes(
  input: MeetingSummaryRequest,
): Promise<MeetingSummaryResponse> {
  const ai = getGeminiClient();

  const prompt = [
    `Meeting Title: ${input.title}`,
    `Supplied Meeting Date: ${input.meetingDate?.trim() ? input.meetingDate.trim() : 'Not supplied'}`,
    `Meeting Notes / Transcript:\n"""\n${input.notes}\n"""`,
  ].join('\n\n');

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction: MEETING_SUMMARIZER_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            meetingTitle: { type: Type.STRING },
            meetingDate: { type: Type.STRING },
            overview: { type: Type.STRING },
            keyDiscussionPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            importantDecisions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING },
                  owner: { type: Type.STRING },
                  deadline: { type: Type.STRING },
                },
                required: ['task', 'owner', 'deadline'],
              },
            },
            participantsMentioned: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            unspecifiedNotice: { type: Type.STRING },
          },
          required: [
            'meetingTitle',
            'meetingDate',
            'overview',
            'keyDiscussionPoints',
            'importantDecisions',
            'actionItems',
            'participantsMentioned',
            'unspecifiedNotice',
          ],
        },
      },
    });

    return safeJsonParse<MeetingSummaryResponse>(
      response.text,
      'Failed to summarize meeting notes from AI.',
    );
  });
}

export async function generateTaskPlan(input: TaskPlanRequest): Promise<TaskPlanResponse> {
  const ai = getGeminiClient();

  const prompt = JSON.stringify(
    {
      referenceDate: input.referenceDate,
      planningHorizon: input.planningHorizon,
      availableWorkingHours: {
        start: input.workingHoursStart,
        end: input.workingHoursEnd,
      },
      focusPreference: input.focusPreference,
      tasks: input.tasks,
    },
    null,
    2,
  );

  return withRetry(async () => {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze and organize the following task list into a realistic ${input.planningHorizon} schedule:\n\n${prompt}`,
      config: {
        systemInstruction: TASK_PLANNER_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            prioritizedTasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  taskId: { type: Type.STRING },
                  title: { type: Type.STRING },
                  assignedPriority: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  recommendedDay: { type: Type.STRING },
                  recommendedSlot: { type: Type.STRING },
                  estimatedMinutes: { type: Type.INTEGER },
                },
                required: [
                  'taskId',
                  'title',
                  'assignedPriority',
                  'rationale',
                  'recommendedDay',
                  'recommendedSlot',
                  'estimatedMinutes',
                ],
              },
            },
            scheduleBlocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayLabel: { type: Type.STRING },
                  timeWindow: { type: Type.STRING },
                  taskId: { type: Type.STRING },
                  taskTitle: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  notes: { type: Type.STRING },
                },
                required: [
                  'dayLabel',
                  'timeWindow',
                  'taskId',
                  'taskTitle',
                  'priority',
                  'durationMinutes',
                  'notes',
                ],
              },
            },
            schedulingConflicts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  severity: { type: Type.STRING },
                  description: { type: Type.STRING },
                  suggestion: { type: Type.STRING },
                },
                required: ['severity', 'description', 'suggestion'],
              },
            },
            workloadRecommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'summary',
            'prioritizedTasks',
            'scheduleBlocks',
            'schedulingConflicts',
            'workloadRecommendations',
          ],
        },
      },
    });

    const parsed = safeJsonParse<TaskPlanResponse>(
      response.text,
      'Failed to generate task schedule from AI.',
    );

    const normalizePriority = (p: string): 'high' | 'medium' | 'low' => {
      const lower = String(p).toLowerCase();
      if (lower === 'high' || lower === 'medium' || lower === 'low') return lower;
      return 'medium';
    };

    return {
      ...parsed,
      prioritizedTasks: (parsed.prioritizedTasks || []).map((item) => ({
        ...item,
        assignedPriority: normalizePriority(item.assignedPriority),
      })),
      scheduleBlocks: (parsed.scheduleBlocks || []).map((block) => ({
        ...block,
        priority: normalizePriority(block.priority),
      })),
      schedulingConflicts: (parsed.schedulingConflicts || []).map((c) => ({
        ...c,
        severity: c.severity === 'warning' ? 'warning' : 'info',
      })),
    };
  });
}
