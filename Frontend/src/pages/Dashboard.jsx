import { useEffect, useState } from 'react'
import { BarChart3, FileText, Plus, WalletCards } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatINR } from '../data/dashboardMockData'
import SummaryCard from '../components/SummaryCard'
import { CashFlowChart, ExpenseChart, SavingsChart } from '../components/ChartCard'
import TransactionTable from '../components/TransactionTable'
import MonthlyInsights from '../components/MonthlyInsights'
import { listAllTransactions } from '../services/transactionService'

const categoryColors = ['#347db0', '#61b38f', '#e5a056', '#896dc2', '#df7180']
const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

function createDashboardData(transactions, now) {
  const currentMonth = monthKey(now)
  let totalIncome = 0
  let totalExpenses = 0
  let monthlyIncome = 0
  let monthlyExpenses = 0
  let monthlyIncomeCount = 0
  let monthlyExpenseCount = 0
  let largestExpense = null
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1)
    return {
      key: monthKey(date),
      month: new Intl.DateTimeFormat('en', { month: 'short' }).format(date),
      income: 0,
      expenses: 0,
    }
  })
  const monthlyExpensesByDescription = new Map()

  for (const transaction of transactions) {
    const month = transaction.date.slice(0, 7)
    const value = Number(transaction.amount)
    const monthData = months.find((entry) => entry.key === month)

    if (transaction.type === 'income') {
      totalIncome += value
      if (monthData) monthData.income += value
      if (month === currentMonth) {
        monthlyIncome += value
        monthlyIncomeCount += 1
      }
    } else {
      totalExpenses += value
      if (monthData) monthData.expenses += value
      if (month === currentMonth) {
        monthlyExpenses += value
        monthlyExpenseCount += 1
        if (!largestExpense || value > largestExpense.amount) {
          largestExpense = {
            amount: value,
            description: transaction.description || 'Expense',
          }
        }
        const description = transaction.description?.trim() || 'Uncategorized'
        monthlyExpensesByDescription.set(
          description,
          (monthlyExpensesByDescription.get(description) || 0) + value,
        )
      }
    }
  }

  const expenseGroups = [...monthlyExpensesByDescription]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
  const topExpenses = expenseGroups.slice(0, 5).map((item, index) => ({
    ...item,
    color: categoryColors[index % categoryColors.length],
  }))
  if (expenseGroups.length > topExpenses.length) {
    topExpenses.push({
      name: 'Other',
      value: expenseGroups.slice(5).reduce((sum, item) => sum + item.value, 0),
      color: '#aab4c2',
    })
  }

  return {
    summaryCards: [
      { label: 'Total Balance', value: totalIncome - totalExpenses, note: 'All-time income minus expenses', icon: 'wallet', tone: 'blue' },
      { label: 'Monthly Income', value: monthlyIncome, note: `${monthlyIncomeCount} transaction${monthlyIncomeCount === 1 ? '' : 's'} this month`, icon: 'income', tone: 'green' },
      { label: 'Monthly Expenses', value: monthlyExpenses, note: `${monthlyExpenseCount} transaction${monthlyExpenseCount === 1 ? '' : 's'} this month`, icon: 'expense', tone: 'red' },
      { label: 'Monthly Savings', value: monthlyIncome - monthlyExpenses, note: 'Income minus expenses this month', icon: 'savings', tone: 'purple' },
    ],
    cashFlow: months.map(({ month, income, expenses }) => ({ month, income, expenses })),
    savingsTrend: months.map(({ month, income, expenses }) => ({ month, savings: income - expenses })),
    expenses: topExpenses,
    monthlyInsights: {
      transactionCount: monthlyIncomeCount + monthlyExpenseCount,
      largestExpense,
      averageExpense: monthlyExpenseCount ? monthlyExpenses / monthlyExpenseCount : 0,
    },
  }
}

export default function Dashboard() {
  const [now] = useState(() => new Date())
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listAllTransactions()
      .then((result) => { if (active) setTransactions(result) })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load your dashboard data.')
      })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [])

  const dashboard = createDashboardData(transactions, now)
  const todayLabel = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now)
  return (
    <div className="page-content">
      <div>
        <p className="eyebrow">{todayLabel}</p>
        <h2 style={{ margin: 0, font: '700 22px Manrope' }}>Your financial snapshot</h2>
      </div>
      {error && <div className="error-message" role="alert">{error}</div>}
      {loading && <p className="muted" role="status">Loading your financial activity...</p>}
      <div className="summary-grid">
        {dashboard.summaryCards.map((card) => <SummaryCard key={card.label} card={card} />)}
      </div>
      <div className="dashboard-grid">
        <CashFlowChart data={dashboard.cashFlow} />
        <ExpenseChart data={dashboard.expenses} />
      </div>
      <div className="dashboard-grid">
        <SavingsChart data={dashboard.savingsTrend} />
        <MonthlyInsights insights={dashboard.monthlyInsights} />
      </div>
      <div className="bottom-grid">
        <TransactionTable transactions={transactions.slice(0, 5)} loading={loading} error={error} />
        <article className="card chart-card">
          <div className="card-header">
            <div><h3>Quick actions</h3><span className="muted">Shortcuts for your workspace</span></div>
          </div>
          <div className="quick-actions">
            <Link className="quick-action" to="/transactions"><Plus size={16} />Add transaction</Link>
            <Link className="quick-action" to="/reports"><BarChart3 size={16} />View reports</Link>
            <Link className="quick-action" to="/budgets"><WalletCards size={16} />Manage budgets</Link>
          </div>
          <div className="demo-note"><FileText size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />Summary cards and charts use your saved transactions.</div>
        </article>
      </div>
      {!loading && !error && transactions.length === 0 && (
        <p className="dashboard-empty">{formatINR(0)} balance — add a transaction to start building your dashboard.</p>
      )}
    </div>
  )
}
