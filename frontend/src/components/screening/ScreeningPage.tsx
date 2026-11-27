'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { admit, analyticsId, audience, bearer, forget, problem, Programme, Screening, ScreeningState, statusOf, Ticket } from '@/lib/audience';
import { useFeed } from '@/lib/useFeed';
import { Billing, NextBilling, PrivacyChoice } from './Programme';
import HostDesk from './HostDesk';
import ViewerPlayer from './ViewerPlayer';

function useCooldown() {
  const [until,setUntil] = useState(0);
  useEffect(()=>{if (!until) return; const timer=setTimeout(()=>setUntil(0),Math.max(0,until-Date.now()));return ()=>clearTimeout(timer);},[until]);
  return {waiting:!!until,wait:(seconds:number)=>setUntil(Date.now()+seconds*1000)};
}
function Share({slug,token}: {slug:string;token?:string}) {
  const [message,setMessage] = useState('');
  async function share() {
    const url = new URL(`/screenings/${encodeURIComponent(slug)}?via=share`,window.location.origin).href;
    try { if (navigator.share) await navigator.share({url}); else await navigator.clipboard.writeText(url); setMessage('Screening link shared.');
      if (token) void audience.post(`/screenings/${encodeURIComponent(slug)}/activity`,{event:'share'},{headers:bearer(token)}).catch(()=>{});
    } catch(error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage(`Copy this link manually: ${url}`); }
  }
  return <div><button className="btn secondary" onClick={share}>Share screening</button><p role="status" className="share-result">{message}</p></div>;
}

function Live({event,onEnd}: {event:Screening;onEnd:()=>void}) {
  const path = `/screenings/${encodeURIComponent(event.slug)}`; const admission = `${path}/sessions`;
  const [ticket,setTicket] = useState<Ticket>(); const [error,setError] = useState(''); const [attempt,setAttempt] = useState(0);
  const [text,setText] = useState(''); const [notice,setNotice] = useState('');
  const reactions = useCooldown(); const questions = useCooldown(); const admissionLimit = useCooldown();
  const [posting,setPosting] = useState('');
  const [muted,setMuted]=useState(true);
  const feed = useFeed<ScreeningState>(ticket ? `${path}/state` : null,{token:ticket?.token});
  useEffect(()=>{
    let active = true; setError('');
    const via = new URLSearchParams(location.search).get('via') === 'share' ? 'share' : undefined;
    admit(admission,{via,analyticsId:analyticsId()}).then(value=>{if(active)setTicket(value);}).catch(reason=>{if(!active)return; if(statusOf(reason)===410) onEnd();if(statusOf(reason)===429) admissionLimit.wait(15);setError(problem(reason));});
    return ()=>{active=false;};
  },[admission,attempt,onEnd]);
  const fail = (code:number,message:string) => {
    if ([401,403,404,410].includes(code)) {forget(admission);setTicket(undefined);setError(message);if(code===410)onEnd();}
  };
  useEffect(()=>{if(feed.error) fail(feed.status!,feed.error);},[feed.error,feed.status]);
  const data = feed.data;
  async function post(kind:'questions'|'reactions',body:object) {
    if(!ticket || posting) return;setPosting(kind);setNotice(''); const cooldown=kind==='questions'?questions:reactions;
    try { await audience.post(`${path}/${kind}`,body,{headers:bearer(ticket.token)}); if(kind==='questions'){setText('');setNotice('Submitted for host review');} cooldown.wait(kind==='questions'?30:3);feed.refresh(); }
    catch(reason){const code=statusOf(reason);if(code===429)cooldown.wait(kind==='questions'?30:3);setNotice(problem(reason));fail(code,problem(reason));} finally{setPosting('');}
  }
  return <><div className="screening-grid"><section className="panel"><p className="eyebrow rule-label">Live screening · Host controls playback</p>
    {!data && <p>{error || feed.error || 'Connecting to the screening…'}</p>}{error && <button className="btn secondary" disabled={admissionLimit.waiting} onClick={()=>setAttempt(value=>value+1)}>Retry admission</button>}{feed.error && ticket && <button className="btn secondary" onClick={feed.refresh}>Reconnect</button>}
    {data && <><h2>{data.phase==='discussion' ? 'Moderated discussion' : event.films[data.filmIndex!]?.title}</h2>{data.phase === 'film' && ticket && <ViewerPlayer key={`${data.filmIndex}:${data.state.url}`} state={data.state} received={feed.received!} activity={{path,token:ticket.token}} sound={{muted,setMuted}}/>}</>}
    <Share slug={event.slug} token={ticket?.token}/>
    </section>{data && <section className="panel form-stack"><h2>Audience Q&A</h2><div className="play-controls">{(['clap','heart','laugh'] as const).map(kind=><button key={kind} className="btn secondary" disabled={reactions.waiting || !!posting} onClick={()=>post('reactions',{kind})}>{kind} · {data.reactions[kind]}</button>)}</div>
    <form className="form-stack" onSubmit={e=>{e.preventDefault();void post('questions',{text:text.trim()});}}><label>Ask the host<textarea className="room-input" maxLength={300} required value={text} onChange={e=>setText(e.target.value)}/></label><button className="btn primary" disabled={!text.trim() || questions.waiting || !!posting}>Submit question</button></form><p role="status">{notice}</p>
    <h3>Approved questions</h3>{data.questions.length ? data.questions.map(question=><article key={question.id}><strong>{question.text}</strong>{question.answer && <p>Host: {question.answer}</p>}</article>) : <p>No approved questions yet.</p>}</section>}</div>
    <HostDesk event={event} snapshot={data} received={feed.received} refresh={feed.refresh}/></>;
}

export default function ScreeningPage({slug}: {slug:string}) {
  const path = `/screenings/${encodeURIComponent(slug)}`;
  const [ended,setEnded] = useState(false);
  const detail = useFeed<{event:Screening;serverNow:number}>(path,{interval:ended?0:15000});
  const programme = useFeed<Programme>('/screenings/programme',{interval:ended?0:30000});
  const finish = useCallback(()=>{forget(`${path}/sessions`);setEnded(true);},[path]);
  const event = detail.data?.event;
  useEffect(()=>{if(ended || !event || !detail.data) return; if(event.status==='ended'){finish();return;} const live=event.status==='live';const deadline=Date.parse(live?event.endsAt:event.startsAt)-detail.data.serverNow;
    const timer=setTimeout(live?finish:detail.refresh,Math.max(0,Math.min(deadline,2147483647)));return ()=>clearTimeout(timer);
  },[ended,event,detail.data,detail.refresh,finish]);
  return <main className="wrap club-main screening-page" id="main-content"><Link className="back-link" href="/">← The programme</Link>
    {event ? <><header className="lobby-heading"><p className="eyebrow rule-label">{ended ? 'Screening ended' : event.status}</p><h1 className="page-title">{event.title}</h1><Billing event={event}/></header>
      {event.status==='live' && !ended ? <Live event={event} onEnd={finish}/> : <><p>{ended || event.status==='ended' ? 'This screening has ended. No replay is available.' : 'Come back at the start time. No account is needed.'}</p><Share slug={slug}/><HostDesk event={event} refresh={detail.refresh}/></>}
    </> : <section className="notice"><h1 className="page-title">{detail.error ? 'Screening unavailable.' : 'Opening the programme.'}</h1><p>{detail.error || 'Checking the schedule…'}</p>{detail.error && <button className="btn secondary" onClick={detail.refresh}>Retry</button>}</section>}
    {programme.data && <NextBilling programme={programme.data}/>}<PrivacyChoice/>
  </main>;
}
