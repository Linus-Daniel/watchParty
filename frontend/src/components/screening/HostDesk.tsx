'use client';
import { useState } from 'react';
import api from '@/lib/api';
import { problem, Question, Screening, ScreeningState } from '@/lib/audience';
import { useFeed } from '@/lib/useFeed';
import { useAuth } from '@/context/AuthContext';

type DeskProps = {event: Screening; snapshot?: ScreeningState; received?: number; refresh: () => void};
type Metrics = Record<'admissions'|'starts'|'tenMinuteSessions'|'shares'|'referredStarts'|'consentingStartedBrowsers'|'returningBrowsers',number>;

function Report({report}: {report: Metrics}) {
  const rows = {
    'Admissions': report.admissions,
    'Actual starts / admissions': `${report.starts} / ${report.admissions}`,
    'Ten-minute sessions / starts': `${report.tenMinuteSessions} / ${report.starts}`,
    'Sessions that shared / admissions': `${report.shares} / ${report.admissions}`,
    'Referred starts / starts': `${report.referredStarts} / ${report.starts}`,
    'Returning / consenting started browsers': `${report.returningBrowsers} / ${report.consentingStartedBrowsers}`,
  };
  return <><p>{report.admissions ? 'Viewing sessions, not unique people.' : 'No admissions recorded.'}</p>
    <dl className="metric-list">{Object.entries(rows).map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>;
}

function Desk({path,event,snapshot,received,refresh}: DeskProps & {path:string}) {
  const pending = useFeed<{questions:Question[]}>(snapshot ? `${path}/questions` : null,{member:true});
  const metrics = useFeed<Metrics>(`${path}/metrics`,{member:true,interval:15000});
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function run(action:()=>Promise<unknown>) {
    if (busy) return;
    setBusy(true); setError('');
    try { await action(); refresh(); pending.refresh(); metrics.refresh(); }
    catch(reason) { setError(problem(reason)); } finally { setBusy(false); }
  }
  const total = event.films.reduce((sum,film) => sum+film.durationSeconds,0);
  const playback = (playing:boolean,programmeSeconds:number) => run(() => api.post(`${path}/playback`,{playing,programmeSeconds}));
  const moderate = (id:string,status:'approved'|'rejected',answer?:string) => run(() => api.patch(`${path}/questions/${encodeURIComponent(id)}`,{status,answer}));
  function togglePlayback() {
    if (!snapshot) return;
    const elapsed = snapshot.state.playing && received !== undefined ? Math.max(0,performance.now()-received)/1000 : 0;
    void playback(!snapshot.state.playing,Math.min(total,snapshot.programmeSeconds+elapsed));
  }
  return <div className="desk-content">
    {error && <p role="alert">{error}</p>}
    {snapshot && <fieldset disabled={busy}><legend>Programme playback</legend>
      <div className="play-controls">
        <button className="btn secondary" onClick={togglePlayback}>{snapshot.state.playing ? 'Pause programme' : 'Resume programme'}</button>
        {event.films.map((film,index) => <button key={index} className="btn secondary" onClick={() => playback(true,event.films.slice(0,index).reduce((sum,entry) => sum+entry.durationSeconds,0))}>Start {film.title}</button>)}
        <button className="btn secondary" onClick={() => playback(false,total)}>Start discussion</button>
      </div>
      <form className="source-form" onSubmit={event => {event.preventDefault();void playback(snapshot.state.playing,Number(new FormData(event.currentTarget).get('position')));}}>
        <label>Programme position (seconds)<input className="room-input" type="number" name="position" required min="0" max={total}/></label><button className="btn secondary">Seek programme</button>
      </form></fieldset>}
    {snapshot && <section><h3>Review questions</h3>
      {pending.error && <p role="alert">{pending.error}</p>}{pending.data && !pending.data.questions.length && <p>No pending questions.</p>}
      {pending.data?.questions.map(question => <form className="form-stack" key={question.id} onSubmit={event => {
        event.preventDefault();void moderate(question.id,'approved',String(new FormData(event.currentTarget).get('answer') || '').trim() || undefined);
      }}><p>{question.text}</p><label>Optional answer<textarea className="room-input" name="answer" maxLength={600}/></label>
        <div className="play-controls"><button className="btn primary" disabled={busy}>Approve</button><button type="button" className="btn secondary" disabled={busy} onClick={() => moderate(question.id,'rejected')}>Reject</button></div>
      </form>)}
      {snapshot.questions.map(question => <p key={question.id}>{question.text} <button className="inline-link" disabled={busy} onClick={() => moderate(question.id,'rejected')}>Remove approved question</button></p>)}
    </section>}
    <section><h3>Pilot report</h3>{metrics.error ? <p role="alert">{metrics.error}</p> : metrics.data ? <Report report={metrics.data}/> : <p>Loading report…</p>}</section>
  </div>;
}

export default function HostDesk(props: DeskProps) {
  const {token} = useAuth();
  const path = `/screenings/${encodeURIComponent(props.event.slug)}/host`;
  const permission = useFeed<{canModerate:boolean}>(token ? path : null,{member:true,token:token || undefined,interval:0});
  const [open,setOpen] = useState(false);
  if (!permission.data?.canModerate) return token && permission.error && ![401,403].includes(permission.status!) ? <button className="text-link" onClick={permission.refresh}>Retry host access check</button> : null;
  return <section className="panel"><button aria-expanded={open} className="btn secondary" onClick={() => setOpen(!open)}>Host desk</button>{open && <Desk path={path} {...props}/>}</section>;
}
