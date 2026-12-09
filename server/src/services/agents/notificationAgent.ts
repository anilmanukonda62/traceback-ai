import mongoose from 'mongoose';
import type {
  NotificationDomainEvent,
  NotificationPreferencesDTO,
  NotificationType
} from '@traceback/shared';
import { logger } from '../../config/logger.js';
import { Notification } from '../../models/Notification.js';
import { User } from '../../models/User.js';

const MAX_DELIVERY_ATTEMPTS = 2;

export interface NotificationDispatchItem {
  userId: string;
  type: NotificationType;
  eventName: NotificationDomainEvent;
  preferenceKey: keyof Omit<NotificationPreferencesDTO, 'inAppEnabled'>;
  title: string;
  message: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  actionUrl?: string;
  dedupKey?: string;
}

export interface NotificationAgentReport {
  sentCount: number;
  deduplicatedCount: number;
  skippedByPreferenceCount: number;
  failedCount: number;
  invalidRecipientCount: number;
  attemptsUsed: number;
}

const DEFAULT_PREFERENCES: NotificationPreferencesDTO = {
  inAppEnabled: true,
  matchAlerts: true,
  claimUpdates: true,
  reviewerAlerts: true,
  recoveryUpdates: true,
  investigationUpdates: true
};

function isAllowedByPreferences(
  prefs: NotificationPreferencesDTO | undefined,
  key: keyof Omit<NotificationPreferencesDTO, 'inAppEnabled'>
): boolean {
  const effective = prefs ?? DEFAULT_PREFERENCES;
  if (!effective.inAppEnabled) return false;
  return effective[key] !== false;
}

async function persistWithBoundedRetry(
  item: NotificationDispatchItem
): Promise<{ status: 'sent' | 'deduplicated'; attempts: number }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_DELIVERY_ATTEMPTS; attempt++) {
    try {
      if (item.dedupKey) {
        const res = await Notification.updateOne(
          { userId: item.userId, dedupKey: item.dedupKey },
          {
            $setOnInsert: {
              userId: item.userId,
              type: item.type,
              eventName: item.eventName,
              deliveryStatus: 'SENT',
              attemptCount: attempt,
              title: item.title,
              message: item.message,
              relatedEntityType: item.relatedEntityType,
              relatedEntityId: item.relatedEntityId,
              actionUrl: item.actionUrl,
              isRead: false,
              dedupKey: item.dedupKey
            }
          },
          { upsert: true }
        );
        return {
          status: res.upsertedCount > 0 ? 'sent' : 'deduplicated',
          attempts: attempt
        };
      }

      await Notification.create({
        userId: item.userId,
        type: item.type,
        eventName: item.eventName,
        deliveryStatus: 'SENT',
        attemptCount: attempt,
        title: item.title,
        message: item.message,
        relatedEntityType: item.relatedEntityType,
        relatedEntityId: item.relatedEntityId,
        actionUrl: item.actionUrl,
        isRead: false
      });
      return { status: 'sent', attempts: attempt };
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_DELIVERY_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, 50 * attempt));
      }
    }
  }
  throw lastErr;
}

/**
 * NotificationAgent: Validates recipients, checks notification preferences,
 * enforces deduplication, and delivers notifications with bounded retries.
 */
export const NotificationAgent = {
  async dispatchBatch(items: NotificationDispatchItem[]): Promise<NotificationAgentReport> {
    const report: NotificationAgentReport = {
      sentCount: 0,
      deduplicatedCount: 0,
      skippedByPreferenceCount: 0,
      failedCount: 0,
      invalidRecipientCount: 0,
      attemptsUsed: 0
    };

    if (items.length === 0) return report;

    const validIds = [
      ...new Set(items.map((i) => i.userId).filter((id) => mongoose.Types.ObjectId.isValid(id)))
    ];
    const users = validIds.length
      ? await User.find({ _id: { $in: validIds } }).select('isActive notificationPreferences')
      : [];
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    for (const item of items) {
      const recipient = userMap.get(item.userId);
      if (!recipient || !recipient.isActive) {
        report.invalidRecipientCount++;
        continue;
      }

      if (!isAllowedByPreferences(recipient.notificationPreferences, item.preferenceKey)) {
        report.skippedByPreferenceCount++;
        continue;
      }

      try {
        const outcome = await persistWithBoundedRetry(item);
        report.attemptsUsed += outcome.attempts;
        if (outcome.status === 'sent') {
          report.sentCount++;
        } else {
          report.deduplicatedCount++;
        }
      } catch (err) {
        report.failedCount++;
        report.attemptsUsed += MAX_DELIVERY_ATTEMPTS;
        logger.warn('NotificationAgent delivery failed after bounded retries', {
          eventName: item.eventName,
          userId: item.userId,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }

    return report;
  },

  async emitDomainEvent(
    event:
      | {
          eventName: 'MATCH_CANDIDATE_CREATED';
          lostItemId: string;
          lostTitle: string;
          lostOwnerId?: string;
          foundItemId: string;
          foundTitle: string;
          foundOwnerId?: string;
          score: number;
        }
      | {
          eventName: 'INVESTIGATION_UPDATED';
          reportType: 'lost' | 'found';
          reportId: string;
          ownerId?: string;
          status: 'COMPLETED' | 'PARTIAL_FAILURE';
          matchCount: number;
        }
      | {
          eventName: 'OWNERSHIP_CLAIM_CREATED';
          claimId: string;
          foundItemId: string;
          foundTitle: string;
          finderId?: string;
        }
      | {
          eventName: 'VERIFICATION_REQUIRED';
          claimId: string;
          claimantId: string;
          itemTitle: string;
        }
      | {
          eventName: 'VERIFICATION_COMPLETED';
          claimId: string;
          claimantId: string;
          score: number;
        }
      | {
          eventName: 'REVIEW_REQUIRED';
          claimId: string;
          itemTitle: string;
          reason: string;
        }
      | {
          eventName: 'CLAIM_APPROVED' | 'CLAIM_REJECTED';
          claimId: string;
          claimantId: string;
          finderId?: string;
          itemTitle: string;
        }
      | {
          eventName: 'HANDOVER_SCHEDULED';
          claimId: string;
          claimantId: string;
          finderId?: string;
          handoverLocation?: string;
        }
      | {
          eventName: 'ITEM_RECOVERED';
          claimId: string;
          claimantId: string;
          finderId?: string;
          itemTitle: string;
        }
  ): Promise<NotificationAgentReport> {
    const dispatches: NotificationDispatchItem[] = [];

    switch (event.eventName) {
      case 'MATCH_CANDIDATE_CREATED': {
        const dedupKey = `match:${event.lostItemId}:${event.foundItemId}`;
        if (event.lostOwnerId) {
          dispatches.push({
            userId: event.lostOwnerId,
            type: 'POTENTIAL_MATCH',
            eventName: 'MATCH_CANDIDATE_CREATED',
            preferenceKey: 'matchAlerts',
            title: `Potential Match Found (${event.score}%)`,
            message: `Found report "${event.foundTitle}" matched your lost report "${event.lostTitle}".`,
            relatedEntityType: 'LostItem',
            relatedEntityId: event.lostItemId,
            actionUrl: `/reports/lost/${event.lostItemId}`,
            dedupKey
          });
        }
        if (event.foundOwnerId) {
          dispatches.push({
            userId: event.foundOwnerId,
            type: 'POTENTIAL_MATCH',
            eventName: 'MATCH_CANDIDATE_CREATED',
            preferenceKey: 'matchAlerts',
            title: `Potential Owner Match (${event.score}%)`,
            message: `Your found report "${event.foundTitle}" matched lost report "${event.lostTitle}".`,
            relatedEntityType: 'FoundItem',
            relatedEntityId: event.foundItemId,
            actionUrl: `/reports/found/${event.foundItemId}`,
            dedupKey
          });
        }
        break;
      }

      case 'INVESTIGATION_UPDATED': {
        if (event.ownerId) {
          dispatches.push({
            userId: event.ownerId,
            type: 'SYSTEM',
            eventName: 'INVESTIGATION_UPDATED',
            preferenceKey: 'investigationUpdates',
            title:
              event.status === 'PARTIAL_FAILURE'
                ? 'Investigation Completed with Warnings'
                : 'Investigation Complete',
            message: `AI investigation finished for your ${event.reportType} report with ${event.matchCount} candidate match(es) recorded.`,
            relatedEntityType: event.reportType === 'lost' ? 'LostItem' : 'FoundItem',
            relatedEntityId: event.reportId,
            actionUrl: `/reports/${event.reportType}/${event.reportId}`
          });
        }
        break;
      }

      case 'OWNERSHIP_CLAIM_CREATED': {
        if (event.finderId) {
          dispatches.push({
            userId: event.finderId,
            type: 'CLAIM_UPDATE',
            eventName: 'OWNERSHIP_CLAIM_CREATED',
            preferenceKey: 'claimUpdates',
            title: 'Ownership Claim Initiated',
            message: `A user initiated an ownership claim for your found item "${event.foundTitle}".`,
            relatedEntityType: 'FoundItem',
            relatedEntityId: event.foundItemId,
            actionUrl: `/reports/found/${event.foundItemId}`,
            dedupKey: `claim-created:${event.claimId}`
          });
        }
        break;
      }

      case 'VERIFICATION_REQUIRED': {
        dispatches.push({
          userId: event.claimantId,
          type: 'VERIFICATION_UPDATE',
          eventName: 'VERIFICATION_REQUIRED',
          preferenceKey: 'claimUpdates',
          title: 'Ownership Verification Required',
          message: `Answer the private verification challenge for "${event.itemTitle}" to proceed.`,
          relatedEntityType: 'OwnershipClaim',
          relatedEntityId: event.claimId,
          actionUrl: `/claims/${event.claimId}`,
          dedupKey: `verify-req:${event.claimId}`
        });
        break;
      }

      case 'VERIFICATION_COMPLETED': {
        dispatches.push({
          userId: event.claimantId,
          type: 'VERIFICATION_UPDATE',
          eventName: 'VERIFICATION_COMPLETED',
          preferenceKey: 'claimUpdates',
          title: 'Verification Answers Evaluated',
          message: `Your verification responses were evaluated (${event.score}%). A staff reviewer will confirm next steps.`,
          relatedEntityType: 'OwnershipClaim',
          relatedEntityId: event.claimId,
          actionUrl: `/claims/${event.claimId}`
        });
        break;
      }

      case 'REVIEW_REQUIRED': {
        const reviewers = await User.find({
          role: { $in: ['reviewer', 'admin'] },
          isActive: true
        }).select('_id');
        for (const rev of reviewers) {
          dispatches.push({
            userId: rev._id.toString(),
            type: 'CLAIM_UPDATE',
            eventName: 'REVIEW_REQUIRED',
            preferenceKey: 'reviewerAlerts',
            title: 'Staff Review Required',
            message: `Claim for "${event.itemTitle}" requires reviewer attention (${event.reason}).`,
            relatedEntityType: 'OwnershipClaim',
            relatedEntityId: event.claimId,
            actionUrl: '/reviewer',
            dedupKey: `review-req:${event.claimId}:${event.reason}`
          });
        }
        break;
      }

      case 'CLAIM_APPROVED':
      case 'CLAIM_REJECTED': {
        const approved = event.eventName === 'CLAIM_APPROVED';
        dispatches.push({
          userId: event.claimantId,
          type: 'CLAIM_UPDATE',
          eventName: event.eventName,
          preferenceKey: 'claimUpdates',
          title: approved ? 'Ownership Claim Approved' : 'Ownership Claim Rejected',
          message: `Your ownership claim for "${event.itemTitle}" has been ${approved ? 'approved' : 'rejected'} by an authorised reviewer.`,
          relatedEntityType: 'OwnershipClaim',
          relatedEntityId: event.claimId,
          actionUrl: `/claims/${event.claimId}`,
          dedupKey: `claim-decision:${event.claimId}:${event.eventName}`
        });
        if (approved && event.finderId) {
          dispatches.push({
            userId: event.finderId,
            type: 'CLAIM_UPDATE',
            eventName: event.eventName,
            preferenceKey: 'claimUpdates',
            title: 'Claim Approved for Found Item',
            message: `A reviewer approved the ownership claim for "${event.itemTitle}". Handover can now be scheduled.`,
            relatedEntityType: 'OwnershipClaim',
            relatedEntityId: event.claimId,
            actionUrl: `/claims/${event.claimId}`,
            dedupKey: `claim-decision-finder:${event.claimId}`
          });
        }
        break;
      }

      case 'HANDOVER_SCHEDULED': {
        dispatches.push({
          userId: event.claimantId,
          type: 'RECOVERY_UPDATE',
          eventName: 'HANDOVER_SCHEDULED',
          preferenceKey: 'recoveryUpdates',
          title: 'Item Handover Scheduled',
          message: `Handover has been scheduled${event.handoverLocation ? ` at ${event.handoverLocation}` : ''}.`,
          relatedEntityType: 'OwnershipClaim',
          relatedEntityId: event.claimId,
          actionUrl: `/claims/${event.claimId}`,
          dedupKey: `handover:${event.claimId}`
        });
        break;
      }

      case 'ITEM_RECOVERED': {
        const dedupKey = `recovered:${event.claimId}`;
        dispatches.push({
          userId: event.claimantId,
          type: 'RECOVERY_UPDATE',
          eventName: 'ITEM_RECOVERED',
          preferenceKey: 'recoveryUpdates',
          title: 'Item Successfully Recovered',
          message: `Recovery completed for "${event.itemTitle}". Case closed as RECOVERED.`,
          relatedEntityType: 'OwnershipClaim',
          relatedEntityId: event.claimId,
          actionUrl: `/claims/${event.claimId}`,
          dedupKey
        });
        if (event.finderId) {
          dispatches.push({
            userId: event.finderId,
            type: 'RECOVERY_UPDATE',
            eventName: 'ITEM_RECOVERED',
            preferenceKey: 'recoveryUpdates',
            title: 'Found Item Returned to Owner',
            message: `Handover confirmed for "${event.itemTitle}". Thank you for helping recover this item.`,
            relatedEntityType: 'OwnershipClaim',
            relatedEntityId: event.claimId,
            actionUrl: `/claims/${event.claimId}`,
            dedupKey: `recovered-finder:${event.claimId}`
          });
        }
        break;
      }
    }

    return this.dispatchBatch(dispatches);
  }
};
