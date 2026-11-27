'use client';
import { FormEvent, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { ChatMessage, request } from '@/lib/roomSocket';
import { errorText } from '@/lib/api';
import Button from '../Buttton';

type Cursor = { time: string; id: string } | null;
type Page = { messages: ChatMessage[]; before: Cursor };
function merge(current: ChatMessage[], incoming: ChatMessage[]) {
  return Array.from(new Map([...current, ...incoming].map(message => [message._id, message])).values()).sort((left, right) => left.timestamp.localeCompare(right.timestamp) || left._id.localeCompare(right._id));
}

export default function Chat({ roomId, socket }: { roomId: string; socket: Socket }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [before, setBefore] = useState<Cursor>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    function receive(message: ChatMessage) {
      if (message.roomId !== roomId) return;
      const nearBottom = !list.current || list.current.scrollHeight - list.current.scrollTop - list.current.clientHeight < 60;
      setMessages(current => merge(current, [message]));
      if (nearBottom) requestAnimationFrame(() => list.current?.scrollTo(0, list.current.scrollHeight));
    }
    socket.on('chat:message', receive);
    request<Page>(socket, 'chat:history', { roomId }).then(page => {
      if (!active) return;
      setBefore(page.before); setMessages(current => merge(current, page.messages));
      requestAnimationFrame(() => list.current?.scrollTo(0, list.current.scrollHeight));
    }).catch(error => { if (active) setError(errorText(error)); });
    return () => { active = false; socket.off('chat:message', receive); };
  }, [socket, roomId]);
  async function older() {
    setBusy(true);
    try {
      const page = await request<Page>(socket, 'chat:history', { roomId, before });
      setBefore(page.before); setMessages(current => merge(current, page.messages));
    } catch (error) { setError(errorText(error)); } finally { setBusy(false); }
  }
  async function send(event: FormEvent) {
    event.preventDefault(); if (!text.trim() || sending) return;
    setSending(true); setError('');
    try { await request(socket, 'chat:send', { roomId, content: text }); setText(''); }
    catch (error) { setError(errorText(error)); } finally { setSending(false); }
  }
  return <section className="panel"><div className="panel-head"><h2>Room chat</h2></div>
    {before && <Button variant="secondary" onClick={older} disabled={busy}>Older messages</Button>}
    <div className="chat-log" ref={list} role="log" aria-label="Room messages">{messages.length ? messages.map(message => <p key={message._id}><strong>{message.sender?.name || 'Former member'}</strong>: {message.content}</p>) : <p className="muted">Quiet in here. Be the first to say hello.</p>}</div>
    <form onSubmit={send} className="chat-form"><input className="room-input" aria-label="Message" placeholder="Write a message…" maxLength={2000} value={text} onChange={event => setText(event.target.value)} disabled={sending}/><Button disabled={!text.trim() || sending}>Send</Button></form>{error && <p role="alert">{error}</p>}
  </section>;
}
