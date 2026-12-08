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
