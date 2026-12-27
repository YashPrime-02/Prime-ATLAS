import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'

const TRAVEL_QUOTES = [
  'The world is a book, and those who do not travel read only one page.',
  'Not all those who wander are lost.',
  'Travel far enough, you meet yourself.',
  'A journey is best measured in friends rather than miles.',
  'Take only memories, leave only footprints.',
]

export function Header() {
  const location = useLocation()
  return (
    <header className="site-header">
      <Link to="/" className="brand-lockup" aria-label="Prime ElseWorlds home">
        <span className="brand-mark"><img src="/prime-elseworlds-mark.svg" alt="" /></span>
        <span className="brand-copy"><span className="brand-prime">PRIME</span><span className="brand-name">ElseWorlds</span></span>
      </Link>
      <nav className="main-nav" aria-label="Main navigation">
        <Link className={location.pathname === '/' ? 'active' : ''} to="/">The atlas</Link>
        <a href="/#journey-notes">Journal</a>
        <a href="/#about">About</a>
      </nav>
      <div className="header-actions" />
    </header>
  )
}

export function Footer() {
  const [quoteIndex, setQuoteIndex] = useState(() => Math.floor(Math.random() * TRAVEL_QUOTES.length))

  useEffect(() => {
    const timer = window.setInterval(() => {
      setQuoteIndex((current) => (current + 1) % TRAVEL_QUOTES.length)
    }, 6500)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <footer className="site-footer" id="about">
      <div className="footer-topline" />
      <div className="footer-content">
        <div>
          <div className="footer-brand-lockup">
            <span className="brand-mark"><img src="/prime-elseworlds-mark.svg" alt="" /></span>
            <span className="brand-copy"><span className="brand-prime">PRIME</span><span className="footer-brand-name">ElseWorlds</span></span>
          </div>
          <p>Every place has a story.<br />This is yours, mapped.</p>
          <div className="footer-about">
            <strong>Designed, developed & maintained by Yash Mishra</strong>
            <a href="https://www.linkedin.com/in/yash-mishra/" target="_blank" rel="noreferrer">
              LinkedIn <ArrowUpRight size={12} />
            </a>
          </div>
        </div>
        <blockquote className="footer-travel-quote" key={quoteIndex}>
          <span>FIELD NOTE</span>
          <p>“{TRAVEL_QUOTES[quoteIndex]}”</p>
        </blockquote>
        <div className="footer-right">
          <span>MADE OF MILES & MOMENTS</span>
          <Link to="/credits">Sources & copyrights <ArrowUpRight size={14} /></Link>
          <a href="#top">Back to top <ArrowUpRight size={14} /></a>
          <small>© {new Date().getFullYear()} Prime ElseWorlds</small>
        </div>
      </div>
    </footer>
  )
}
