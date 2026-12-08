# FREE WAY — roadmap

Rewritten after the review: the shell that exists is a working base, not the product.
The product is the integrated engine plus its own visual identity.

## Phase 0 — done (base)

- React + TypeScript + Vite app, offline-first storage, Arabic RTL and English.
- Screens: Today, Tasks, Boards, Notes, Calendar, Habits, Focus, Analytics, Goals,
  Settings, Account, Themes, Notifications.
- Auth: sign-up/sign-in with @gmail.com validation, profile step, change password,
  forgot-password flow (email delivery pending a sender account).
- Signed Android APK (com.minamonir.freeway) with native reminder alarms.

## Phase 1 — evaluation and licensing (this week)

- [x] Repository comparison: Super Productivity, dayGLANCE, AFFiNE, AppFlowy, Vikunja.
- [x] Licence compatibility report.
- [ ] Code-level read of the Super Productivity task/time engine and planner.
- [ ] Code-level read of dayGLANCE day composition and habit streak logic.
- [ ] Per-package licence read of AFFiNE.

## Phase 2 — real integration

- [ ] Task model and time tracking ported from Super Productivity (MIT), with file-level
      attribution.
- [ ] Day planner algorithm ported; Today view built on it.
- [ ] dayGLANCE day composition and habit streaks ported into Today.
- [ ] Tiptap replaces the hand-written block editor in Notes.
- [ ] dnd-kit replaces the hand-written board drag.
- [ ] Integration record in `docs/INTEGRATION.md`: upstream path, commit, changes made.

## Phase 3 — own identity

- [ ] Layout system: own grid, own navigation language, own card anatomy.
- [ ] Own type scale and spacing scale, documented in `docs/DESIGN.md`.
- [ ] No shared shell with any other app: different structure, not a recoloured template.

## Phase 4 — accounts and entitlement (blocked on backend)

- [ ] Supabase project: auth, sync, server-side free-year counter for the first 10 users.
- [ ] Resend sender so the new password lands in the account's Gmail.
- [ ] Invite code, invite link, share sheet, WhatsApp fallback for the 11th person onward.
- [ ] Admin view of the ten claimed spots.

## Phase 5 — delivery

- [ ] APK rebuild with the integrated engine.
- [ ] Live web URL.
- [ ] Repo published with clean commit history.


## Next up (queued 2026-12-08)

1. Launch offer + claim animation. There is no offer screen yet, so the
   animation lands with it. Shape:
   - `src/entitlement.ts`: 10 spots, invite code check, claim record in Dexie,
     `ENTITLEMENT_ENDPOINT` hook for the server call (empty means local fallback,
     and the UI must say the spot is provisional until the server confirms).
   - Offer screen: spots left, invite code field, one long rounded claim button.
   - On claim: full-screen success state, SVG check drawn with stroke-dashoffset,
     the spot number counting up, the card settling into "أنت المشترك رقم X",
     `navigator.vibrate(12)` plus the native bridge vibrate on Android.
   - 11th person: the same screen turns into a WhatsApp button to +201282848 with
     the message «مساء الخير كنت حابب اشترك ف الابليكيشن..».
2. Voice capture: «بكرة ٣ العصر اجتماع» to a task. Arabic (Egypt) recognition via
   the Web Speech API inside the Android WebView, parsed by the short-syntax
   parser ported from Super Productivity.
3. Focus timer in the background with a live notification (Android foreground
   service in `~/freeway-android`).
4. Home-screen widget with today's tasks.
5. Calendar: natural-language add, recurrence projection, Google Calendar sync
   (needs a Google Cloud OAuth client).
6. Photo to tasks (last, with a confirmation screen before saving).
