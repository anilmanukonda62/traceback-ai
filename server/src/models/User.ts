import mongoose, { type Document, Schema } from 'mongoose';
import {
  USER_ROLES,
  type NotificationPreferencesDTO,
  type UserRole
} from '@traceback/shared';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  notificationPreferences: NotificationPreferencesDTO;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationPreferencesSchema = new Schema<NotificationPreferencesDTO>(
  {
    inAppEnabled: { type: Boolean, default: true },
    matchAlerts: { type: Boolean, default: true },
    claimUpdates: { type: Boolean, default: true },
    reviewerAlerts: { type: Boolean, default: true },
    recoveryUpdates: { type: Boolean, default: true },
    investigationUpdates: { type: Boolean, default: true }
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'user', required: true },
    isActive: { type: Boolean, default: true },
    notificationPreferences: {
      type: NotificationPreferencesSchema,
      default: () => ({
        inAppEnabled: true,
        matchAlerts: true,
        claimUpdates: true,
        reviewerAlerts: true,
        recoveryUpdates: true,
        investigationUpdates: true
      })
    }
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
