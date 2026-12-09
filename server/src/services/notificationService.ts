import type {
  NotificationDTO,
  NotificationPreferencesDTO
} from '@traceback/shared';
import { AppError } from '../middleware/errorHandler.js';
import type { INotification } from '../models/Notification.js';
import { User } from '../models/User.js';

export function toNotificationDTO(doc: INotification): NotificationDTO {
  return {
    id: doc._id.toString(),
    type: doc.type,
    eventName: doc.eventName,
    deliveryStatus: doc.deliveryStatus,
    attemptCount: doc.attemptCount,
    title: doc.title,
    message: doc.message,
    relatedEntityType: doc.relatedEntityType,
    relatedEntityId: doc.relatedEntityId,
    actionUrl: doc.actionUrl,
    isRead: doc.isRead,
    createdAt: doc.createdAt.toISOString()
  };
}

export async function getUserNotificationPreferences(
  userId: string
): Promise<NotificationPreferencesDTO> {
  const user = await User.findById(userId).select('notificationPreferences');
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return user.notificationPreferences;
}

export async function updateUserNotificationPreferences(
  userId: string,
  updates: Partial<NotificationPreferencesDTO>
): Promise<NotificationPreferencesDTO> {
  const setFields: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (typeof v === 'boolean') {
      setFields[`notificationPreferences.${k}`] = v;
    }
  }
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: setFields },
    { new: true }
  ).select('notificationPreferences');

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return user.notificationPreferences;
}
