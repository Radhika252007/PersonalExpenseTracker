import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  name: {
    type: String,
    required: true,
    trim: true,
  },
  type: {
    type: String,
    enum: ['income', 'expense', 'both'],
    default: 'both',
  },
  icon: {
    type: String,
    trim: true,
    default: '',
  },
  color: {
    type: String,
    trim: true,
    default: '',
  },
  budgetLimit: {
    type: Number,
    min: 0,
    default: 0,
  },
});

const Category = mongoose.models.Category
  || mongoose.model('Category', categorySchema);

export default Category;
