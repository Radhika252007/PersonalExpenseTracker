import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, PiggyBank, Plus, WalletCards, X } from 'lucide-react'
import { formatINR } from '../data/dashboardMockData'
import { getBudgets, saveBudget } from '../services/budgetService'
import { createCategory } from '../services/categoryService'
import './Budgets.css'

const currentPeriod = () => {
  const now = new Date()
  return { month: now.getUTCMonth() + 1, year: now.getUTCFullYear() }
}
const errorMessage = (error) => error.response?.data?.errors?.[0]?.message
  || error.response?.data?.message
  || 'Unable to load budgets. Please try again.'

export default function Budgets() {
  const [period, setPeriod] = useState(currentPeriod)
  const [data, setData] = useState({ categories: [], budgets: [] })
  const [categoryId, setCategoryId] = useState('')
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creatingCategory, setCreatingCategory] = useState(false)
  const [categorySaving, setCategorySaving] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    getBudgets(period)
      .then((result) => {
        if (!active) return
        setData(result)
        setCategoryId((current) => current || result.categories[0]?.id || '')
      })
      .catch((requestError) => {
        if (active) setError(errorMessage(requestError))
      })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [period, refresh])

  const currentBudget = data.budgets.find((budget) => budget.categoryId === categoryId)
  const totals = useMemo(() => data.budgets.reduce((result, budget) => ({
    amount: result.amount + budget.amount,
    spent: result.spent + budget.spent,
  }), { amount: 0, spent: 0 }), [data.budgets])
  const remaining = totals.amount - totals.spent
  const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(period.year, period.month - 1, 1)))

  const updatePeriod = (field, value) => {
    setError('')
    setLoading(true)
    setPeriod((current) => ({ ...current, [field]: value }))
  }

  const changeCategory = (event) => {
    const nextCategoryId = event.target.value
    setCategoryId(nextCategoryId)
    const existing = data.budgets.find((budget) => budget.categoryId === nextCategoryId)
    setAmount(existing ? String(existing.amount) : '')
    setNotice('')
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!categoryId) return

    setError('')
    setNotice('')
    setSaving(true)
    try {
      await saveBudget(categoryId, { amount, ...period })
      setAmount('')
      setNotice('Budget saved successfully.')
      setLoading(true)
      setRefresh((value) => value + 1)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const submitCategory = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setCategorySaving(true)
    try {
      const category = await createCategory(categoryName.trim())
      setData((current) => ({
        ...current,
        categories: [...current.categories, category]
          .sort((left, right) => left.name.localeCompare(right.name)),
      }))
      setCategoryId(category.id)
      setAmount('')
      setCategoryName('')
      setCreatingCategory(false)
      setNotice('Category created. Set its budget for this month.')
      setLoading(true)
      setRefresh((value) => value + 1)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setCategorySaving(false)
    }
  }

  const chooseBudget = (budget) => {
    setCategoryId(budget.categoryId)
    setAmount(String(budget.amount))
    setNotice('')
  }

  return (
    <div className="page-content budgets-page">
      <header className="analytics-heading">
        <div>
          <p className="eyebrow">Plan your spending</p>
          <h2>Budgets</h2>
          <p className="muted">Set a monthly limit for each category and keep an eye on progress.</p>
        </div>
        <label className="budget-period">
          <span className="muted">Budget period</span>
          <span>
            <select aria-label="Budget month" value={period.month} onChange={(event) => updatePeriod('month', Number(event.target.value))}>
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, index, 1)))}
                </option>
              ))}
            </select>
            <input aria-label="Budget year" type="number" min="1" max="9999" value={period.year} onChange={(event) => updatePeriod('year', Number(event.target.value))} />
          </span>
        </label>
      </header>

      {error && <div className="error-message" role="alert">{error}</div>}
      {notice && <div className="success-message" role="status">{notice}</div>}

      <section className="budget-summary-grid" aria-label="Budget totals">
        <article className="card budget-summary-card">
          <span className="summary-icon blue"><WalletCards size={19} /></span>
          <p>Total planned</p>
          <strong>{formatINR(totals.amount)}</strong>
          <span className="muted">{monthLabel} {period.year}</span>
        </article>
        <article className="card budget-summary-card">
          <span className="summary-icon purple"><PiggyBank size={19} /></span>
          <p>Total spent</p>
          <strong>{formatINR(totals.spent)}</strong>
          <span className="muted">{data.budgets.length} {data.budgets.length === 1 ? 'category budget' : 'category budgets'}</span>
        </article>
        <article className={`card budget-summary-card ${remaining < 0 ? 'over-budget' : ''}`}>
          <span className={`summary-icon ${remaining < 0 ? 'red' : 'green'}`}>
            {remaining < 0 ? <AlertTriangle size={19} /> : <PiggyBank size={19} />}
          </span>
          <p>{remaining < 0 ? 'Over budget' : 'Remaining'}</p>
          <strong>{formatINR(Math.abs(remaining))}</strong>
          <span className="muted">{remaining < 0 ? 'Across all planned categories' : 'Across all planned categories'}</span>
        </article>
      </section>

      <div className="budgets-layout">
        <section className="card budget-editor">
          <div className="card-header">
            <div><h3><Plus size={17} /> Set a category budget</h3><span className="muted">Choose a monthly spending limit.</span></div>
            <button
              className="budget-add-category"
              type="button"
              aria-expanded={creatingCategory}
              aria-controls="budget-category-dialog"
              disabled={categorySaving}
              onClick={() => setCreatingCategory((current) => !current)}
            >
              {creatingCategory ? 'Cancel' : 'New category'}
            </button>
          </div>
          {data.categories.length ? (
            <form onSubmit={submit}>
              <label className="budget-form-field">
                <span>Category</span>
                <select value={categoryId} onChange={changeCategory} required>
                  {data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="budget-form-field">
                <span>Monthly limit (INR)</span>
                <input type="number" min="0" max="999999999.99" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="e.g. 5000" required />
              </label>
              {currentBudget && <p className="muted budget-current-value">Current limit: {formatINR(currentBudget.amount)} for this period</p>}
              <button className="primary-button" type="submit" disabled={saving || loading}>
                {saving ? 'Saving...' : 'Save budget'}
              </button>
            </form>
          ) : (
            <div className="budget-empty">
              <WalletCards size={25} />
              <strong>No categories available</strong>
              <span>Add categories before setting a budget.</span>
            </div>
          )}
        </section>

        <section className="card budget-list-card">
          <div className="card-header">
            <div><h3>Category progress</h3><span className="muted">Spending against each monthly limit</span></div>
            <span className="muted">{monthLabel} {period.year}</span>
          </div>
          {loading ? (
            <div className="budget-empty" role="status">Loading budgets...</div>
          ) : data.budgets.length ? (
            <div className="budget-progress-list">
              {data.budgets.map((budget) => {
                const overLimit = budget.percentUsed > 100
                const warning = budget.percentUsed >= 80
                return (
                  <button className="budget-progress-item" type="button" key={budget.id} onClick={() => chooseBudget(budget)}>
                    <span className="budget-progress-heading">
                      <span className="budget-category-name">
                        {budget.category.icon && <span>{budget.category.icon}</span>}
                        <strong>{budget.category.name}</strong>
                      </span>
                      <span className={overLimit ? 'expense' : 'muted'}>{formatINR(budget.spent)} / {formatINR(budget.amount)}</span>
                    </span>
                    <span className="budget-progress-track">
                      <span className={`${warning ? 'warn' : ''} ${overLimit ? 'over' : ''}`} style={{ width: `${Math.min(budget.percentUsed, 100)}%` }} />
                    </span>
                    <span className="budget-progress-footer">
                      <span>{overLimit ? `${formatINR(Math.abs(budget.remaining))} over limit` : `${formatINR(budget.remaining)} remaining`}</span>
                      <span>{budget.percentUsed.toFixed(1)}% used</span>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="budget-empty">
              <PiggyBank size={25} />
              <strong>No budgets for this month</strong>
              <span>Choose a category and set its spending limit to get started.</span>
            </div>
          )}
        </section>
      </div>

      {creatingCategory && (
        <div className="budget-modal-backdrop">
          <section
            className="card budget-category-dialog"
            id="budget-category-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="budget-category-title"
          >
            <div className="card-header">
              <div>
                <h3 id="budget-category-title">Create a category</h3>
                <span className="muted">Add a category before setting its budget.</span>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close category form"
                disabled={categorySaving}
                onClick={() => setCreatingCategory(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form className="budget-category-create-form" onSubmit={submitCategory}>
              <label className="budget-form-field">
                <span>Category name</span>
                <input
                  type="text"
                  maxLength="60"
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="e.g. Groceries"
                  required
                  autoFocus
                />
              </label>
              <div className="budget-dialog-actions">
                <button
                  className="transaction-filter-button secondary"
                  type="button"
                  disabled={categorySaving}
                  onClick={() => setCreatingCategory(false)}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={categorySaving}>
                  {categorySaving ? 'Creating...' : 'Create category'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
