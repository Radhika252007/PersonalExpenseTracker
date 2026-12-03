import { useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Receipt, Save, Trash2, X } from 'lucide-react'
import { createTransaction, deleteTransaction, listTransactions, updateTransaction } from '../services/transactionService'
import { getCategories } from '../services/categoryService'

const PAGE_SIZE = 20
const formatCurrency = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
}).format(amount)
const formatDate = (date) => new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(`${date}T00:00:00Z`))
const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const errorMessage = (error, fallback) => error.response?.data?.errors?.[0]?.message
  || error.response?.data?.message
  || fallback

export default function Transactions() {
  const [transactions, setTransactions] = useState([])
  const [categories, setCategories] = useState([])
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 0 })
  const [filter, setFilter] = useState({ type: '', from: '', to: '', category: '' })
  const [filterDraft, setFilterDraft] = useState({ type: '', from: '', to: '', category: '' })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({
    type: 'expense',
    amount: '',
    date: today(),
    description: '',
    categoryId: '',
  })

  useEffect(() => {
    let active = true
    getCategories()
      .then((result) => { if (active) setCategories(result) })
      .catch((requestError) => {
        if (active) setCategoryError(errorMessage(requestError, 'Unable to load categories.'))
      })
      .finally(() => { if (active) setCategoriesLoading(false) })

    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    listTransactions({
      page,
      limit: PAGE_SIZE,
      ...Object.fromEntries(Object.entries(filter).filter(([, value]) => value)),
    })
      .then((result) => {
        if (!active) return
        setTransactions(result.data)
        setMeta(result.meta)
      })
      .catch((requestError) => {
        if (active) setError(errorMessage(requestError, 'Unable to load transactions. Please try again.'))
      })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [page, filter, refresh])

  const updateForm = (event) => {
    const { name, value } = event.target
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === 'type' && current.categoryId && !categoryMatchesType(current.categoryId, value)
        ? { categoryId: '' }
        : {}),
    }))
  }

  const updateEditForm = (event) => {
    const { name, value } = event.target
    setEditForm((current) => ({
      ...current,
      [name]: value,
      ...(name === 'type' && current.categoryId && !categoryMatchesType(current.categoryId, value)
        ? { categoryId: '' }
        : {}),
    }))
  }

  const categoryMatchesType = (categoryId, type) => {
    const category = categories.find((item) => item.id === categoryId)
    return !category || !category.type || category.type === 'both' || category.type === type
  }
  const availableCategories = (type) => categories.filter((category) => (
    !category.type || category.type === 'both' || category.type === type
  ))

  const beginEdit = (transaction) => {
    setError('')
    setNotice('')
    setEditingId(transaction.id)
    setEditForm({
      type: transaction.type,
      amount: String(transaction.amount),
      date: transaction.date,
      description: transaction.description || '',
      categoryId: transaction.categoryId || '',
    })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditForm(null)
  }

  const saveEdit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusyId(editingId)
    try {
      await updateTransaction(editingId, {
        type: editForm.type,
        amount: editForm.amount,
        date: editForm.date,
        description: editForm.description.trim() || null,
        categoryId: editForm.categoryId || null,
      })
      cancelEdit()
      setLoading(true)
      setRefresh((current) => current + 1)
      setNotice('Transaction updated successfully.')
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to update the transaction. Please try again.'))
    } finally {
      setBusyId(null)
    }
  }

  const removeTransaction = async (transaction) => {
    const label = transaction.description || transaction.type
    if (!window.confirm(`Delete "${label}" transaction? This action cannot be undone.`)) return

    setError('')
    setNotice('')
    setBusyId(transaction.id)
    try {
      await deleteTransaction(transaction.id)
      if (editingId === transaction.id) cancelEdit()
      setLoading(true)
      setRefresh((current) => current + 1)
      setNotice('Transaction deleted successfully.')
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to delete the transaction. Please try again.'))
    } finally {
      setBusyId(null)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    try {
      await createTransaction({
        type: form.type,
        amount: form.amount,
        date: form.date,
        categoryId: form.categoryId || null,
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
      })
      setForm((current) => ({
        ...current,
        amount: '',
        date: today(),
        description: '',
        categoryId: '',
      }))
      setLoading(true)
      setFilter({ type: '', from: '', to: '', category: '' })
      setFilterDraft({ type: '', from: '', to: '', category: '' })
      setPage(1)
      setRefresh((current) => current + 1)
      setNotice('Transaction added successfully.')
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to create the transaction. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-content">
      <div className="transaction-page-heading">
        <div>
          <p className="eyebrow">Manage your money</p>
          <h2>Your transactions</h2>
          <p className="muted">Add income and expenses, and review your activity.</p>
        </div>
      </div>

      <section className="card transaction-create-card">
        <div className="card-header">
          <div>
            <h3><Plus size={17} /> Add a transaction</h3>
            <span className="muted">Record an income or expense in your account.</span>
          </div>
        </div>
        <form className="transaction-form" onSubmit={submit}>
          <div className="form-group">
            <label htmlFor="transaction-type">Type</label>
            <select id="transaction-type" name="type" value={form.type} onChange={updateForm}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="transaction-amount">Amount (INR)</label>
            <input id="transaction-amount" name="amount" type="number" min="0.01" max="999999999.99" step="0.01" required value={form.amount} onChange={updateForm} placeholder="0.00" />
          </div>
          <div className="form-group">
            <label htmlFor="transaction-date">Date</label>
            <input id="transaction-date" name="date" type="date" required value={form.date} onChange={updateForm} />
          </div>
          <div className="form-group">
            <label htmlFor="transaction-category">Category <span className="muted">(optional)</span></label>
            <select id="transaction-category" name="categoryId" value={form.categoryId} onChange={updateForm} disabled={categoriesLoading}>
              <option value="">{categoriesLoading ? 'Loading categories...' : 'Uncategorized'}</option>
              {availableCategories(form.type).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="transaction-description">Description <span className="muted">(optional)</span></label>
            <input id="transaction-description" name="description" type="text" maxLength="200" value={form.description} onChange={updateForm} placeholder="e.g. Groceries" />
          </div>
          <button className="primary-button transaction-submit" disabled={saving}>
            {saving ? 'Saving...' : 'Add transaction'}
          </button>
        </form>
        {error && <div className="error-message" role="alert">{error}</div>}
        {categoryError && <div className="error-message" role="alert">{categoryError}</div>}
        {notice && <div className="success-message" role="status">{notice}</div>}
      </section>

      <section className="card transaction-list-card">
        <div className="card-header transaction-list-heading">
          <div>
            <h3>Transaction history</h3>
            <span className="muted">{meta.total} {meta.total === 1 ? 'transaction' : 'transactions'}</span>
          </div>
          <form className="transaction-filter-form" onSubmit={(event) => { event.preventDefault(); setLoading(true); setError(''); setFilter(filterDraft); setPage(1) }}>
            <label>
              <span className="muted">Type</span>
              <select aria-label="Filter transactions by type" value={filterDraft.type} onChange={(event) => setFilterDraft((current) => ({ ...current, type: event.target.value }))}>
                <option value="">All</option>
                <option value="income">Income</option>
                <option value="expense">Expenses</option>
              </select>
            </label>
            <label>
              <span className="muted">From</span>
              <input aria-label="Filter from date" type="date" value={filterDraft.from} onChange={(event) => setFilterDraft((current) => ({ ...current, from: event.target.value }))} />
            </label>
            <label>
              <span className="muted">To</span>
              <input aria-label="Filter to date" type="date" min={filterDraft.from || undefined} value={filterDraft.to} onChange={(event) => setFilterDraft((current) => ({ ...current, to: event.target.value }))} />
            </label>
            <label>
              <span className="muted">Category</span>
              <input aria-label="Filter by category name" type="search" maxLength="100" placeholder="Category name" value={filterDraft.category} onChange={(event) => setFilterDraft((current) => ({ ...current, category: event.target.value }))} />
            </label>
            <button type="submit" className="transaction-filter-button">Apply</button>
            <button type="button" className="transaction-filter-button secondary" onClick={() => { const empty = { type: '', from: '', to: '', category: '' }; setFilterDraft(empty); setFilter(empty); setPage(1); setLoading(true); setError('') }}>Clear</button>
          </form>
        </div>
        {loading ? (
          <p className="transaction-empty">Loading transactions...</p>
        ) : error ? (
          <p className="transaction-empty">Transaction history is unavailable.</p>
        ) : transactions.length === 0 ? (
          <div className="transaction-empty">
            <Receipt size={26} />
            <strong>No transactions yet</strong>
            <span>Your transactions will appear here after you add one.</span>
          </div>
        ) : (
          <div className="transaction-list">
            {transactions.map((transaction) => {
              const isIncome = transaction.type === 'income'
              const Icon = isIncome ? ArrowDownLeft : ArrowUpRight
              const categoryName = categories.find((category) => category.id === transaction.categoryId)?.name
              const title = categoryName || transaction.description || (isIncome ? 'Income' : 'Expense')
              const secondaryDescription = categoryName && transaction.description !== categoryName
                ? transaction.description
                : !categoryName ? 'Uncategorized' : ''
              if (editingId === transaction.id) {
                return (
                  <form className="transaction-edit-form" key={transaction.id} onSubmit={saveEdit}>
                    <div className="transaction-edit-fields">
                      <label>Type
                        <select name="type" value={editForm.type} onChange={updateEditForm}>
                          <option value="expense">Expense</option>
                          <option value="income">Income</option>
                        </select>
                      </label>
                      <label>Amount (INR)
                        <input name="amount" type="number" min="0.01" max="999999999.99" step="0.01" required value={editForm.amount} onChange={updateEditForm} />
                      </label>
                      <label>Date
                        <input name="date" type="date" required value={editForm.date} onChange={updateEditForm} />
                      </label>
                      <label>Category
                        <select name="categoryId" value={editForm.categoryId} onChange={updateEditForm} disabled={categoriesLoading}>
                          <option value="">Uncategorized</option>
                          {editForm.categoryId && !categories.some((category) => category.id === editForm.categoryId) && (
                            <option value={editForm.categoryId} disabled>Unavailable category</option>
                          )}
                          {availableCategories(editForm.type).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                        </select>
                      </label>
                      <label>Description
                        <input name="description" type="text" maxLength="200" value={editForm.description} onChange={updateEditForm} placeholder="Optional" />
                      </label>
                    </div>
                    <div className="transaction-row-actions">
                      <button className="transaction-action save" type="submit" disabled={busyId === transaction.id} aria-label="Save transaction changes" title="Save changes"><Save size={16} /><span>Save</span></button>
                      <button className="transaction-action" type="button" disabled={busyId === transaction.id} onClick={cancelEdit} aria-label="Cancel editing" title="Cancel"><X size={16} /><span>Cancel</span></button>
                    </div>
                  </form>
                )
              }
              return (
                <article className="transaction-list-row" key={transaction.id}>
                  <span className={`transaction-icon ${isIncome ? 'green' : 'red'}`}><Icon size={17} /></span>
                  <div className="transaction-list-details">
                    <strong>{title}</strong>
                    <span>{formatDate(transaction.date)} · {isIncome ? 'Income' : 'Expense'}{secondaryDescription ? ` · ${secondaryDescription}` : ''}</span>
                  </div>
                  <strong className={`transaction-list-amount ${transaction.type}`}>
                    {isIncome ? '+' : '-'}{formatCurrency(transaction.amount)}
                  </strong>
                  <div className="transaction-row-actions">
                    <button className="transaction-action" type="button" disabled={busyId === transaction.id} onClick={() => beginEdit(transaction)} aria-label={`Edit ${transaction.description || transaction.type}`} title="Edit transaction"><Pencil size={16} /></button>
                    <button className="transaction-action delete" type="button" disabled={busyId === transaction.id} onClick={() => removeTransaction(transaction)} aria-label={`Delete ${transaction.description || transaction.type}`} title="Delete transaction"><Trash2 size={16} /></button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
        {meta.totalPages > 1 && (
          <div className="transaction-pagination">
            <span className="muted">Page {page} of {meta.totalPages}</span>
            <div>
              <button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setError(''); setPage((current) => current - 1) }}>Previous</button>
              <button type="button" disabled={page >= meta.totalPages || loading} onClick={() => { setLoading(true); setError(''); setPage((current) => current + 1) }}>Next</button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
