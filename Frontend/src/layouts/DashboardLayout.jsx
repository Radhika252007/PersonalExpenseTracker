import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Navbar from '../components/Navbar'
import Sidebar from '../components/Sidebar'
import { useTheme } from '../context/useTheme'
export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { themeError } = useTheme()
  return <div className="app-shell"><Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} /><main className="main-area"><Navbar onMenu={() => setSidebarOpen(true)} />{themeError && <p className="theme-preference-error" role="alert">{themeError}</p>}<Outlet /></main></div>
}
