# FREE WAY — licence compatibility report

Verified 2026-12-08 from GitHub repository metadata. Package-level reading of the mixed
licence repositories is still open and is called out below.

## The rule we ship by

FREE WAY is a closed-source app distributed as an APK. A dependency is acceptable only if
its licence allows closed distribution with attribution:

- **Permissive (MIT, ISC, BSD, Apache-2.0)** — allowed. We keep the copyright notice and
  the licence text in `THIRD_PARTY_NOTICES.md`, and for copied code we name the upstream
  files.
- **Copyleft (GPL, AGPL, LGPL for static linking)** — not allowed in shipped code. These
  projects are read for ideas only. No file, no snippet, no asset.
- **Unknown / mixed (NOASSERTION)** — not allowed until every package is read and each one
  clears the rule above.

## Results

| Project | Licence | Ship code? | What we may use |
|---|---|---|---|
| super-productivity | MIT | Yes, with notice | Task/time-tracking model and planner logic, ported to TypeScript |
| dayGLANCE | MIT | Yes, with notice | Day composition and habit streak logic |
| Tiptap | MIT | Yes, dependency | Notes editor |
| dnd-kit | MIT | Yes, dependency | Board drag and drop |
| AFFiNE | NOASSERTION | No, until read | Ideas only for now |
| AppFlowy | AGPL-3.0 | No | Ideas only |
| Vikunja | AGPL-3.0 | No | Ideas only |

## Obligations we take on

1. `THIRD_PARTY_NOTICES.md` lists every MIT source we port from: project, commit, files,
   and the copyright line.
2. Ported code carries a header comment naming the upstream file and licence.
3. The app's own code stays original: FREE WAY has its own layout system, type scale and
   component set, so no upstream UI template is reproduced.

## Open items

- Read AFFiNE package licences one by one and record the result here.
- Record the exact upstream commit for every ported module when the integration lands.
