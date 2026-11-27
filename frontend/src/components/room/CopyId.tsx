'use client';

import { useState } from 'react';
import { FiLink } from 'react-icons/fi';
import Button from '../Buttton';

export default function CopyInvite({ text }: { text: string }) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(`/room/${encodeURIComponent(text)}`, window.location.origin).href);
      setMessage('Invite link copied.');
    } catch { setMessage('Copy the room ID below to invite a friend.'); }
  }
  return <div className="invite"><Button onClick={copy}><FiLink/> Copy invite link</Button><small>Room ID: <code>{text}</code></small><span role="status">{message}</span></div>;
}
