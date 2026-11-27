'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FiArrowUpRight, FiLogOut } from 'react-icons/fi';
import { useAuth } from '@/context/AuthContext';

export function Wordmark() {
  return <Link className="wordmark" href="/" aria-label="WatchParty home"><svg width="32" height="30" viewBox="0 0 36 32" fill="none" aria-hidden="true"><path d="M1 6h7l4 16 5-16h6l-9 23H8zM20 1h6l4 17 4-11h2l-7 22h-5l-5-19z" fill="currentColor"/></svg><span>WatchParty</span></Link>;
}

export default function Header() {
  const { user, logout } = useAuth();
  const pathname = usePathname(); const home = pathname === '/';
  const back = /^\/(room\/|screenings\/)/.test(pathname) ? `?next=${encodeURIComponent(pathname)}` : '';
  return <header className="masthead"><div className="wrap masthead-inner">
    <Wordmark/>
    <nav aria-label="Main navigation">
      {home && <Link className="nav-guide" href="#guide">Private rooms</Link>}
      {user ? <><Link className="nav-room" href="/room">Rooms</Link><span className="greeting">Hello, {user.name}</span><button className="nav-outline" onClick={logout} aria-label="Logout"><FiLogOut aria-hidden="true"/><span>Logout</span></button></> : <><Link className="nav-signin" href={`/auth/login${back}`}>Sign in</Link><Link className="nav-outline" href={`/auth/signup${back}`}>Get started <FiArrowUpRight/></Link></>}
    </nav>
  </div></header>;
}
