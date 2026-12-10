import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  AiConfigError,
  AiUpstreamError,
  generateSmartEmail,
  generateTaskPlan,
  isGeminiConfigured,
  summarizeMeetingNotes,
} from './server/gemini.ts';
import type {
  EmailLength,
  EmailTone,
  FocusPreference,
  PlanningHorizon,
  TaskPriority,
} from './src/types/workwise.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_TONES: EmailTone[] = ['Formal', 'Friendly', 'Persuasive', 'Professional', 'Concise'];
const VALID_LENGTHS: EmailLength[] = ['short', 'standard', 'detailed'];
const VALID_HORIZONS: PlanningHorizon[] = ['daily', 'weekly'];
const VALID_FOCUS: FocusPreference[] = ['balanced', 'deep-work-morning', 'quick-wins-first'];
const VALID_PRIORITIES: Array<TaskPriority | 'auto'> = ['high', 'medium', 'low', 'auto'];

function asTrimmedString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function handleApiError(res: Response, error: unknown) {
  if (error instanceof AiConfigError) {
    return res.status(error.statusCode).json({ error: error.message, code: error.code });
  }
  if (error instanceof AiUpstreamError) {
    return res.status(error.statusCode).json({ error: error.message, code: error.code });
  }
  console.error('Unexpected AI route error:', error);
  return res.status(500).json({
    error: 'An unexpected server error occurred while processing your request.',
    code: 'INTERNAL_ERROR',
  });
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      configured: isGeminiConfigured(),
      modelLabel: 'Gemini 4 Hydrogen',
    });
  });

  app.post('/api/ai/email', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid request payload.', code: 'VALIDATION_ERROR' });
    }

    const recipient = asTrimmedString(body.recipient, 200);
    const subject = asTrimmedString(body.subject, 200);
    const keyPoints = asTrimmedString(body.keyPoints, 4000);
    const tone = body.tone as EmailTone;
    const length = (body.length as EmailLength) || 'standard';
    const refinementInstruction = asTrimmedString(body.refinementInstruction, 600);
    const previousDraft = asTrimmedString(body.previousDraft, 6000);

    if (!recipient) {
      return res.status(400).json({ error: 'Please specify an email recipient or audience.', code: 'VALIDATION_ERROR' });
    }
    if (!subject) {
      return res.status(400).json({ error: 'Please provide an email subject or purpose.', code: 'VALIDATION_ERROR' });
    }
    if (keyPoints.length < 5) {
      return res.status(400).json({ error: 'Please enter at least a few key points to communicate.', code: 'VALIDATION_ERROR' });
    }
    if (!VALID_TONES.includes(tone)) {
      return res.status(400).json({ error: 'Selected email tone is invalid.', code: 'VALIDATION_ERROR' });
    }
    if (!VALID_LENGTHS.includes(length)) {
      return res.status(400).json({ error: 'Selected email length is invalid.', code: 'VALIDATION_ERROR' });
    }

    try {
      const result = await generateSmartEmail({
        recipient,
        subject,
        keyPoints,
        tone,
        length,
        refinementInstruction: refinementInstruction || undefined,
        previousDraft: previousDraft || undefined,
      });
      return res.json(result);
    } catch (error) {
      return handleApiError(res, error);
    }
  });

  app.post('/api/ai/meeting-summary', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid request payload.', code: 'VALIDATION_ERROR' });
    }

    const title = asTrimmedString(body.title, 200);
    const meetingDate = asTrimmedString(body.meetingDate, 40);
    const notes = asTrimmedString(body.notes, 25000);

    if (!title) {
      return res.status(400).json({ error: 'Please provide a meeting title.', code: 'VALIDATION_ERROR' });
    }
    if (notes.length < 20) {
      return res.status(400).json({
        error: 'Please paste meeting notes or a transcript (at least 20 characters) to summarize.',
        code: 'VALIDATION_ERROR',
      });
    }

    try {
      const result = await summarizeMeetingNotes({
        title,
        meetingDate: meetingDate || undefined,
        notes,
      });
      return res.json(result);
    } catch (error) {
      return handleApiError(res, error);
    }
  });

  app.post('/api/ai/task-plan', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Invalid request payload.', code: 'VALIDATION_ERROR' });
    }

    const rawTasks = Array.isArray(body.tasks) ? body.tasks : [];
    const planningHorizon = body.planningHorizon as PlanningHorizon;
    const workingHoursStart = asTrimmedString(body.workingHoursStart, 5);
    const workingHoursEnd = asTrimmedString(body.workingHoursEnd, 5);
    const focusPreference = (body.focusPreference as FocusPreference) || 'balanced';
    const referenceDate =
      asTrimmedString(body.referenceDate, 20) || new Date().toISOString().slice(0, 10);

    if (rawTasks.length === 0) {
      return res.status(400).json({
        error: 'Add at least one incomplete task before generating a schedule.',
        code: 'VALIDATION_ERROR',
      });
    }
    if (rawTasks.length > 30) {
      return res.status(400).json({
        error: 'Please limit scheduling batches to 30 tasks at a time.',
        code: 'VALIDATION_ERROR',
      });
    }
    if (!VALID_HORIZONS.includes(planningHorizon)) {
      return res.status(400).json({ error: 'Invalid planning horizon.', code: 'VALIDATION_ERROR' });
    }
    if (!VALID_FOCUS.includes(focusPreference)) {
      return res.status(400).json({ error: 'Invalid focus preference.', code: 'VALIDATION_ERROR' });
    }

    const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!timeRegex.test(workingHoursStart) || !timeRegex.test(workingHoursEnd)) {
      return res.status(400).json({
        error: 'Working hours must be formatted as HH:MM.',
        code: 'VALIDATION_ERROR',
      });
    }
    if (workingHoursStart >= workingHoursEnd) {
      return res.status(400).json({
        error: 'Working hours end time must be later than start time.',
        code: 'VALIDATION_ERROR',
      });
    }

    const sanitizedTasks = rawTasks
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const t = item as Record<string, unknown>;
        const id = asTrimmedString(t.id, 128);
        const title = asTrimmedString(t.title, 160);
        const description = asTrimmedString(t.description, 800);
        const deadline = asTrimmedString(t.deadline, 40) || 'Unspecified';
        const estRaw = Number(t.estimatedMinutes);
        const estimatedMinutes = Number.isFinite(estRaw)
          ? Math.max(5, Math.min(1440, Math.round(estRaw)))
          : 30;
        const prio = t.priorityPreference as TaskPriority | 'auto';
        const priorityPreference = VALID_PRIORITIES.includes(prio) ? prio : 'auto';
        if (!id || !title) return null;
        return {
          id,
          title,
          description,
          deadline,
          estimatedMinutes,
          priorityPreference,
        };
      })
      .filter((t): t is NonNullable<typeof t> => t !== null);

    if (sanitizedTasks.length === 0) {
      return res.status(400).json({
        error: 'Each task must have a valid title.',
        code: 'VALIDATION_ERROR',
      });
    }

    try {
      const result = await generateTaskPlan({
        tasks: sanitizedTasks,
        planningHorizon,
        workingHoursStart,
        workingHoursEnd,
        focusPreference,
        referenceDate,
      });
      return res.json(result);
    } catch (error) {
      return handleApiError(res, error);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`WorkWise AI server listening on http://0.0.0.0:${port}`);
  });
}

createApp();
