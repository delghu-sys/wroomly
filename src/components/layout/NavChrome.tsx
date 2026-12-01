'use client'

import { createContext, useContext } from 'react'

/** What the header shares with its account corner (NavAccount). */
export interface NavChrome {
  /** Header is see-through over a dark hero (not scrolled, menu closed). */
  transparent: boolean
  /** A click handler that closes the site menu and goes to `href`. */
  nav: (href: string) => () => void
  signOut: () => void
}

export const NavChromeContext = createContext<NavChrome>({
  transparent: false,
  nav: () => () => {},
  signOut: () => {},
})

export function useNavChrome(): NavChrome {
  return useContext(NavChromeContext)
}
