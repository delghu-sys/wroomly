import { Suspense } from 'react'
import { Navbar } from '@/components/layout/Navbar'
import { NEIGHBORHOOD_CONTENT } from '@/lib/seo/neighborhoods'
import { FooterGate } from '@/components/layout/FooterGate'
import { PageTransition } from '@/components/layout/PageTransition'
import { SUPPLY_ONLY_MODE } from '@/lib/config'
import { LegalReacceptance } from '@/components/legal/LegalReacceptance'
import { getViewer } from '@/lib/auth/viewer'
import { ViewerProvider } from '@/components/layout/ViewerContext'
import { NavAccount, NavAccountPending } from '@/components/layout/NavAccount'

const MENU_NEIGHBORHOODS = NEIGHBORHOOD_CONTENT.slice(0, 5).map(n => ({ slug: n.slug, name: n.name }))

/*
 * The layout itself reads no cookies, so the public pages under it can be
 * served from the cache. The parts that depend on who is looking each sit in
 * their own <Suspense>, which the server fills in per request, in the same
 * response:
 *   - the header's account corner (Sign in, or the avatar and icons). The rest
 *     of the header is in the cached page, so the Menu works as soon as the
 *     page's scripts load. While the corner is on its way it shows the right
 *     thing already (see NavAccountPending and the auth hint in the root
 *     layout), so nothing visibly jumps;
 *   - the policy re-acceptance prompt;
 *   - the footer (hidden for some visitors during the supply-only launch).
 */

async function ViewerAccount() {
  const { profile, unreadCount } = await getViewer()
  return <NavAccount user={profile} unreadCount={unreadCount} />
}

async function ViewerLegal() {
  const { profile } = await getViewer()
  // Clickwrap gate: prompts signed-in users whose latest acceptance predates
  // the current policy versions (or who never clickwrapped).
  return profile ? <LegalReacceptance /> : null
}

async function ViewerFooter() {
  const { profile } = await getViewer()
  return <FooterGate supplyOnly={SUPPLY_ONLY_MODE} userType={profile?.user_type ?? null} />
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col min-h-[100dvh]">
      {/* Skip link — first focusable element, so keyboard users can jump past
          the nav to the content instead of tabbing through it on every page. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:bg-navy focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg focus:outline-none focus:ring-4 focus:ring-maize-bright/50"
      >
        Skip to main content
      </a>
      <ViewerProvider>
        <Navbar
          supplyOnly={SUPPLY_ONLY_MODE}
          menuNeighborhoods={MENU_NEIGHBORHOODS}
          account={
            <Suspense fallback={<NavAccountPending />}>
              <ViewerAccount />
            </Suspense>
          }
        />
      </ViewerProvider>
      <Suspense fallback={null}>
        <ViewerLegal />
      </Suspense>
      <main id="main-content" className="flex-1">
        <PageTransition>{children}</PageTransition>
      </main>
      <Suspense fallback={<FooterGate supplyOnly={SUPPLY_ONLY_MODE} userType={null} />}>
        <ViewerFooter />
      </Suspense>
    </div>
  )
}
