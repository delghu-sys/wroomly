'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Menu, X, House } from 'lucide-react'
import { LogoMark } from '@/components/brand/Logo'
import { PAYMENTS_ENABLED } from '@/lib/config'
import { buildMenuSections, type MenuRole } from '@/lib/nav/site-menu'
import { SiteMenu } from './SiteMenu'
import { NavChromeContext } from './NavChrome'
import { useHeaderViewer } from './ViewerContext'

/*
 * The site header. It is part of the cached page, the same for everyone, so
 * the logo, links and Menu work as soon as the page's scripts load. The one
 * per-visitor part, the account corner, comes in as `account` (rendered by the
 * server inside <Suspense>, see the (app) layout and NavAccount), and reports
 * who is signed in through ViewerContext for the menu's account section.
 */
interface NavbarProps {
  /** The account corner: <Suspense fallback={<NavAccountPending />}>…<NavAccount /></Suspense>. */
  account: React.ReactNode
  supplyOnly?: boolean
  /** A few neighborhoods for the site menu ({slug, name} only: the full copy stays on the server). */
  menuNeighborhoods?: { slug: string; name: string }[]
}

export function Navbar({ account, supplyOnly = false, menuNeighborhoods = [] }: NavbarProps) {
  const viewer = useHeaderViewer()
  const user = viewer?.user ?? null
  const unreadCount = viewer?.unreadCount ?? 0
  const router = useRouter()
  const pathname = usePathname()
  // The menu remembers which page it was opened on, so any navigation (a link,
  // the back button) closes it without an effect.
  const [menuOpenedOn, setMenuOpenedOn] = useState<string | null>(null)
  const menuOpen = menuOpenedOn === pathname
  const closeMenu = useCallback(() => setMenuOpenedOn(null), [])
  const toggleMenu = useCallback(() => setMenuOpenedOn(p => (p === pathname ? null : pathname)), [pathname])
  const [scrolled, setScrolled] = useState(false)

  // Pages whose top sections use the dark atmospheric hero. The navbar starts
  // transparent over them and fades to a solid glassy bar on scroll.
  const hasDarkHero =
    pathname === '/' ||
    pathname === '/listings' ||
    pathname === '/about'

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 50)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Solid while the site menu is open, so the bar and the panel read as one surface.
  const transparent = hasDarkHero && !scrolled && !menuOpen

  // Supply-only soft launch: hide the renter content links (Browse / How it
  // works) for anyone who isn't an exempt supplier/admin — they only lead to
  // /coming-soon, so they read as broken on supplier-flow pages.
  const hideRenterNav =
    supplyOnly && user?.user_type !== 'supplier' && user?.user_type !== 'admin'

  const menuRole: MenuRole | null =
    user?.user_type === 'admin' || user?.user_type === 'supplier' || user?.user_type === 'consumer' ? user.user_type : user ? 'consumer' : null
  const menuSections = useMemo(
    () => buildMenuSections({ role: menuRole, hideRenterNav, paymentsEnabled: PAYMENTS_ENABLED, unreadCount, neighborhoods: menuNeighborhoods }),
    [menuRole, hideRenterNav, unreadCount, menuNeighborhoods],
  )

  async function signOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  function nav(href: string) {
    return () => {
      closeMenu()
      router.push(href)
    }
  }

  const chrome = { transparent, nav, signOut }

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        transparent
          ? 'bg-transparent border-b border-transparent'
          : menuOpen
            ? 'bg-background border-b border-line'
            : 'mobile-frost bg-background/90 sm:bg-background/80 backdrop-blur-xl border-b border-line/80 shadow-1 sm:supports-[backdrop-filter]:bg-background/60'
      }`}
    >
      <nav aria-label="Main" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 group ease-smooth transition-opacity hover:opacity-80"
        >
          <LogoMark
            size={32}
            className="ease-smooth transition-transform group-hover:scale-105 group-hover:rotate-[-3deg]"
          />
          <span
            className={`font-display text-lg font-semibold tracking-tighter transition-colors duration-500 ${
              transparent ? 'text-white' : 'text-ink'
            }`}
          >
            wroomly
          </span>
        </Link>

        {/* Center links — desktop */}
        {!hideRenterNav && (
          <div className="hidden md:flex items-center gap-7">
            <Link
              href="/listings"
              className={`underline-grow text-sm font-medium ease-smooth transition-colors ${
                transparent
                  ? 'text-white/70 hover:text-white'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              Browse
            </Link>
            <Link
              href="/list-place"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-maize text-navy text-[0.8125rem] font-bold ease-smooth transition-all hover:-translate-y-px hover:shadow-glow-maize"
            >
              <House className="w-3.5 h-3.5" strokeWidth={2.5} />
              List your place
            </Link>
            <Link
              href="/match"
              className={`underline-grow text-sm font-medium ease-smooth transition-colors ${
                transparent
                  ? 'text-white/70 hover:text-white'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              Get matched
            </Link>
          </div>
        )}

        {/* Right side: the per-visitor account corner, around the header's
            own menu buttons (flex `order` keeps the layout; see NavAccount). */}
        <div className="flex items-center gap-2 sm:gap-3">
          <NavChromeContext.Provider value={chrome}>{account}</NavChromeContext.Provider>

          {/* Site menu — desktop. Everything on the site, next to the
              account menu (which keeps the account pages). */}
          <button
            type="button"
            onClick={() => toggleMenu()}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            className={`order-4 hidden md:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-sm font-medium border ease-smooth transition-colors ${
              transparent
                ? 'text-white border-white/20 hover:bg-white/10'
                : 'text-ink border-line hover:bg-navy-soft'
            }`}
          >
            {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />} Menu
          </button>

          {/* Hamburger — mobile */}
          <button
            onClick={() => toggleMenu()}
            className={`order-6 md:hidden w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              transparent
                ? 'text-white hover:bg-white/10'
                : 'hover:bg-navy-soft'
            }`}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </nav>

      <SiteMenu open={menuOpen} sections={menuSections} onClose={closeMenu} onSignOut={user ? signOut : undefined} />
    </header>
  )
}
