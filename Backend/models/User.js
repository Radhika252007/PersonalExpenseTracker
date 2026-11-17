import mongoose from 'mongoose';

const notificationPreferencesSchema = new mongoose.Schema({
  budgetAlerts: { type: Boolean, default: true },
  monthlySummary: { type: Boolean, default: true },
  recurringReminders: { type: Boolean, default: true },
  transactionAlerts: { type: Boolean, default: false },
}, { _id: false });

const settingsSchema = new mongoose.Schema({
  dateFormat: {
    type: String,
    enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
    default: 'DD/MM/YYYY',
  },
  theme: {
    type: String,
    enum: ['light', 'dark', 'system'],
    default: 'system',
  },
  language: {
    type: String,
    enum: ['en'],
    default: 'en',
  },
  monthlyBudget: {
    type: Number,
    min: 0,
    max: 999999999.99,
    default: 0,
  },
  budgetResetDay: {
    type: Number,
    min: 1,
    max: 28,
    default: 1,
  },
  notifications: {
    type: notificationPreferencesSchema,
    default: () => ({}),
  },
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  username: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
  },
  authVersion: {
    type: Number,
    min: 0,
    default: 0,
  },
  currency: {
    type: String,
    enum: ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'],
    required: true,
    uppercase: true,
    trim: true,
    default: 'INR',
  },
  settings: {
    type: settingsSchema,
    default: () => ({}),
  },
  monthlyIncome: {
    type: Number,
    min: 0,
    default: 0,
  },
}, {
  timestamps: true,
});

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
