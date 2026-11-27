'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { admit,audience,bearer,forget,localTime,problem,statusOf,Ticket } from '@/lib/audience';
import type { Playback } from '@/lib/roomSocket';
import { useFeed } from '@/lib/useFeed';
import ViewerPlayer from '../screening/ViewerPlayer';

export function GuestEntry({path,onEnter}: {path:string;onEnter:(ticket:Ticket)=>void}) {
  const access=useFeed<{passcodeRequired:boolean}>(path,{interval:0}); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  const [limited,setLimited]=useState(false);
  useEffect(()=>{if(!limited)return;const timer=setTimeout(()=>setLimited(false),15000);return ()=>clearTimeout(timer);},[limited]);
  if (!access.data) return access.error ? <p>{access.status===404?'Watch-only admission is not available for this invitation.':access.error} <button className="inline-link" onClick={access.refresh}>Check guest access again</button></p> : null;
  return <form className="panel form-stack" onSubmit={async event=>{
    event.preventDefault();if(busy || limited)return;
    const passcode=new FormData(event.currentTarget).get('passcode');setBusy(true);setError('');
    try {onEnter(await admit(path,passcode?{passcode}:{}));}
    catch(reason){setError(problem(reason));if(statusOf(reason)===404)access.refresh();if(statusOf(reason)===429)setLimited(true);}finally{setBusy(false);}
  }}><h2>Watch without an account</h2><p>Watch-only admission. No chat, camera or microphone.</p>
    {access.data.passcodeRequired && <label>Guest passcode<input className="room-input" type="password" name="passcode" required/></label>}
    {error&&<p role="alert">{error}</p>}<button className="btn primary" disabled={busy || limited}>Watch as guest</button></form>;
}
export function GuestView({path,ticket,onExit}: {path:string;ticket:Ticket;onExit:()=>void}) {
  const feed=useFeed<{roomName:string;expiresAt:string;state:Playback}>(`${path}/state`,{token:ticket.token}); const router=useRouter();
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const terminal=[401,403,404,410].includes(feed.status!);
  useEffect(()=>{if(terminal)forget(path);},[path,terminal]);
  async function leave(){if(busy)return;setBusy(true);try{await audience.delete(path,{headers:bearer(ticket.token)});forget(path);router.replace('/');}catch(reason){if([401,404,410].includes(statusOf(reason))){forget(path);router.replace('/');}else setError(problem(reason));}finally{setBusy(false);}}
  return <section className="entry-view"><p className="eyebrow rule-label">Unlisted · Watch only</p><h1 className="page-title">{feed.data?.roomName || 'Guest screening'}</h1>{feed.data ? <><p>Host controls playback · Room expires {localTime(feed.data.expiresAt)}</p>{feed.data.state.url ? <ViewerPlayer key={feed.data.state.url} state={feed.data.state} received={feed.received!}/> : <p>The host hasn’t chosen a video yet.</p>}</> : <p>{feed.error || 'Connecting to the room…'}</p>}
    {error&&<p role="alert">{error}</p>}{terminal?<button className="btn secondary" onClick={onExit}>Back to invitation</button>:<div className="actions">{feed.error && <button className="btn secondary" onClick={feed.refresh}>Retry connection</button>}<button className="btn secondary" disabled={busy} onClick={leave}>Leave guest viewing</button></div>}</section>;
}
