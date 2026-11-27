'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FiArrowUpRight } from 'react-icons/fi';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

export default function RoomShelf() {
  const { user } = useAuth();
  const [rooms, setRooms] = useState<{ roomId: string; roomName: string }[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    function refresh() {
      setStatus('loading');
      api.get('/rooms', {signal: controller.signal}).then(({ data }) => { if (!controller.signal.aborted) { setRooms(data.rooms); setStatus('ready'); } }).catch(() => { if (!controller.signal.aborted) setStatus('error'); });
    }
    refresh(); window.addEventListener('rooms:changed', refresh);
    return () => { controller.abort(); window.removeEventListener('rooms:changed', refresh); };
  }, [user?._id, attempt]);
  return <section id="rooms" className="shelf"><h2 className="eyebrow">Your rooms</h2>
    {status === 'loading' ? <p role="status">Checking your screenings…</p> : status === 'error' ? <p>Could not load your rooms. <button className="inline-link" onClick={() => setAttempt(value => value + 1)}>Retry</button></p> : rooms.length ? <ul>{rooms.map(room => <li key={room.roomId}><Link href={`/room/${room.roomId}`}>{room.roomName}<FiArrowUpRight/></Link></li>)}</ul> : <p>No screenings yet. Rooms you create or join will appear here.</p>}
  </section>;
}
