'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import ReactPlayer from 'react-player';
import type { Playback } from '@/lib/roomSocket';
import { backendOrigin } from '@/lib/api';

type Activity = { path: string; token: string };
const writes = new Map<string,Promise<void>>();
function record(target: Activity, event: 'playing'|'stop', valid?: () => boolean) {
  const send = async () => {
    if (valid && !valid()) return;
    await fetch(`${backendOrigin}/api${target.path}/activity`, {method:'POST',credentials:'omit',keepalive:true,headers:{Authorization:`Bearer ${target.token}`,'Content-Type':'application/json'},body:JSON.stringify({event}),signal:AbortSignal.timeout(6000)}).catch(() => {});
  };
  const next = (writes.get(target.token) ?? Promise.resolve()).then(send).catch(() => {});
  writes.set(target.token,next); void next.then(() => { if (writes.get(target.token) === next) writes.delete(target.token); });
}

export default function ViewerPlayer({state,received,activity,sound}: {state:Playback;received:number;activity?:Activity;sound?:{muted:boolean;setMuted:(value:boolean)=>void}}) {
  const player = useRef<ReactPlayer>(null); const frame = useRef<HTMLDivElement>(null);
  const active = useRef(false); const buffering = useRef(true); const last = useRef<number | null>(null);
  const lastAdvance = useRef(0);
  const [localMuted,setLocalMuted] = useState(true); const [moving,setMoving] = useState(false);
  const {muted,setMuted} = sound ?? {muted:localMuted,setMuted:setLocalMuted};
  const [captions,setCaptions] = useState<TextTrack[]>([]); const [captionChoice,setCaptionChoice] = useState('');
  const [message,setMessage] = useState('');
  const path = activity?.path; const token = activity?.token;
  const stop = useCallback(() => {
    if (active.current && path && token) record({path,token},'stop');
    active.current = false; last.current = null;
  },[path,token]);
  const start = () => {
    if (!state.playing || buffering.current || document.hidden || active.current) return;
    active.current = true; setMoving(true); setMessage('');
    if (path && token) record({path,token},'playing');
  };
  const sync = useCallback(() => {
    if (!player.current?.getInternalPlayer()) return;
    const position = state.seconds + (state.playing ? Math.max(0,state.serverNow - state.updatedAt + performance.now() - received)/1000 : 0);
    if (Math.abs((player.current.getCurrentTime() || 0) - position) > (state.playing ? .8 : .15)) player.current.seekTo(position,'seconds');
  },[state,received]);
  useEffect(() => {sync(); if (!state.playing) {stop(); setMoving(false);} },[sync,state.playing,stop]);
  useEffect(() => {
    const hide = () => {if (document.hidden) stop();};
    const advancing = () => active.current && !document.hidden && performance.now()-lastAdvance.current < 3000;
    const tick = setInterval(() => {
      if (!advancing()) {stop();return;}
      if (path && token) record({path,token},'playing',advancing);
    },15000);
    document.addEventListener('visibilitychange',hide); window.addEventListener('pagehide',stop);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange',hide); window.removeEventListener('pagehide',stop); stop(); };
  },[path,token,stop]);
  function stalled() {buffering.current = true; setMoving(false); stop();}
  function ready() {
    sync(); const media = player.current?.getInternalPlayer();
    if (media instanceof HTMLMediaElement) setCaptions(Array.from(media.textTracks).filter(track => ['captions','subtitles'].includes(track.kind)));
  }
  async function activate() {
    const media = player.current?.getInternalPlayer();
    try { sync(); if (media?.play) await media.play(); else if (media?.playVideo) media.playVideo(); else setMessage('The player is still loading. Try again shortly.'); }
    catch { setMessage('Playback did not start. Tap to try again.'); }
  }
  return <div className="viewer-panel" ref={frame}><div className="screen-frame" inert><ReactPlayer ref={player} url={state.url} playing={state.playing} muted={muted} width="100%" height="100%" playsinline controls={false} onReady={ready} onPlay={() => {buffering.current = false;}} onBufferEnd={() => {buffering.current = false;}} onBuffer={stalled} onPause={stalled} onEnded={stalled} onError={() => {stalled();setMessage('Could not play this source. Check your connection and try again.');}} progressInterval={400} onProgress={({playedSeconds}) => {
    const media = player.current?.getInternalPlayer();
    if (media instanceof HTMLMediaElement && (media.paused || media.seeking || media.readyState < 3)) {stop();return;}
    const previous = last.current; last.current = playedSeconds;
    if (previous !== null && playedSeconds > previous && playedSeconds - previous < 2) { lastAdvance.current=performance.now(); start(); }
  }}/></div><div className="play-controls">
    {state.playing && !moving && <button className="btn primary" onClick={activate}>Tap to play</button>}
    {!state.playing && <span>Paused by host</span>}
    <button className="btn secondary" onClick={() => setMuted(!muted)}>{muted ? 'Turn sound on' : 'Mute movie sound'}</button>
    <button className="btn secondary" onClick={async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else if (frame.current?.requestFullscreen) await frame.current.requestFullscreen(); else player.current?.getInternalPlayer()?.webkitEnterFullscreen(); } catch {setMessage('Fullscreen is unavailable on this device.');} }}>Fullscreen</button>
    {!!captions.length && <label>Captions <select value={captionChoice} onChange={event => {setCaptionChoice(event.target.value);captions.forEach((track,index) => {track.mode = String(index) === event.target.value ? 'showing' : 'disabled';});}}><option value="">Off</option>{captions.map((track,index) => <option key={index} value={index}>{track.label || track.language || `Track ${index+1}`}</option>)}</select></label>}
  </div>{message && <p role="status">{message}</p>}</div>;
}
