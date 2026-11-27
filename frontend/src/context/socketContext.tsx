'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { backendOrigin } from '@/lib/api';

const Context = createContext<{ socket: Socket | null; isConnected: boolean; error: string }>({ socket: null, isConnected: false, error: '' });
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [connection, setConnection] = useState<{ token: string; socket: Socket; isConnected: boolean; error: string } | null>(null);
  useEffect(() => {
    if (!token) return;
    const client = io(backendOrigin || undefined, { auth: { token }, autoConnect: false });
    const publish = (error = '') => setConnection({ token, socket: client, isConnected: client.connected, error });
    client.on('session:expired', () => {
      if (localStorage.getItem('token') !== token) return;
      localStorage.removeItem('token'); localStorage.removeItem('user');
      window.dispatchEvent(new Event('session:expired'));
    });
    client.on('connect', () => publish()); client.on('disconnect', () => publish('Connection interrupted'));
    client.on('connect_error', error => publish(error.message)); publish(); client.connect();
    return () => { client.removeAllListeners(); client.disconnect(); };
  }, [token]);
  return <Context.Provider value={connection && connection.token === token ? connection : { socket: null, isConnected: false, error: '' }}>{children}</Context.Provider>;
}
export const useSocket = () => useContext(Context);
