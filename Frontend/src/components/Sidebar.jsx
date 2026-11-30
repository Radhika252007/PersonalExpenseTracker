import { useState } from 'react'
import { BarChart3, CalendarClock, LayoutDashboard, LogOut, Receipt, Settings, WalletCards, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const links = [
  ['Dashboard', '/dashboard', LayoutDashboard], ['Transactions', '/transactions', Receipt], ['Budgets', '/budgets', WalletCards],
  ['Reports & Analytics', '/reports', BarChart3], ['Recurring Transactions', '/recurring', CalendarClock], ['Settings', '/settings', Settings],
]
export default function Sidebar({ open, onClose }) {
  const { logout } = useAuth()
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    if (!window.confirm('Are you sure you want to log out?')) return

    setLoggingOut(true)
    try {
      await logout()
    } catch (error) {
      window.alert(error.response?.data?.message || 'Unable to contact the server while logging out.')
    } finally {
      setLoggingOut(false)
    }
  }

  return <aside className={`sidebar ${open ? 'open' : ''}`}>
    <div className="brand"><span className="brand-mark">₿</span> PennyWise <button className="icon-button mobile-close" onClick={onClose}><X size={18} /></button></div>
    <div className="nav-label">Workspace</div>
    <nav>
      {links.map(([label, path, Icon]) => <NavLink key={path} to={path} onClick={onClose} className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}><Icon size={17} />{label}</NavLink>)}
      <button className="sidebar-link" type="button" onClick={handleLogout} disabled={loggingOut}>
        <LogOut size={17} />{loggingOut ? 'Logging out...' : 'Logout'}
      </button>
    </nav>
  </aside>
}
