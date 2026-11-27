'use client';

import Link from 'next/link';
import { FiArrowDown, FiArrowRight, FiArrowUpRight, FiLink, FiMessageCircle, FiPlay } from 'react-icons/fi';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import ClubPrint from '@/components/ClubPrint';
import ProgrammeBoard from '@/components/screening/Programme';
import { useAuth } from '@/context/AuthContext';

const guide = [
  { icon: FiLink, title: 'Save them a seat.', text: 'Open a room and send the invite. Add a passcode if you want to keep it just for your circle.' },
  { icon: FiPlay, title: 'Roll it together.', text: 'Bring a video link. When the host hits play, pauses, or skips ahead, everyone follows.' },
  { icon: FiMessageCircle, title: 'Talk through the credits.', text: 'Trade theories in the chat, or switch on a call when you want to hear everyone laugh.' },
];

export default function Home() {
  const { user } = useAuth();
  return <>
    <Header />
    <main id="main-content">
      <section className="hero wrap" aria-labelledby="hero-title">
        <ProgrammeBoard/>
        <ClubPrint />
      </section>
      <section id="guide" className="programme"><div className="wrap">
        <div className="guide-heading"><div><p className="eyebrow rule-label">Unlisted invitations</p><h2 className="section-title">A private night with friends.</h2></div><FiArrowDown aria-hidden="true"/></div>
        <div className="actions"><Link className="btn primary" href={user ? '/room#create' : '/auth/signup?next=%2Froom%23create'}>Start a private room <FiArrowUpRight/></Link><Link className="text-link" href="/room#join">Join by invite <FiArrowRight/></Link></div>
        <ol className="guide-grid">{guide.map(({icon: Icon, title, text}, index) => <li key={title}><div className="guide-meta"><span className="eyebrow">Act 0{index + 1}</span><Icon aria-hidden="true"/></div><h3>{title}</h3><p>{text}</p></li>)}</ol>
      </div></section>
    </main><Footer />
  </>;
}
