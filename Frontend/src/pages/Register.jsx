import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
export default function Register() {
  const { user, register } = useAuth(); const navigate = useNavigate(); const [show, setShow] = useState(false); const [loading, setLoading] = useState(false); const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '', terms: false }); const [error, setError] = useState('')
  if (user) return <Navigate to="/dashboard" replace />
  const update = (key) => (event) => setForm({ ...form, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value })
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!form.username || !form.email || !form.password || !form.confirm) return setError('Please complete every field.')
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(form.username)) return setError('Username must be 3-30 characters: letters, numbers and underscores only.')
    if (form.password.length < 8 || !/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password) || !/[0-9]/.test(form.password)) return setError('Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number.')
    if (new TextEncoder().encode(form.password).length > 72) return setError('Password must be no more than 72 bytes.')
    if (form.password !== form.confirm) return setError('Passwords do not match.')
    if (!form.terms) return setError('Please accept the terms to continue.')
    setLoading(true)
    try {
      await register({ username: form.username, email: form.email, password: form.password })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.response?.data?.errors?.[0]?.message || err.response?.data?.message || 'Unable to create your account. Please try again.')
    } finally {
      setLoading(false)
    }
  }
  const strength = form.password.length >= 12 ? 'Strong' : form.password.length >= 8 ? 'Good' : form.password ? 'Too short' : ''
  return <main className="auth-page"><section className="auth-card"><div className="brand"><span className="brand-mark">₿</span> PennyWise</div><h1>Create your account</h1><p className="intro">Set up your personal finance workspace.</p><form onSubmit={submit}><div className="form-group"><label htmlFor="name">Username</label><input id="name" autoComplete="username" value={form.username} onChange={update('username')} placeholder="Choose a username" /></div><div className="form-group"><label htmlFor="register-email">Email address</label><input id="register-email" type="email" autoComplete="email" value={form.email} onChange={update('email')} placeholder="you@example.com" /></div><div className="form-group"><label htmlFor="register-password">Password</label><div className="input-wrap"><input id="register-password" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={update('password')} placeholder="At least 8 characters" /><button className="toggle-password" type="button" onClick={() => setShow(!show)} aria-label="Toggle password visibility">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{strength && <small className={strength === 'Too short' ? 'negative' : 'positive'}>{strength} password</small>}</div><div className="form-group"><label htmlFor="confirm">Confirm password</label><input id="confirm" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.confirm} onChange={update('confirm')} placeholder="Repeat your password" /></div><label className="muted"><input type="checkbox" checked={form.terms} onChange={update('terms')} /> I agree to the terms and conditions.</label>{error && <div className="error-message">{error}</div>}<button className="primary-button" disabled={loading}>{loading ? 'Creating account...' : 'Create account'}</button></form><p className="auth-foot">Already have an account? <Link to="/login">Sign in</Link></p></section></main>
}
