import type { ReactNode } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

export default function RoomLayout({ children }: { children: ReactNode }) {
  return <><Header/><main className="wrap club-main" id="main-content">{children}</main><Footer/></>;
}
