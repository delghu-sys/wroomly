'use client'

import Link from 'next/link'
import type { User } from '@/types/database'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { MessageSquare, Heart } from 'lucide-react'
import { PAYMENTS_ENABLED } from '@/lib/config'
import { cn } from '@/lib/utils'
import { useNavChrome } from './NavChrome'
import { usePublishViewer } from './ViewerContext'

/*
 * The account corner of the header: "Sign in / Get started" for a visitor,
 * or saved / messages / list a place / avatar menu for a signed-in user.
 *
 * It is the only per-visitor part of the header. The server renders it inside
 * <Suspense> (see the (app) layout) while the rest of the header comes from
 * the cached page. Its items carry flex `order` classes so they slot around
 * the header's own Menu button (order-4) and phone menu button (order-6),
 * keeping the exact layout the header always had:
 *   signed in:  saved(1) messages(2) list(3) [Menu 4] avatar(5) [☰ 6]
 *   signed out:                              [Menu 4] sign in / get started(5) [☰ 6]
 */

export function NavAccount({ user, unreadCount }: { user: User | null; unreadCount: number }) {
  const { transparent, nav, signOut } = useNavChrome()
  usePublishViewer(user, unreadCount)

  if (!user) return <SignedOutLinks transparent={transparent} />

  const initials =
    user.full_name
      ?.split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) ?? '?'

  const ghostIcon = `rounded-full ease-smooth transition-colors ${
    transparent ? 'text-white/70 hover:text-white hover:bg-white/10' : 'hover:bg-navy-soft'
  }`

  return (
    <>
      {/* Saved listings — a heart in the nav mirrors the heart on every
          card, so "save" and "see saved" are equally discoverable.
          Visible to every signed-in user: anyone can favorite, so the
          destination can't be renter-only. */}
      <Button
        variant="ghost"
        size="icon"
        onClick={nav('/favorites')}
        aria-label="Saved listings"
        title="Saved listings"
        className={cn('order-1', ghostIcon)}
      >
        <Heart className="w-[18px] h-[18px]" />
      </Button>

      {/* Messages */}
      <div className="relative order-2">
        <Button variant="ghost" size="icon" onClick={nav('/messages')} aria-label="Messages" className={ghostIcon}>
          <MessageSquare className="w-[18px] h-[18px]" />
        </Button>
        {unreadCount > 0 && (
          <Badge className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 flex items-center justify-center text-[10px] font-semibold bg-maize text-navy border-0 pointer-events-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </Badge>
        )}
      </div>

      {/* Supplier CTA */}
      {(user.user_type === 'supplier' || user.user_type === 'admin') && (
        <div className="hidden sm:block order-3">
          <Button
            size="sm"
            onClick={nav('/listings/new')}
            className={`rounded-full px-4 ease-smooth transition-all hover:-translate-y-px ${
              transparent
                ? 'bg-white/10 text-white hover:bg-white/20 border border-white/20'
                : 'bg-navy hover:bg-navy/90 text-white'
            }`}
          >
            + List a place
          </Button>
        </div>
      )}

      {/* Avatar dropdown — desktop */}
      <div className="hidden md:block order-5">
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 rounded-full focus:outline-none focus:ring-2 focus:ring-navy focus:ring-offset-2 focus:ring-offset-background ease-smooth transition-transform hover:scale-[1.03]">
            <Avatar className={`h-9 w-9 ring-1 ${transparent ? 'ring-white/20' : 'ring-line'}`}>
              <AvatarImage src={user.avatar_url ?? undefined} />
              <AvatarFallback className="bg-navy-soft text-navy text-sm font-medium">{initials}</AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5 border-line shadow-soft">
            <div className="px-3 py-2.5">
              <p className="text-sm font-medium text-ink truncate">{user.full_name}</p>
              <p className="text-xs text-ink-muted truncate">{user.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={nav('/dashboard')} className="rounded-lg">
              Dashboard
            </DropdownMenuItem>
            {(user.user_type === 'supplier' || user.user_type === 'admin') && (
              <>
                <DropdownMenuItem onClick={nav('/my-listings')} className="rounded-lg">
                  My listings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={nav('/inquiries')} className="rounded-lg">
                  Inquiries
                </DropdownMenuItem>
                {PAYMENTS_ENABLED && (
                  <DropdownMenuItem onClick={nav('/payouts')} className="rounded-lg">
                    Payouts
                  </DropdownMenuItem>
                )}
              </>
            )}
            {/* Saved listings for everyone — any user can favorite. */}
            <DropdownMenuItem onClick={nav('/favorites')} className="rounded-lg">
              Saved listings
            </DropdownMenuItem>
            {user.user_type === 'consumer' && (
              <>
                <DropdownMenuItem onClick={nav('/saved-searches')} className="rounded-lg">
                  Saved searches
                </DropdownMenuItem>
                <DropdownMenuItem onClick={nav('/applications')} className="rounded-lg">
                  Applications
                </DropdownMenuItem>
              </>
            )}
            {user.user_type === 'admin' && (
              <DropdownMenuItem onClick={nav('/admin')} className="rounded-lg">
                Admin dashboard
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={nav('/profile')} className="rounded-lg">
              Profile settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut()} className="rounded-lg text-destructive focus:text-destructive">
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  )
}

/**
 * Shown while the server is still working out who is looking. The root
 * layout's auth hint (html[data-auth], set before first paint from whether a
 * session cookie exists) picks what shows: a signed-out visitor already sees
 * the real Sign in / Get started (plain links, so they work even before the
 * page's scripts load), a signed-in one sees quiet placeholders of the same
 * size rather than a "Sign in" that would then change.
 */
export function NavAccountPending() {
  const { transparent } = useNavChrome()
  return (
    <>
      <span className="auth-hint-out contents">
        <SignedOutLinks transparent={transparent} />
      </span>
      <span className="auth-hint-in" aria-hidden>
        <span className="order-1 w-9 h-9" />
        <span className="order-2 w-9 h-9" />
        <span
          className={`order-5 hidden md:inline-block h-9 w-9 rounded-full ring-1 ${
            transparent ? 'bg-white/10 ring-white/20' : 'bg-navy-soft ring-line'
          }`}
        />
      </span>
    </>
  )
}

function SignedOutLinks({ transparent }: { transparent: boolean }) {
  return (
    <>
      <Link
        href="/sign-in"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          'order-5 rounded-full ease-smooth transition-colors',
          transparent
            ? 'text-white/70 hover:text-white hover:bg-white/10'
            : 'text-ink-soft hover:text-ink hover:bg-navy-soft',
        )}
      >
        Sign in
      </Link>
      <Link
        href="/sign-up"
        className={cn(
          buttonVariants({ size: 'sm' }),
          'order-5 hidden sm:inline-flex rounded-full px-4 ease-smooth transition-all hover:-translate-y-px',
          transparent
            ? 'bg-white/10 text-white hover:bg-white/20 border border-white/20'
            : 'bg-navy hover:bg-navy/90 text-white',
        )}
      >
        Get started
      </Link>
    </>
  )
}
