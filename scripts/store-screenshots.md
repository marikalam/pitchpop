# App Store screenshots

1. Build PitchPop signed in as a test family, with every tool open (a
   temporary edit, not committed): in `src/App.jsx` set `PAID_VIEWS` to
   `[]`, start `cloudUser` as `{ id: 'test', email: 't@example.com',
   user_metadata: {} }`, keep the saved players instead of the guest
   player (don't switch back to guests when there's no real sign-in, and
   start `profiles` from `loadCachedAccountProfiles()`). Then `npx vite build --base /apps/pitchpop/ --outDir <dir>/apps/pitchpop`,
   undo the edit, and serve `<dir>` (e.g. `python3 -m http.server 4196`).
2. Capture: `node scripts/store-captures.cjs http://localhost:4196/apps/pitchpop/ <caps>/phone 440 956`
   and `... <caps>/ipad 1032 1376`.
3. Frame: `node scripts/store-frames.cjs <caps>/phone appstore/screenshots/6.9-inch 1320 2868`,
   the same for `6.5-inch` (1284 2778), and
   `node scripts/store-frames.cjs <caps>/ipad appstore/screenshots/13-inch-ipad 2064 2752 ipad`.
4. Send them with the App Store workflow (screenshots: yes).

5. The App Preview video (`appstore/previews/iphone.mp4`, 886x1920, under 30
   seconds) is uploaded with the screenshots. It's made from the phone
   captures: each framed with a caption, a slow zoom, fades between them,
   and music from PitchPop's own chords.
