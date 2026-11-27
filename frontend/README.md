# WatchParty frontend

Start the API using `../backend/README.md`. From this directory, run `npm ci` and `npm run dev`, then open `http://localhost:3000` for the screening club or `/room` for the lobby. Sign in and create a room, join by ID, or return to a recent room. Use **Copy invite link** in a screening to invite a friend; the invitation is retained through sign-in or signup. Private rooms still require their passcode. The host can choose a direct video URL or a supported embeddable video, and controls playback for everyone. Chat and watching do not require camera or microphone permission.

For a split deployment, set `NEXT_PUBLIC_BACKEND_ORIGIN` to the backend origin **before building**, without `/api`. Both HTTP and Socket.IO use this origin. For same-origin production deployments, leave it unset and route `/api/` and `/socket.io/` to the backend, including WebSocket upgrades. Development defaults to `http://localhost:5000`. Use `npm run build` and `npm start` for production.

**Public programme:** `/` and `/screenings/[slug]` show the operator's one series. No schedule means no screening. Public viewers and unlisted invite viewers use distinct per-tab HTTP credentials, never the member socket. Host moderation and aggregate metrics require the assigned account. Admissions are not starts: only visible playback activity contributes to watch time; cross-screening browser returns require opt-in before admission.

**Pilot setup:** Confirm the partner, named host account and permission for each film, including window, audience, territory and provider enforcement. Following `../backend/README.md:24`, configure `PILOT_SCHEDULE_FILE` outside public/source control with up to three non-overlapping, explicitly zoned occurrences, unique stable slugs, film credits, durations, cleared HTTPS URLs and private rights references. Leave time for moderated discussion, restart the API, keep the configuration through metrics review, and rehearse moderation, playback and sharing. No example event is booked or deployed by this frontend.

**Private calls:** Select **Join with mic only** or **Join with camera**, check the local preview and select **Enter call** to publish. Cancel, hang-up, leaving or losing the connection stops acquired tracks. Configure HTTPS and TURN as described in the backend README. Physical iOS Safari/Android Chrome autoplay, sound, fullscreen, permission recovery and multi-network relay require a real-device rehearsal.

**Verification:** Install dependencies in both sibling packages. For the browser suite, build with `NEXT_PUBLIC_BACKEND_ORIGIN` unset (same origin), then run `npm test` here. It starts isolated MongoDB, API, frontend, and proxy processes and exercises three Chrome sessions with synthetic cameras and microphones. It requires Chrome, `mongod`, and FFmpeg with WebM/VP8 support. Override `CHROME_BIN`, `MONGOD_BIN`, or `FFMPEG_BIN` for non-default paths. `npm run typecheck` checks TypeScript separately.

### Pilot implementation map

| Area | Frontend files |
| --- | --- |
| Public entry, navigation and styling | `src/app/page.tsx`, `src/app/screenings/[slug]/page.tsx`, `src/components/Header.tsx`, `src/components/Admission.tsx`, `src/app/globals.css` |
| Programme, screening, playback activity and host controls | `src/components/screening/Programme.tsx`, `src/components/screening/ScreeningPage.tsx`, `src/components/screening/ViewerPlayer.tsx`, `src/components/screening/HostDesk.tsx` |
| Scoped credentials, polling and provider boundary | `src/lib/audience.ts`, `src/lib/useFeed.ts`, `src/context/Providers.tsx` |
| Member lobby and unlisted invitations | `src/app/room/page.tsx`, `src/app/room/[id]/page.tsx`, `src/components/room/RoomForm.tsx`, `src/components/room/GuestInvite.tsx`, `src/components/room/MemberSettings.tsx` |
| Member playback and local call preview | `src/components/room/Videoplayer.tsx`, `src/components/room/VideoChatRoom.tsx`, `src/lib/roomCall.ts` |
| Browser coverage | `tests/browser-fixture.mjs`, `tests/screenings.test.mjs`, `tests/party.test.mjs` |

The measurement test seeds 599 seconds of prior watch time and one earlier consenting visit in the disposable database. It checks that a hidden tab earns nothing and that subsequent actual playback crosses the threshold; it is not a ten-minute real-device playback certification.
