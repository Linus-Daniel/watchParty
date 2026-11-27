'use client';
import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { RoomCall, Remote } from '@/lib/roomCall';
import { errorText } from '@/lib/api';
import Button from '../Buttton';

function Tile({ stream, label, local = false }: { stream: MediaStream; label: string; local?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!; video.srcObject = stream;
    return () => { video.srcObject = null; };
  }, [stream]);
  return <figure><video aria-label={label} className="aspect-video w-full rounded bg-black" ref={ref} autoPlay playsInline muted={local}/><figcaption>{label}</figcaption></figure>;
}

export default function VideoChatRoom({ roomId, socket }: { roomId: string; socket: Socket }) {
  const current = useRef<RoomCall | null>(null);
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'preview' | 'starting' | 'active'>('idle');
  const generation = useRef(0); const preview = useRef<MediaStream | null>(null);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remotes, setRemotes] = useState<Remote[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [error, setError] = useState('');
  function stop() {
    generation.current++;preview.current?.getTracks().forEach(track=>track.stop());preview.current=null;
    current.current?.stop(); current.current = null; setLocal(null); setRemotes([]);
    setPhase('idle'); setMuted(false); setCameraOff(false);
  }
  useEffect(() => {
    socket.on('disconnect', stop); window.addEventListener('pagehide', stop);
    return () => { socket.off('disconnect', stop); window.removeEventListener('pagehide', stop); stop(); };
  }, [socket, roomId]);
  async function prepare(camera:boolean) {
    const version=++generation.current;setPhase('requesting');setError('');
    try { if(!navigator.mediaDevices)throw new Error('Media access needs HTTPS or localhost.');const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:camera});if(version!==generation.current){stream.getTracks().forEach(track=>track.stop());return;}preview.current=stream;setLocal(stream);setCameraOff(!camera);setPhase('preview');}
    catch(reason){if(version===generation.current){stop();setError(`${errorText(reason)}. You can still watch, use chat, or try mic only.`);}}
  }
  async function start() {
    if (current.current || !preview.current) return;
    const stream=preview.current;preview.current=null;
    setError(''); setPhase('starting');
    try {
      const call = new RoomCall(socket, roomId, { local: setLocal, remote: value => setRemotes(list => [...list.filter(peer => peer.id !== value.id), value]), removed: id => setRemotes(list => list.filter(peer => peer.id !== id)), error: setError });
      current.current = call;
      try { await call.start(stream); } catch (error) { if (current.current === call) throw error; return; }
      if (current.current === call) setPhase('active');
    } catch (error) { stream.getTracks().forEach(track=>track.stop());stop(); setError(errorText(error)); }
  }
  return <section className="panel call-panel"><p className="eyebrow rule-label">Voice &amp; picture</p><h2>Room call</h2>
    {phase === 'idle' && <p className="muted">Join with your camera and microphone, or keep watching without them.</p>}
    <div className="call-actions">{phase === 'idle' ? <><Button variant="secondary" onClick={()=>prepare(false)}>Join with mic only</Button><Button variant="secondary" onClick={()=>prepare(true)}>Join with camera</Button></> : <>
      {phase==='preview' && <><p>Local preview only. Mic {muted?'off':'on'} · Camera {cameraOff?'off':'on'}</p><Button onClick={start}>Enter call</Button></>}
      <Button variant="danger" onClick={stop}>{phase === 'active' ? 'Hang up' : 'Cancel call'}</Button>
      {local && <><Button onClick={() => { local.getAudioTracks().forEach(track => { track.enabled = muted; }); setMuted(!muted); }}>{muted ? 'Unmute mic' : 'Mute mic'}</Button>
      {!!local.getVideoTracks().length && <Button onClick={() => { local.getVideoTracks().forEach(track => { track.enabled = cameraOff; }); setCameraOff(!cameraOff); }}>{cameraOff ? 'Enable camera' : 'Disable camera'}</Button>}</>}
    </>}</div>
    {phase === 'active' && !remotes.length && <p>Waiting for others to start their calls.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="call-tiles">{local && <Tile stream={local} label="You" local/>}{remotes.map(peer => <Tile key={peer.id} stream={peer.stream} label={peer.name}/>)}</div>
  </section>;
}
