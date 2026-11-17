import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['income', 'expense'],
    required: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    default: null,
  },
  date: {
    type: Date,
    required: true,
    index: true,
  },
  note: {
    type: String,
    trim: true,
    default: '',
  },
  isRecurring: {
    type: Boolean,
    default: false,
  },
  recurrence: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'yearly'],
    default: null,
    required() {
      return this.isRecurring;
    },
  },
  recurringId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Recurring',
    default: null,
  },
  recurrenceDate: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
});

transactionSchema.index({ userId: 1, date: 1 });
transactionSchema.index(
  { recurringId: 1, recurrenceDate: 1 },
  {
    unique: true,
    partialFilterExpression: {
      recurringId: { $type: 'objectId' },
      recurrenceDate: { $type: 'date' },
    },
  },
);

const Transaction = mongoose.models.Transaction
  || mongoose.model('Transaction', transactionSchema);

export default Transaction;
