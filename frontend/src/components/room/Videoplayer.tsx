'use client';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import ReactPlayer from 'react-player';
import type { Socket } from 'socket.io-client';
import { Playback, request } from '@/lib/roomSocket';
import { errorText } from '@/lib/api';
import Button from '../Buttton';
import { FiFilm } from 'react-icons/fi';

export type TimedPlayback = Playback & { receivedAt: number };
export default function VideoPlayer({ state, host, socket }: { state: TimedPlayback; host: boolean; socket: Socket }) {
  const player = useRef<ReactPlayer>(null);
  const [duration, setDuration] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const [url, setUrl] = useState('');
  const [muted, setMuted] = useState(true);
  const [error, setError] = useState('');
  const sync = useCallback(() => {
    if (!player.current?.getInternalPlayer()) return;
    const elapsed = state.playing ? Math.max(0, state.serverNow - state.updatedAt + performance.now() - state.receivedAt) / 1000 : 0;
    const target = Math.min(state.seconds + elapsed, player.current.getDuration() || Infinity);
    if (Math.abs((player.current.getCurrentTime() || 0) - target) > (state.playing ? 0.75 : 0.1)) player.current.seekTo(target, 'seconds');
  }, [state]);
  useEffect(() => { sync(); if (!state.playing) return; const timer = setInterval(sync, 3000); return () => clearInterval(timer); }, [sync, state.playing]);
  async function control(action: string, position = player.current?.getCurrentTime() || 0, source?: string) {
    setError('');
    try { await request(socket, 'playback:control', { roomId: state.roomId, action, seconds: position, url: source }); }
    catch (error) { setError(errorText(error)); }
  }
  function changeSource(event: FormEvent) {
    event.preventDefault();
    if (!ReactPlayer.canPlay(url.trim())) { setError('Use a supported video link or direct media URL'); return; }
    void control('source', 0, url.trim());
  }
  function commitSeek(value: number) {
    setScrub(null); setSeconds(value); void control('seek', value);
  }
  return <section className="panel"><div className="panel-head"><h2>Shared video</h2><span className="eyebrow">{host ? 'You control playback' : 'Host controls playback'}</span></div>
    {state.url ? <div className="screen-frame"><ReactPlayer ref={player} url={state.url} playing={state.playing} muted={muted} controls={false} width="100%" height="100%" playsinline
      onReady={sync} onDuration={setDuration} onProgress={progress => setSeconds(progress.playedSeconds)} progressInterval={500}
      onEnded={() => { if (host && state.playing) void control('pause', duration); }} onError={() => setError('The video could not be played. Check the URL and embedding permissions.')}/></div> : <div className="empty-frame"><FiFilm aria-hidden="true"/><strong>{host ? 'Ready when you are.' : 'You’re in the right room.'}</strong><p>{host ? 'Paste a video link below to put it on the screen.' : 'The host will choose a video. Say hello in the chat while you wait.'}</p></div>}
    {state.url && <div className="play-controls">
      {host && <><Button onClick={() => control(state.playing ? 'pause' : 'play', !state.playing && seconds >= duration && duration ? 0 : player.current?.getCurrentTime() || 0)}>{state.playing ? 'Pause video' : 'Play video'}</Button>
        <label>Seek <input aria-label="Seek" type="range" min={0} max={duration || 1} value={scrub ?? Math.min(seconds, duration || 1)} step="0.1" disabled={!Number.isFinite(duration) || !duration} onChange={event => setScrub(Number(event.target.value))} onPointerUp={event => commitSeek(Number(event.currentTarget.value))} onKeyUp={event => { if (scrub !== null) commitSeek(Number(event.currentTarget.value)); }} onPointerCancel={() => setScrub(null)}/></label></>}
      <Button variant="secondary" onClick={() => setMuted(!muted)}>{muted ? 'Unmute video' : 'Mute video'}</Button>
    </div>}
    {host && <form onSubmit={changeSource} className="source-form"><label>Video URL<input type="url" placeholder="Paste a video link" required className="room-input" value={url} onChange={event => setUrl(event.target.value)}/></label><Button>Set video</Button></form>}
    {host && <small>Use a direct MP4/WebM link or an embeddable video you have permission to share. Subscription-service links may not play.</small>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
