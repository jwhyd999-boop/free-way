/* ============================================================
   FREE WAY — icons
   One set, one weight: Phosphor duotone (MIT). The filled half
   gives the icon a second tone without a second colour, so the
   active tab reads gold-on-gold and the rest reads graphite.
   Import from here, never from the package, so the weight and
   the class that tunes the duotone stay in one place.
   ============================================================ */
import type { ComponentType } from 'react'
import type { IconProps } from '@phosphor-icons/react'
import {
  ArrowUpLeft,
  Check,
  CheckCircle,
  Faders,
  Kanban,
  ListChecks,
  MagnifyingGlass,
  Notebook,
  Play,
  Plus,
  SunHorizon,
  Trash,
  Wallet,
  X
} from '@phosphor-icons/react'

export type IconWeight = 'duotone' | 'fill' | 'bold' | 'regular'
export type IconSize = { size?: number; className?: string; weight?: IconWeight }

const duo = (Base: ComponentType<IconProps>) => {
  const Wrapped = ({ size = 20, className, weight = 'duotone' }: IconSize) => (
    <Base size={size} weight={weight} className={className ? `fw-ico ${className}` : 'fw-ico'} />
  )
  Wrapped.displayName = `Duo(${Base.displayName ?? 'Icon'})`
  return Wrapped
}

/* A solid glyph for the one button that is already a gold object: duotone on
   top of gold reads as two rectangles, not a plus. */
const solid = (Base: ComponentType<IconProps>) => {
  const Wrapped = ({ size = 20, className }: IconSize) => (
    <Base size={size} weight="bold" className={className ? `fw-ico fw-ico--solid ${className}` : 'fw-ico fw-ico--solid'} />
  )
  return Wrapped
}

export const Icon = {
  /* navigation */
  today: duo(SunHorizon),
  tasks: duo(ListChecks),
  money: duo(Wallet),
  boards: duo(Kanban),
  notes: duo(Notebook),
  /* actions */
  search: duo(MagnifyingGlass),
  play: duo(Play),
  check: duo(Check),
  done: duo(CheckCircle),
  filter: duo(Faders),
  plus: duo(Plus),
  trash: duo(Trash),
  close: duo(X),
  /* brand */
  brand: duo(ArrowUpLeft),
  plusSolid: solid(Plus)
}
