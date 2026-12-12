import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight, Compass, LogOut, Plus, ShieldCheck } from 'lucide-react'

export function Header({ onAddMemory, onAdminLogin, onAdminLogout, adminUser }) {
  const location = useLocation()
  return (
    <header className="site-header">
      <Link to="/" className="brand-lockup" aria-label="Elsewhere home">
        <span className="brand-mark"><Compass size={18} strokeWidth={1.6} /></span>
        <span className="brand-name">elsewhere<span>.</span></span>
      </Link>
      <nav className="main-nav" aria-label="Main navigation">
        <Link className={location.pathname === '/' ? 'active' : ''} to="/">The atlas</Link>
        <a href="/#journey-notes">Journal</a>
        <a href="/#about">About</a>
      </nav>
      <div className="header-actions">
        {adminUser ? (
          <div className="admin-user-status">
            <ShieldCheck size={14} />
            <span>{adminUser}</span>
            <button type="button" onClick={onAdminLogout} aria-label="Sign out of admin account"><LogOut size={14} /></button>
          </div>
        ) : (
          <button type="button" className="admin-header-login" onClick={onAdminLogin}><ShieldCheck size={14} /><span>Admin login</span></button>
        )}
        <button type="button" className="add-memory-button" onClick={onAddMemory}>
          <Plus size={16} /> <span>Add a memory</span>
        </button>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="site-footer" id="about">
      <div className="footer-topline" />
      <div className="footer-content">
        <div>
          <div className="footer-brand">elsewhere<span>.</span></div>
          <p>A little map of everywhere<br />that stayed with me.</p>
        </div>
        <div className="footer-right">
          <span>MADE OF MILES & MOMENTS</span>
          <Link to="/credits">Sources & copyrights <ArrowUpRight size={14} /></Link>
          <a href="#top">Back to top <ArrowUpRight size={14} /></a>
          <small>© {new Date().getFullYear()} Elsewhere Atlas</small>
        </div>
      </div>
    </footer>
  )
}
