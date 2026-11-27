'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { FiArrowLeft } from 'react-icons/fi';
import { SocketProvider, useSocket } from '@/context/socketContext';
import { useAuth } from '@/context/AuthContext';
import { Playback, request, Snapshot } from '@/lib/roomSocket';
import type { TimedPlayback } from '@/components/room/Videoplayer';
import RoomForm from '@/components/room/RoomForm';
import VideoChatRoom from '@/components/room/VideoChatRoom';
import Chat from '@/components/room/Chat';
import CopyText from '@/components/room/CopyId';
import { errorText } from '@/lib/api';
import { cached, localTime, Ticket } from '@/lib/audience';
import { useFeed } from '@/lib/useFeed';
import MemberSettings,{Roster} from '@/components/room/MemberSettings';
import {GuestEntry,GuestView} from '@/components/room/GuestInvite';

const VideoPlayer = dynamic(() => import('@/components/room/Videoplayer'), { ssr: false });
function RoomView({ roomId, roster, refresh }: { roomId: string; roster:Roster;refresh:()=>void }) {
  const { user, loading } = useAuth();
  const { socket, isConnected, error: connectionError } = useSocket();
  const [room, setRoom] = useState<Snapshot | null>(null);
  const [playback, setPlayback] = useState<TimedPlayback | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();
  useEffect(() => {
    setRoom(null); setPlayback(null); setError('');
    if (!socket || !isConnected) return;
    let active = true;
    const state = (incoming: Playback) => {
      if (incoming.roomId !== roomId || !active) return;
      const timed = { ...incoming, receivedAt: performance.now() };
      setPlayback(previous => !previous || previous.revision <= timed.revision ? timed : previous);
    };
    const closed = (event: { roomId: string }) => {
      if (event.roomId !== roomId) return;
      active = false; setRoom(null); window.dispatchEvent(new Event('rooms:changed')); router.replace('/room');
    };
    const handover = (event:{roomId:string;hostId:string}) => {if(event.roomId===roomId){setRoom(value=>value?{...value,hostId:event.hostId}:value);refresh();}};
    socket.on('room:host',handover);socket.on('playback:state', state); socket.on('room:closed', closed);
    request<Snapshot>(socket, 'room:join', { roomId }).then(snapshot => { if (active) { state(snapshot.state); setRoom(snapshot); } }).catch(error => { if (active) setError(errorText(error)); });
    return () => { active = false; socket.off('room:host',handover);socket.off('playback:state', state); socket.off('room:closed', closed); if (socket.connected) socket.emit('room:leave', { roomId }); };
  }, [roomId, socket, isConnected, attempt, router]);
  if (loading) return <p className="notice" role="status">Checking your ticket…</p>;
  if (!user) return <section className="notice"><p className="eyebrow rule-label">Guest admission</p><h1 className="page-title">You’re invited.</h1><p>Sign in to take your seat in this screening.</p><Link className="btn primary" href={`/auth/login?next=${encodeURIComponent(`/room/${roomId}`)}`}>Sign in to join this room</Link></section>;
  if (!socket || !isConnected) return <p className="notice" role="status">{connectionError || 'Connecting to the screening…'}</p>;
  if (!room || !playback) return error ? <section className="entry-form"><RoomForm mode="join" initialRoomId={roomId} onJoined={() => setAttempt(value => value + 1)}/><p className="muted" role="status">{error}</p></section> : <p className="notice" role="status">Opening the screening…</p>;
  const host = user._id === room.hostId;
  return <section className="screening"><Link className="back-link" href="/room"><FiArrowLeft/> Create or join a room</Link>
    <header className="screening-head"><div><p className="eyebrow rule-label">Unlisted room / {host ? 'Host' : 'Member'}</p><h1 className="page-title">{room.roomName}</h1><p>Host: {roster.members.find(member=>member.id===room.hostId)?.name} · Expires {localTime(roster.expiresAt)}</p></div><CopyText text={roomId}/></header>
    {error && <p role="alert">{error}</p>}<div className="screening-grid"><VideoPlayer key={playback.url} state={playback} socket={socket} host={host}/><Chat roomId={roomId} socket={socket}/></div>
    <VideoChatRoom socket={socket} roomId={roomId}/>
    <MemberSettings roomId={roomId} host={host} roster={roster} refresh={refresh}/>
  </section>;
}
function Entrance({id}: {id:string}) {
  const {user,loading,token}=useAuth();const path=`/rooms/${encodeURIComponent(id)}/guest-access`;
  const [ticket,setTicket]=useState<Ticket>();const [ready,setReady]=useState(false);
  useEffect(()=>{setTicket(cached(path));setReady(true);},[path]);
  const members=useFeed<Roster>(ready && !ticket && user?`/rooms/${encodeURIComponent(id)}/members`:null,{member:true,token:token || undefined,interval:8000,retainOnDisconnect:true});
  if(!ready || loading)return <p className="notice">Checking admission…</p>;
  if(ticket)return <GuestView path={path} ticket={ticket} onExit={()=>setTicket(undefined)}/>;
  if(user && members.data)return <>{members.error && <p>Member list could not be refreshed. <button className="inline-link" onClick={members.refresh}>Retry</button></p>}<SocketProvider><RoomView roomId={id} roster={members.data} refresh={members.refresh}/></SocketProvider>{members.data.allowGuestViewers && <details className="room-settings"><summary>Switch to watch-only admission</summary><GuestEntry path={path} onEnter={setTicket}/></details>}</>;
  if(user && !members.error)return <p className="notice">Checking membership…</p>;
  return <section className="entry-form form-stack"><p className="eyebrow rule-label">Unlisted invitation</p><h1 className="page-title">You’re invited.</h1><GuestEntry path={path} onEnter={setTicket}/>{user ? <><RoomForm mode="join" initialRoomId={id} onJoined={members.refresh}/>{members.error && ![403,404].includes(members.status!) && <p>{members.error} <button className="inline-link" onClick={members.refresh}>Retry membership</button></p>}</> : <Link className="btn secondary" href={`/auth/login?next=${encodeURIComponent(`/room/${id}`)}`}>Sign in to join this room</Link>}</section>;
}
export default function RoomPage(){const {id}=useParams<{id:string}>();return <Entrance key={id} id={id}/>;
}
