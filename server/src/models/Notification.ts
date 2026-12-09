import mongoose, { type Document, Schema } from 'mongoose';
import {
  NOTIFICATION_DOMAIN_EVENTS,
  type NotificationDeliveryStatus,
  type NotificationDomainEvent,
  type NotificationType
} from '@traceback/shared';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  eventName?: NotificationDomainEvent;
  deliveryStatus: NotificationDeliveryStatus;
  attemptCount: number;
  errorMessage?: string;
  title: string;
  message: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  actionUrl?: string;
  isRead: boolean;
  dedupKey?: string;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'POTENTIAL_MATCH',
        'CLAIM_UPDATE',
        'VERIFICATION_UPDATE',
        'RECOVERY_UPDATE',
        'SYSTEM'
      ],
      required: true
    },
    eventName: {
      type: String,
      enum: NOTIFICATION_DOMAIN_EVENTS
    },
    deliveryStatus: {
      type: String,
      enum: ['SENT', 'SKIPPED_BY_PREFERENCE', 'FAILED'],
      default: 'SENT',
      required: true,
      index: true
    },
    attemptCount: { type: Number, default: 1, min: 1 },
    errorMessage: { type: String, maxlength: 300 },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, required: true, maxlength: 500 },
    relatedEntityType: { type: String },
    relatedEntityId: { type: String },
    actionUrl: { type: String, maxlength: 200 },
    isRead: { type: Boolean, default: false, index: true },
    dedupKey: { type: String }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

NotificationSchema.index(
  { userId: 1, dedupKey: 1 },
  { unique: true, partialFilterExpression: { dedupKey: { $type: 'string' } } }
);

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
