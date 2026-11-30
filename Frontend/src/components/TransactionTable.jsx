import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'

const formatCurrency = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(amount)

const formatDate = (date) => new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
}).format(new Date(`${date}T00:00:00Z`))

export default function TransactionTable({ transactions, loading, error }) {
  return (
    <article className="card transactions-card">
      <div className="card-header">
        <div><h3>Recent transactions</h3><span className="muted">Your latest financial activity</span></div>
        <Link className="view-all" to="/transactions">View all</Link>
      </div>
      {loading ? <p className="muted">Loading transactions...</p>
        : error ? <p className="error-message" role="alert">{error}</p>
          : transactions.length === 0 ? <p className="muted">No transactions yet.</p>
            : transactions.map((item) => {
              const isIncome = item.type === 'income'
              const Icon = isIncome ? ArrowDownLeft : ArrowUpRight
              return (
                <div className="transaction-row" key={item.id}>
                  <div className="transaction-meta">
                    <span className={`transaction-icon ${isIncome ? 'green' : 'red'}`}><Icon size={16} /></span>
                    <div><strong>{item.description || (isIncome ? 'Income' : 'Expense')}</strong><span>{formatDate(item.date)} · {isIncome ? 'Income' : 'Expense'}</span></div>
                  </div>
                  <span className={`amount ${item.type}`}>{isIncome ? '+' : '-'}{formatCurrency(item.amount)}</span>
                </div>
              )
            })}
    </article>
  )
}
