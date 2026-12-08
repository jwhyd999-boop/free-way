# FREE WAY — identity

The app must not read as a template. This is the language it is built from: every screen
after this one inherits these tokens, and nothing is styled ad hoc.

## The mark

One gesture: a stroke that starts low, bends as it travels, and leaves the frame as an
arrow. It is the product's whole idea — a way through the day — and it survives at 16px.
No letterforms inside a rounded square, no gradient badge. The icon is that stroke alone
on warm paper, with the accent glow behind it.

## Type

| Token | Size | Use |
|---|---|---|
| `--fw-display` | 34px | one per screen: the greeting, the screen name |
| `--fw-title` | 22px | the thing the screen is about |
| `--fw-lead` | 17px | card headings |
| `--fw-body` | 15px | body and rows |
| `--fw-meta` | 13px | secondary lines |
| `--fw-micro` | 11.5px | labels, eyebrows, stat captions |

Rules: one family, three weights (800 / 700 / 400). Negative tracking that grows with size
(-1.1px at display, -0.3px at lead, 0 at body). Every number in a stat or a ring is
`font-variant-numeric: tabular-nums` so figures do not jump when they animate.

## Space and corners

A 4px base with a fixed rhythm: 4 / 8 / 12 / 16 / 24 / 32 / 48. Card padding is 20px,
section gaps are 12px, screen gutters are 16px. Nothing sits at 10 or 18.

Corners carry direction: a card is `22px 22px 6px 22px` — three soft corners and one folded
corner on the side the content flows away from. Stat tiles use the same fold at 16/6.
Sheets are 28px on the top corners only. Chips and the habit pills are fully round. Two
radii never repeat side by side, which is what stops the screen reading as a stock grid.

## Depth

Three levels only:
1. Page — flat, no shadow.
2. Card — hairline border (`color-mix(text 9%)`), an inner top highlight, and a long soft
   shadow offset downward. The border does the work; the shadow only separates.
3. Glass — the shelf, sheets and the hero card: translucent surface at 84%, `backdrop-filter:
   blur(22px) saturate(1.25)`, same hairline and inner highlight. Glass is used where
   something floats over content, never as decoration on a static card.

Glow is a signal, not a texture: behind the primary action, around the progress ring, on the
active shelf item, on focus. It is the accent at 38-58% alpha, blurred wide, and it never
appears on more than two elements per screen.

## Motion

One easing curve, `cubic-bezier(.2,.9,.2,1)`. Card entrance 240ms with a 24ms stagger and a
2px rise; press feedback 160ms to `scale(.97)`; theme change cross-fades the tokens over
250ms; numbers count rather than snap. Drag and reorder will be spring-based. Everything is
inside `prefers-reduced-motion: reduce`, which removes the entrance, the press scale and the
glow shadows.

## Navigation

No four-tab bar. A floating shelf at the bottom with the day as the anchor, the command pill
raised in the middle (it opens the capture sheet), and secondary screens reached from the
pill's sheet. Active state is an accent glow on the icon, not a filled pill.

## What the Today screen proves

The screenshot sent with this document shows the mark, the display type, the day scrubber
(workday progress as a glowing bar), the hero focus card with its glow, the asymmetric card
stack, the glass shelf with the raised command pill. Motion cannot be captured in a still;
it is implemented and will be shown in a recording.
