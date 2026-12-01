'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { User } from '@/types/database'

/**
 * Who is signed in, as far as the header knows.
 *
 * The header itself is part of the cached page (so its Menu button works as
 * soon as the page's scripts load). Only its account corner is filled in per
 * visitor, by the server, inside <Suspense> (see NavAccount). That corner
 * reports the viewer here, so the rest of the header (the menu's account
 * section, sign out) can follow along.
 *
 * `viewer` is null until the corner has arrived: the header then behaves as
 * for a signed-out visitor.
 */
export interface HeaderViewer {
  user: User | null
  unreadCount: number
}

interface ViewerState {
  viewer: HeaderViewer | null
  setViewer: (v: HeaderViewer) => void
}

const ViewerContext = createContext<ViewerState>({ viewer: null, setViewer: () => {} })

export function ViewerProvider({ children }: { children: React.ReactNode }) {
  const [viewer, setViewer] = useState<HeaderViewer | null>(null)
  const value = useMemo(() => ({ viewer, setViewer }), [viewer])
  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>
}

export function useHeaderViewer(): HeaderViewer | null {
  return useContext(ViewerContext).viewer
}

/** Called by the account corner once it knows who is looking. */
export function usePublishViewer(user: User | null, unreadCount: number) {
  const { setViewer } = useContext(ViewerContext)
  useEffect(() => {
    setViewer({ user, unreadCount })
  }, [user, unreadCount, setViewer])
}
