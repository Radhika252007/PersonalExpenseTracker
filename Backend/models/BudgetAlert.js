import mongoose from 'mongoose';

const budgetAlertSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: true,
  },
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
  },
  year: {
    type: Number,
    required: true,
    min: 1,
  },
}, {
  timestamps: true,
});

budgetAlertSchema.index(
  { userId: 1, categoryId: 1, month: 1, year: 1 },
  { unique: true },
);

const BudgetAlert = mongoose.models.BudgetAlert
  || mongoose.model('BudgetAlert', budgetAlertSchema);

export default BudgetAlert;
