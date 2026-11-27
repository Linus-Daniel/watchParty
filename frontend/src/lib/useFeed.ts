'use client';
import { useCallback, useEffect, useState } from 'react';
import api from './api';
import { audience, bearer, problem, statusOf } from './audience';

type Result<T> = { key: string; data?: T; received: number; error?: string; status?: number };
export function useFeed<T>(path: string | null, options: {token?: string; member?: boolean; interval?: number; retainOnDisconnect?: boolean} = {}) {
  const {token, member = false, interval = 4000, retainOnDisconnect = false} = options;
  const key = JSON.stringify([path,token,member]);
  const [result,setResult] = useState<Result<T>>();
  const [attempt,setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt(value => value + 1),[]);
  useEffect(() => {
    if (!path) return;
    let active = true; let stopped = false; let timer: ReturnType<typeof setTimeout>; let controller: AbortController;
    async function poll() {
      if (!active || stopped) return;
      clearTimeout(timer); controller?.abort(); const current = new AbortController(); controller = current;
      let delay = interval;
      try {
        const {data} = await (member ? api : audience).get<T>(path!,{signal:current.signal,headers:bearer(token)});
        if (!current.signal.aborted) setResult({key,data,received:performance.now()});
      } catch (error) {
        if (current.signal.aborted) return;
        const status = statusOf(error); stopped = [401,403,404,410].includes(status);
        if (status === 429) delay = Math.max(15000,delay);
        setResult(previous => ({...(retainOnDisconnect && !stopped && previous?.key===key ? previous : {}),key,error:problem(error),status,received:performance.now()}));
      }
      if (active && !stopped && interval && !current.signal.aborted) timer = setTimeout(poll,delay);
    }
    const visible = () => { if (!document.hidden) void poll(); };
    void poll(); window.addEventListener('online',visible); document.addEventListener('visibilitychange',visible);
    return () => { active = false; controller?.abort(); clearTimeout(timer); window.removeEventListener('online',visible); document.removeEventListener('visibilitychange',visible); };
  }, [path,key,token,member,interval,attempt,retainOnDisconnect]);
  return {...(result?.key === key ? result : undefined), refresh};
}
