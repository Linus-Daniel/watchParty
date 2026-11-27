'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FiArrowDown } from 'react-icons/fi';
import { useAuth } from '@/context/AuthContext';
import RoomForm from '@/components/room/RoomForm';
import RoomShelf from '@/components/room/RoomShelf';

export default function Lobby() {
  const router=useRouter();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (user && ['#create', '#join'].includes(window.location.hash)) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [user]);
  if (loading) return <p className="notice" role="status">Opening the lobby…</p>;
  if (!user) return <section className="notice form-stack"><p className="eyebrow rule-label">Unlisted rooms</p><h1 className="page-title">The lobby.</h1><p>Open your full invite link, or enter its room ID. Guest viewing depends on the host’s settings.</p><form id="join" className="form-stack" onSubmit={e=>{e.preventDefault();router.push(`/room/${encodeURIComponent(String(new FormData(e.currentTarget).get('roomId')).trim())}`);}}><label>Room ID<input className="room-input" name="roomId" required pattern="[a-f0-9]{16}"/></label><button className="btn secondary">Open invitation</button></form><Link className="btn primary" href="/auth/login?next=%2Froom">Sign in for member rooms</Link></section>;
  return <>
    <div className="lobby-heading"><p className="eyebrow rule-label">WatchParty / Member entrance</p><h1 className="page-title">The lobby.</h1><p className="lede">A room of your own, or a seat with friends.</p></div>
    <nav className="lobby-nav" aria-label="Lobby shortcuts"><a href="#rooms">Your rooms <FiArrowDown/></a><a href="#join">Join <FiArrowDown/></a><a href="#create">Create <FiArrowDown/></a></nav>
    <RoomShelf/>
    <div className="lobby-grid"><RoomForm mode="join"/><RoomForm mode="create"/></div>
  </>;
}
