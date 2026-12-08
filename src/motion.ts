import type { Transition, Variants } from 'framer-motion'

/** motion language: one spring for objects, one curve for fades */
export const spring: Transition = { type: 'spring', stiffness: 420, damping: 34, mass: .9 }
export const softSpring: Transition = { type: 'spring', stiffness: 260, damping: 30 }
export const snappy: Transition = { type: 'spring', stiffness: 620, damping: 38 }

export const EASE = [0.22, 1, 0.36, 1] as const

export const screenVariants: Variants = {
  initial: { opacity: 0, y: 12, scale: .995 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: .3, ease: EASE } },
  exit: { opacity: 0, y: -8, scale: .995, transition: { duration: .18, ease: EASE } },
}

export const screenFade: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: .24, ease: EASE } },
  exit: { opacity: 0, transition: { duration: .16, ease: EASE } },
}

export const listParent: Variants = {
  initial: {},
  animate: { transition: { staggerChildren: .045, delayChildren: .03 } },
}

export const listItem: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: .26, ease: EASE } },
}

export const popVariants: Variants = {
  initial: { opacity: 0, scale: .94, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: softSpring },
  exit: { opacity: 0, scale: .96, y: 6, transition: { duration: .16, ease: EASE } },
}

export const sheetVariants: Variants = {
  initial: { y: '100%' },
  animate: { y: 0, transition: spring },
  exit: { y: '100%', transition: { duration: .24, ease: EASE } },
}

export const fadeVariants: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: .2, ease: EASE } },
  exit: { opacity: 0, transition: { duration: .16, ease: EASE } },
}
