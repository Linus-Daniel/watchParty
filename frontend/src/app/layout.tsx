import "./globals.css";

import { type Metadata } from "next";
import Providers from "@/context/Providers";

export const metadata: Metadata = {
  title: "WatchParty — The online screening club",
  description: "Watch together with synchronized video, chat, and optional group calls.",
  icons: [{ rel: "icon", url: "/club-mark.svg", type: "image/svg+xml" }],
};


export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
       <a href="#main-content" className="skip-link">Skip to content</a>
       <Providers>
        {children}
       </Providers>
      </body>
    </html>
  );
}
