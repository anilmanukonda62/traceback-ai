import { Router } from 'express';
import {
  UpdateNotificationPreferencesSchema,
  type ApiResponse,
  type NotificationDTO,
  type NotificationPreferencesDTO
} from '@traceback/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertValidObjectId, validateRequest } from '../middleware/validate.js';
import { Notification } from '../models/Notification.js';
import {
  getUserNotificationPreferences,
  toNotificationDTO,
  updateUserNotificationPreferences
} from '../services/notificationService.js';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const notifications = await Notification.find({
      userId: req.user!.id,
      deliveryStatus: 'SENT'
    })
      .sort({ createdAt: -1 })
      .limit(40);
    const response: ApiResponse<NotificationDTO[]> = {
      success: true,
      data: notifications.map(toNotificationDTO)
    };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.get('/preferences', async (req, res, next) => {
  try {
    const prefs = await getUserNotificationPreferences(req.user!.id);
    const response: ApiResponse<NotificationPreferencesDTO> = {
      success: true,
      data: prefs
    };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch(
  '/preferences',
  validateRequest({ body: UpdateNotificationPreferencesSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateUserNotificationPreferences(req.user!.id, req.body);
      const response: ApiResponse<NotificationPreferencesDTO> = {
        success: true,
        data: updated
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.patch('/read-all', async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user!.id, isRead: false },
      { $set: { isRead: true } }
    );
    res.status(200).json({ success: true, data: { updated: true } });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'notification ID');
    const updated = await Notification.findOneAndUpdate(
      { _id: id, userId: req.user!.id },
      { $set: { isRead: true } },
      { new: true }
    );
    if (!updated) {
      throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    }
    res.status(200).json({ success: true, data: toNotificationDTO(updated) });
  } catch (err) {
    next(err);
  }
});
