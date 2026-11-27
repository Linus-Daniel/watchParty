import type { Socket } from 'socket.io-client';
import { request } from './roomSocket';

type Peer = { id: string; session: string; name: string };
type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type Envelope = { roomId: string; session: string; from: Peer; signal: Signal };
type Link = { peer: Peer; pc: RTCPeerConnection; candidates: RTCIceCandidateInit[]; tail: Promise<void> };
export type Remote = { id: string; name: string; stream: MediaStream };
type Events = { local: (stream: MediaStream) => void; remote: (value: Remote) => void; removed: (id: string) => void; error: (message: string) => void };

export class RoomCall {
  private session = crypto.randomUUID();
  private stream?: MediaStream;
  private links = new Map<string, Link>();
  private pending: Envelope[] = [];
  private departed = new Set<string>();
  private config?: RTCConfiguration;
  private stopped = false;
  private joining = false;

  constructor(private socket: Socket, private roomId: string, private events: Events) {}

  async start(stream: MediaStream) {
    if (this.stopped) { stream.getTracks().forEach(track => track.stop()); return; }
    this.stream = stream; this.events.local(stream);
    this.socket.on('call:signal', this.receive); this.socket.on('call:left', this.left);
    this.joining = true;
    const { peers, iceServers } = await request<{ peers: Peer[]; iceServers: RTCIceServer[] }>(this.socket, 'call:join', { roomId: this.roomId, session: this.session });
    if (this.stopped) return;
    this.config = { iceServers };
    for (const peer of peers) {
      if (this.departed.has(peer.session)) continue;
      const link = this.link(peer);
      this.queue(link, async () => {
        if (!stream.getVideoTracks().length) link.pc.addTransceiver('video', {direction:'recvonly'});
        await link.pc.setLocalDescription(await link.pc.createOffer());
        await this.send(peer, { description: link.pc.localDescription!.toJSON() });
      });
    }
    for (const message of this.pending.splice(0)) this.receive(message);
  }

  private send(peer: Peer, signal: Signal) {
    if (this.stopped || this.links.get(peer.id)?.peer.session !== peer.session) return Promise.resolve();
    return request(this.socket, 'call:signal', { roomId: this.roomId, session: this.session, target: { id: peer.id, session: peer.session }, signal });
  }
  private link(peer: Peer): Link {
    const existing = this.links.get(peer.id);
    if (existing?.peer.session === peer.session) return existing;
    if (existing) this.drop(existing);
    const pc = new RTCPeerConnection(this.config);
    const link: Link = { peer, pc, candidates: [], tail: Promise.resolve() };
    this.links.set(peer.id, link);
    for (const track of this.stream!.getTracks()) pc.addTrack(track, this.stream!);
    pc.ontrack = event => { if (event.streams[0]) this.events.remote({ id: peer.id, name: peer.name, stream: event.streams[0] }); };
    pc.onicecandidate = event => { if (event.candidate) this.send(peer, { candidate: event.candidate.toJSON() }).catch(() => {}); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { this.drop(link); this.events.error(`Connection to ${peer.name} failed. Rejoin the call to retry.`); } };
    return link;
  }
  private queue(link: Link, action: () => Promise<void>) {
    link.tail = link.tail.then(async () => { if (this.links.get(link.peer.id) === link) await action(); }).catch(() => {
      if (this.links.get(link.peer.id) === link) { this.drop(link); this.events.error(`Could not connect to ${link.peer.name}`); }
    });
  }
  private receive = (message: Envelope) => {
    if (this.stopped || message.roomId !== this.roomId || message.session !== this.session || this.departed.has(message.from.session)) return;
    if (!this.config) { this.pending.push(message); return; }
    const { from, signal } = message;
    const link = this.link(from);
    this.queue(link, async () => {
      if (signal.description) {
        await link.pc.setRemoteDescription(signal.description);
        for (const candidate of link.candidates.splice(0)) await link.pc.addIceCandidate(candidate);
        if (signal.description.type === 'offer') {
          await link.pc.setLocalDescription(await link.pc.createAnswer());
          await this.send(from, { description: link.pc.localDescription!.toJSON() });
        }
      } else if (signal.candidate) {
        if (link.pc.remoteDescription) await link.pc.addIceCandidate(signal.candidate);
        else link.candidates.push(signal.candidate);
      }
    });
  };
  private left = ({ roomId, peer }: { roomId: string; peer: Peer }) => {
    if (roomId !== this.roomId) return;
    this.departed.add(peer.session);
    const link = this.links.get(peer.id);
    if (link?.peer.session === peer.session) this.drop(link);
  };
  private drop(link: Link) {
    this.links.delete(link.peer.id);
    link.pc.ontrack = null; link.pc.onicecandidate = null; link.pc.onconnectionstatechange = null;
    link.pc.close(); this.events.removed(link.peer.id);
  }
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.socket.off('call:signal', this.receive); this.socket.off('call:left', this.left);
    if (this.joining && this.socket.connected) this.socket.emit('call:leave', { roomId: this.roomId, session: this.session });
    for (const link of this.links.values()) this.drop(link);
    this.stream?.getTracks().forEach(track => track.stop()); this.pending.length = 0;
  }
}
