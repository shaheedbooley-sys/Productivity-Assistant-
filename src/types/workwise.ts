export type NavSection = 'dashboard' | 'email' | 'meeting' | 'planner' | 'settings';

export type EmailTone = 'Formal' | 'Friendly' | 'Persuasive' | 'Professional' | 'Concise';
export type EmailLength = 'short' | 'standard' | 'detailed';

export interface EmailGenerateRequest {
  recipient: string;
  subject: string;
  keyPoints: string;
  tone: EmailTone;
  length: EmailLength;
  refinementInstruction?: string;
  previousDraft?: string;
}

export interface EmailGenerateResponse {
  subjectLine: string;
  greeting: string;
  bodyParagraphs: string[];
  signOff: string;
  fullEmailText: string;
  etiquetteNotes: string[];
}

export interface MeetingSummaryRequest {
  title: string;
  meetingDate?: string;
  notes: string;
}

export interface MeetingActionItem {
  task: string;
  owner: string;
  deadline: string;
}

export interface MeetingSummaryResponse {
  meetingTitle: string;
  meetingDate: string;
  overview: string;
  keyDiscussionPoints: string[];
  importantDecisions: string[];
  actionItems: MeetingActionItem[];
  participantsMentioned: string[];
  unspecifiedNotice: string;
}

export type TaskPriority = 'high' | 'medium' | 'low';
export type PlanningHorizon = 'daily' | 'weekly';
export type FocusPreference = 'balanced' | 'deep-work-morning' | 'quick-wins-first';

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  deadline: string;
  estimatedMinutes: number;
  priority: TaskPriority;
  completed: boolean;
  scheduledSlot: string;
  scheduledDay: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TaskPlanRequest {
  tasks: Array<{
    id: string;
    title: string;
    description: string;
    deadline: string;
    estimatedMinutes: number;
    priorityPreference: TaskPriority | 'auto';
  }>;
  planningHorizon: PlanningHorizon;
  workingHoursStart: string;
  workingHoursEnd: string;
  focusPreference: FocusPreference;
  referenceDate: string;
}

export interface PrioritizedTaskRecommendation {
  taskId: string;
  title: string;
  assignedPriority: TaskPriority;
  rationale: string;
  recommendedDay: string;
  recommendedSlot: string;
  estimatedMinutes: number;
}

export interface ScheduleBlock {
  dayLabel: string;
  timeWindow: string;
  taskId: string;
  taskTitle: string;
  priority: TaskPriority;
  durationMinutes: number;
  notes: string;
}

export interface SchedulingConflict {
  severity: 'warning' | 'info';
  description: string;
  suggestion: string;
}

export interface TaskPlanResponse {
  summary: string;
  prioritizedTasks: PrioritizedTaskRecommendation[];
  scheduleBlocks: ScheduleBlock[];
  schedulingConflicts: SchedulingConflict[];
  workloadRecommendations: string[];
}

export interface ActivityEntry {
  id: string;
  tool: 'email' | 'meeting' | 'planner';
  title: string;
  detail: string;
  createdAt: string;
}

export interface WorkspacePreferences {
  displayName: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  defaultEmailTone: EmailTone;
  disclaimerAcknowledged: boolean;
}

export interface AiHealthStatus {
  configured: boolean;
  modelLabel: string;
}
