import { Wordmark } from './Header';

export default function Footer() {
  return <footer className="site-footer"><div className="wrap footer-inner"><Wordmark/><p>Good films. Better company.</p><small>© {new Date().getFullYear()} WatchParty</small></div></footer>;
}
