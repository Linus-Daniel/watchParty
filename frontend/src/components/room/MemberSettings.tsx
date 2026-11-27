'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import api,{errorText} from '@/lib/api';
import { localTime } from '@/lib/audience';
import Button from '../Buttton';

export type Roster = {hostId:string;expiresAt:string;allowGuestViewers:boolean;members:{id:string;name:string;online:boolean}[]};
export default function MemberSettings({roomId,host,roster,refresh}: {roomId:string;host:boolean;roster:Roster;refresh:()=>void}) {
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);const router=useRouter();
  async function action(work:()=>Promise<unknown>,exit=false) {if(busy)return;setBusy(true);setError('');try{await work(); if(exit){window.dispatchEvent(new Event('rooms:changed'));router.replace('/room');}else refresh();}catch(reason){setError(errorText(reason));}finally{setBusy(false);}}
  const base=`/rooms/${encodeURIComponent(roomId)}`;
  return <section className="panel member-info"><p className="eyebrow rule-label">Room members</p><h2>In this room</h2><p>Hosted by {roster.members.find(member=>member.id===roster.hostId)?.name || 'a member'} · Expires {localTime(roster.expiresAt)}</p><ul>{roster.members.map(member=><li key={member.id}>{member.name}{member.id===roster.hostId?' · host':''} — {member.online?'online':'offline'}</li>)}</ul><small>Member accounts only. Watch-only guests are not listed.</small>
    {host ? <details className="room-settings"><summary>Host settings</summary><div className="form-stack"><label><input type="checkbox" checked={roster.allowGuestViewers} disabled={busy} onChange={e=>{const enabled=e.target.checked;void action(()=>api.patch(`${base}/guest-access`,{enabled}));}}/> Allow guests to watch with the link</label><p>Turning this off revokes guest seats. The room stays unlisted and its passcode does not change.</p><form className="form-stack" onSubmit={e=>{e.preventDefault();const userId=new FormData(e.currentTarget).get('userId');void action(()=>api.post(`${base}/transfer-host`,{userId}));}}><label>New host<select className="room-input" name="userId" required defaultValue=""><option value="" disabled>Select a member</option>{roster.members.filter(member=>member.id!==roster.hostId).map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</select></label><Button variant="secondary" disabled={busy || roster.members.length<2}>Transfer hosting</Button></form><p>To leave membership, transfer hosting first. Deleting closes the room for everyone.</p><Button variant="danger" disabled={busy} onClick={()=>{if(confirm('Permanently delete this room and its chat for everyone?'))void action(()=>api.delete(base),true);}}>Delete for everyone</Button></div></details> : <Button variant="secondary" disabled={busy} onClick={()=>{if(confirm('Leave this room membership? Other members can keep watching.'))void action(()=>api.post(`${base}/leave`,{}),true);}}>Leave room</Button>}{error&&<p role="alert">{error}</p>}</section>;
}
