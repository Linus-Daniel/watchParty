'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { analyticsId, consent, localTime, Programme, Screening } from '@/lib/audience';
import { useFeed } from '@/lib/useFeed';

export function PrivacyChoice() {
  const [enabled,setEnabled] = useState(false); const [error,setError] = useState('');
  useEffect(() => setEnabled(Boolean(analyticsId())),[]);
  return <details className="room-settings"><summary>Audience measurement</summary><label><input type="checkbox" checked={enabled} onChange={event => {try {consent(event.target.checked);setEnabled(event.target.checked);setError('');} catch {setError('Browser storage is unavailable. You can still watch.');}}}/> Count my return to later screenings on this browser</label><p>Optional. A random browser ID is attached to future admissions only. Watching never requires it.</p>{error && <p>{error}</p>}</details>;
}
export function Billing({event}: {event:Screening}) {
  return <><p className="lede">{event.description}</p><p>{event.partner} · Hosted by {event.hostName}</p><p>{event.status === 'live' ? 'Started at' : event.status === 'ended' ? 'Screened on' : 'Starts'} <time dateTime={event.startsAt}>{localTime(event.startsAt)}</time></p><ol className="film-bill">{event.films.map((film,index) => <li key={index}><span>{String(index+1).padStart(2,'0')}</span> {film.title} — {film.credit}</li>)}</ol></>;
}
export function NextBilling({programme}: {programme:Programme}) {return <p className="next-billing">Up next: {programme.next ? <Link className="inline-link" href={`/screenings/${programme.next.slug}`}>{programme.next.title} · {localTime(programme.next.startsAt)}</Link> : 'No further screening announced.'}</p>;}
export default function ProgrammeBoard() {
  const feed = useFeed<Programme>('/screenings/programme',{interval:15000});
  const event = feed.data?.live ?? feed.data?.next;
  return <div className="hero-copy programme-copy"><p className="eyebrow rule-label">{feed.data?.series || 'The screening programme'}</p>
    <h1 id="hero-title" className="page-title">{event?.title || (feed.data ? 'Between screenings.' : 'The programme.')}</h1>
    {event ? <><p className="eyebrow">{event.status === 'live' ? 'Live screening' : 'Coming up'}</p><Billing event={event}/><Link className="btn primary" href={`/screenings/${event.slug}`}>{event.status === 'live' ? 'Watch now' : 'Screening details'}</Link></> : <p className="lede">{feed.error || (feed.data ? 'No partner screening is scheduled. Check back for the next programme.' : 'Checking the programme…')}</p>}
    {!event && (feed.error || feed.data) && <button className="text-link" onClick={feed.refresh}>Check again</button>}
    {feed.data?.live && <NextBilling programme={feed.data}/>}<PrivacyChoice/>
  </div>;
}
