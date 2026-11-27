'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import api, { errorText } from '@/lib/api';
import Button from '../Buttton';
import { FiArrowRight } from 'react-icons/fi';

export default function RoomForm({ mode, initialRoomId = '', onJoined }: { mode: 'join' | 'create'; initialRoomId?: string; onJoined?: () => void }) {
  const create = mode === 'create';
  const [privateRoom, setPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      const { data } = create ? await api.post('/rooms', { roomName: values.get('name'), videoUrl: values.get('url'), maxParticipants: Number(values.get('capacity')), isPrivate: privateRoom, allowGuestViewers:values.has('guests'), passcode: values.get('passcode') }) : await api.post(`/rooms/${encodeURIComponent(String(values.get('id')).trim())}/join`, { passcode: values.get('passcode') });
      window.dispatchEvent(new Event('rooms:changed'));
      router.push(`/room/${data.room.roomId}`); onJoined?.();
    } catch (error) { setError(errorText(error)); } finally { setBusy(false); }
  }
  return <form id={mode} onSubmit={submit} className="panel room-form form-stack">
    <div><p className="eyebrow rule-label">{create ? 'Host admission' : 'Member admission'}</p><h2>{create ? 'Create a room' : 'Join a room'}</h2><p className="muted">{create ? 'Choose a name for tonight’s screening.' : 'Join as a member for private chat and optional calls.'}</p></div>
    {create ? <>
      <label>Room name<input className="room-input" name="name" placeholder="Friday night at ours" required maxLength={100}/></label>
      <label>Starting video URL (optional)<input className="room-input" name="url" type="url"/></label>
      <label>Maximum participants<input className="room-input" name="capacity" type="number" defaultValue={10} min={2} max={50} required/></label>
      <label className="check-row"><input type="checkbox" checked={privateRoom} onChange={event => setPrivate(event.target.checked)}/> Require passcode</label>
      <label className="check-row"><input type="checkbox" name="guests"/> Allow guests to watch with the link</label><small>Unlisted even without a passcode. Guests cannot chat or call.</small>
    </> : <label>Room ID<input className="room-input" name="id" defaultValue={initialRoomId} autoCapitalize="none" spellCheck={false} required/></label>}
    {(!create || privateRoom) && <label>Room passcode{!create && ' (private rooms only)'}<input className="room-input" name="passcode" type="password" autoComplete="off" required={create} minLength={create ? 8 : undefined}/>{create && <small>Use at least 8 characters.</small>}</label>}
    {error && <p role="alert">{error}</p>}<Button disabled={busy}>{busy ? 'One moment…' : create ? 'Create room' : 'Join room'} <FiArrowRight/></Button>
  </form>;
}
