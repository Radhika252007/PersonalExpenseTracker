export const summaryCards = [
  { label: 'Total Balance', value: 45000, note: 'Available across accounts', change: '+8.4%', icon: 'wallet', tone: 'blue' },
  { label: 'Monthly Income', value: 30000, note: 'Compared to last month', change: '+12.5%', icon: 'income', tone: 'green' },
  { label: 'Monthly Expenses', value: 9000, note: '12% lower than last month', change: '-12.0%', icon: 'expense', tone: 'red' },
  { label: 'Monthly Savings', value: 21000, note: 'Savings rate: 70%', change: '+18.2%', icon: 'savings', tone: 'purple' },
]
export const cashFlow = [
  { month: 'May', income: 22000, expenses: 14000 }, { month: 'Jun', income: 25000, expenses: 16000 },
  { month: 'Jul', income: 27000, expenses: 18000 }, { month: 'Aug', income: 25000, expenses: 15000 },
  { month: 'Sep', income: 28000, expenses: 17000 }, { month: 'Oct', income: 30000, expenses: 9000 },
]
export const expenses = [{ name: 'Food', value: 3000, color: '#347db0' }, { name: 'Transport', value: 2000, color: '#61b38f' }, { name: 'Shopping', value: 4000, color: '#e5a056' }]
export const savingsTrend = [{ month: 'May', savings: 8000 }, { month: 'Jun', savings: 9000 }, { month: 'Jul', savings: 9000 }, { month: 'Aug', savings: 10000 }, { month: 'Sep', savings: 11000 }, { month: 'Oct', savings: 21000 }]
export const transactions = [
  { title: 'Monthly Salary', category: 'Income', amount: 25000, method: 'Bank Transfer', type: 'income', icon: 'salary' },
  { title: 'Groceries', category: 'Expense', amount: 1500, method: 'UPI', type: 'expense', icon: 'food' },
  { title: 'Freelance Work', category: 'Income', amount: 5000, method: 'Bank Transfer', type: 'income', icon: 'work' },
  { title: 'Transport', category: 'Expense', amount: 800, method: 'UPI', type: 'expense', icon: 'transport' },
  { title: 'Shopping', category: 'Expense', amount: 2500, method: 'Credit Card', type: 'expense', icon: 'shopping' },
]
export const budgets = [{ name: 'Food', limit: 3000, spent: 2400 }, { name: 'Transport', limit: 2000, spent: 1200 }, { name: 'Shopping', limit: 5000, spent: 4500 }]
export const formatINR = (value) => `₹${value.toLocaleString('en-IN')}`
