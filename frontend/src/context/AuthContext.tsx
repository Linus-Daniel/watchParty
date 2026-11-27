'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User } from '@/types';
import api, { errorText } from '@/lib/api';

type Credentials = { email: string; password: string };
type Session = { token: string; user: User };
const Context = createContext<{
  user: User | null; token: string | null; loading: boolean;
  login: (values: Credentials) => Promise<void>;
  register: (values: Credentials & { name: string }) => Promise<void>;
  logout: () => void;
} | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const version = useRef(0);
  const router = useRouter();
  useEffect(() => {
    const restore = async () => {
      const current = ++version.current;
      const token = localStorage.getItem('token');
      setSession(null);
      try {
        if (token) {
          const { data } = await api.get('/auth/me', { headers: { Authorization: `Bearer ${token}` } });
          if (current === version.current) setSession({ token, user: data.user });
        }
      } catch {} finally { if (current === version.current) setLoading(false); }
    };
    const expired = () => { ++version.current; setSession(null); setLoading(false); };
    const storage = (event: StorageEvent) => { if (!event.key || event.key === 'token') void restore(); };
    void restore();
    window.addEventListener('storage', storage); window.addEventListener('session:expired', expired);
    return () => { ++version.current; window.removeEventListener('storage', storage); window.removeEventListener('session:expired', expired); };
  }, []);
  async function authenticate(path: string, values: Credentials) {
    const current = ++version.current;
    try {
      const { data } = await api.post<Session>(path, values);
      if (current !== version.current) return;
      localStorage.setItem('token', data.token); localStorage.removeItem('user'); setSession(data);
    } catch (error) { throw new Error(errorText(error)); }
    finally { if (current === version.current) setLoading(false); }
  }
  function logout() {
    ++version.current;
    localStorage.removeItem('token'); localStorage.removeItem('user');
    setSession(null); router.replace('/auth/login');
  }
  return <Context.Provider value={{ user: session?.user ?? null, token: session?.token ?? null, loading, login: values => authenticate('/auth/login', values), register: values => authenticate('/auth/register', values), logout }}>{children}</Context.Provider>;
}
export function useAuth() {
  const context = useContext(Context);
  if (!context) throw new Error('AuthProvider missing');
  return context;
}
