import type { Socket } from 'socket.io-client';

export type Playback = { roomId: string; url: string; playing: boolean; seconds: number; updatedAt: number; serverNow: number; revision: number };
export type Snapshot = { roomName: string; hostId: string; state: Playback };
export type ChatMessage = { _id: string; roomId: string; sender: { _id: string; name: string } | null; content: string; timestamp: string };
export async function request<Result = void>(socket: Socket, event: string, body: object): Promise<Result> {
  if (!socket.connected) throw new Error('Not connected');
  const reply = await socket.timeout(10000).emitWithAck(event, body);
  if (!reply?.ok) throw new Error(reply?.message || 'Request failed');
  return reply.data;
}
