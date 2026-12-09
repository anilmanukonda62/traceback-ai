import { z } from 'zod';

export type AgentName =
  | 'VisionAgent'
  | 'InvestigationAgent'
  | 'MatchingAgent'
  | 'VerificationAgent'
  | 'NotificationAgent'
  | 'Orchestrator';

export type AgentExecutionStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';

export interface AgentExecutionDTO {
  id: string;
  investigationId: string;
  agentName: AgentName;
  stepOrder: number;
  status: AgentExecutionStatus;
  attemptCount: number;
  inputSummary: string;
  outputSummary: string;
  toolsCalled: string[];
  latencyMs: number;
  errorMessage?: string;
  createdAt: string;
}

export interface InvestigationRecordDTO {
  id: string;
  triggerReportType: 'lost' | 'found';
  triggerReportId: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_FAILURE' | 'FAILED';
  currentStep: string;
  candidateCount: number;
  summary: string;
  startedAt: string;
  completedAt?: string;
  executions: AgentExecutionDTO[];
}

export type NotificationType =
  | 'POTENTIAL_MATCH'
  | 'CLAIM_UPDATE'
  | 'VERIFICATION_UPDATE'
  | 'RECOVERY_UPDATE'
  | 'SYSTEM';

export const NOTIFICATION_DOMAIN_EVENTS = [
  'MATCH_CANDIDATE_CREATED',
  'OWNERSHIP_CLAIM_CREATED',
  'VERIFICATION_REQUIRED',
  'VERIFICATION_COMPLETED',
  'REVIEW_REQUIRED',
  'CLAIM_APPROVED',
  'CLAIM_REJECTED',
  'HANDOVER_SCHEDULED',
  'ITEM_RECOVERED',
  'INVESTIGATION_UPDATED'
] as const;

export type NotificationDomainEvent = (typeof NOTIFICATION_DOMAIN_EVENTS)[number];

export type NotificationDeliveryStatus = 'SENT' | 'SKIPPED_BY_PREFERENCE' | 'FAILED';

export interface NotificationPreferencesDTO {
  inAppEnabled: boolean;
  matchAlerts: boolean;
  claimUpdates: boolean;
  reviewerAlerts: boolean;
  recoveryUpdates: boolean;
  investigationUpdates: boolean;
}

export const UpdateNotificationPreferencesSchema = z
  .object({
    inAppEnabled: z.boolean().optional(),
    matchAlerts: z.boolean().optional(),
    claimUpdates: z.boolean().optional(),
    reviewerAlerts: z.boolean().optional(),
    recoveryUpdates: z.boolean().optional(),
    investigationUpdates: z.boolean().optional()
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one preference field must be provided'
  });

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  eventName?: NotificationDomainEvent;
  deliveryStatus: NotificationDeliveryStatus;
  attemptCount: number;
  title: string;
  message: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  actionUrl?: string;
  isRead: boolean;
  createdAt: string;
}

export interface CommandCentreStatsDTO {
  totalLostReports: number;
  totalFoundReports: number;
  potentialMatches: number;
  pendingClaims: number;
  verifiedRecoveries: number;
  totalAgentExecutions: number;
  completedVisionAnalyses: number;
  recentExecutions: AgentExecutionDTO[];
}
