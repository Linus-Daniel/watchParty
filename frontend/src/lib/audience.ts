import axios from 'axios';
import { backendOrigin } from './api';
import type { Playback } from './roomSocket';

export type Film = { title: string; credit: string; durationSeconds: number };
export type Screening = { slug: string; title: string; description: string; partner: string; hostName: string; startsAt: string; endsAt: string; status: 'live' | 'upcoming' | 'ended'; films: Film[] };
export type Programme = { series: string | null; live: Screening | null; next: Screening | null; serverNow: number };
export type Question = { id: string; text: string; answer: string | null };
export type ScreeningState = { phase: 'film' | 'discussion'; filmIndex: number | null; programmeSeconds: number; state: Playback; reactions: Record<'clap'|'heart'|'laugh', number>; questions: Question[] };
export type Ticket = { token: string; expiresAt: string };
export const audience = axios.create({baseURL: `${backendOrigin}/api`, timeout: 10000});
export const bearer = (token?: string) => token ? {Authorization: `Bearer ${token}`} : undefined;
export const statusOf = (error: unknown) => axios.isAxiosError(error) ? error.response?.status ?? 0 : 0;
export function problem(error: unknown) {
  return (axios.isAxiosError(error) && typeof error.response?.data?.message === 'string' && error.response.data.message) || ({401:'Viewing session expired.',403:'Access was not approved.',404:'Not available.',409:'Admission is not available right now.',410:'Viewing has ended or access was withdrawn.',429:'Too many requests. Please wait before trying again.'} as Record<number,string>)[statusOf(error)] || 'Could not reach the club. Check your connection and retry.';
}
const pending = new Map<string,Promise<Ticket>>();
const memory = new Map<string,Ticket>();
const slot = (path: string) => `wp:audience:${path}`;
export function forget(path: string) { memory.delete(path); try { sessionStorage.removeItem(slot(path)); } catch {} }
export function cached(path: string): Ticket | undefined {
  let ticket = memory.get(path);
  try { ticket ??= JSON.parse(sessionStorage.getItem(slot(path)) || 'null'); } catch {}
  if (ticket?.token && Date.parse(ticket.expiresAt) > Date.now()) return ticket;
  forget(path);
}
export function admit(path: string, body: object): Promise<Ticket> {
  const previous = cached(path);
  if (previous) return Promise.resolve(previous);
  const active = pending.get(path);
  if (active) return active;
  const result = audience.post<Ticket>(path,body).then(({data}) => {
    memory.set(path,data); try { sessionStorage.setItem(slot(path),JSON.stringify(data)); } catch {} return data;
  }).finally(() => pending.delete(path));
  pending.set(path,result); return result;
}
export function analyticsId() { try { return localStorage.getItem('wp:consented-browser') || undefined; } catch { return undefined; } }
export function consent(enabled: boolean) {
  if (enabled) localStorage.setItem('wp:consented-browser',analyticsId() ?? crypto.randomUUID());
  else localStorage.removeItem('wp:consented-browser');
}
export const localTime = (iso: string) => new Intl.DateTimeFormat(undefined, {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(iso));
