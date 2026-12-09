'use client'

import { useState, useTransition } from 'react'
import { Heart } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { SignInDialog } from '@/components/auth/SignInDialog'

interface FavoriteButtonProps {
  listingId: string
  /**
   * The viewer's id. Leave it undefined on cached pages (they are the same
   * for everyone): the button then reads the session in the browser when it
   * is clicked.
   */
  userId?: string | null
  isFavorited: boolean
}

export function FavoriteButton({ listingId, userId, isFavorited }: FavoriteButtonProps) {
  const [favorited, setFavorited] = useState(isFavorited)
  const [isPending, startTransition] = useTransition()
  const [showAuth, setShowAuth] = useState(false)
  // Where to return after signing in: the page they were on, read when they click.
  const [nextPath, setNextPath] = useState('/listings')
  const router = useRouter()

  async function toggle(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()

    const supabase = createClient()
    const viewerId =
      userId !== undefined ? userId : ((await supabase.auth.getSession()).data.session?.user.id ?? null)

    if (!viewerId) {
      setNextPath(`${window.location.pathname}${window.location.search}`)
      setShowAuth(true)
      return
    }
    const prev = favorited
    setFavorited(!prev)

    if (prev) {
      const { error } = await supabase
        .from('favorites')
        .delete()
        .eq('user_id', viewerId)
        .eq('listing_id', listingId)
      if (error) {
        setFavorited(prev)
        toast.error('Could not remove from saved')
      }
    } else {
      const { error } = await supabase
        .from('favorites')
        .insert({ user_id: viewerId, listing_id: listingId })
      if (error) {
        setFavorited(prev)
        toast.error('Could not save listing')
      } else {
        // Offer a jump to the saved list right at save time — closes the loop
        // so people learn where their favorites live without hunting for it.
        toast.success('Saved to favorites', {
          action: { label: 'View saved', onClick: () => router.push('/favorites') },
        })
      }
    }

    startTransition(() => router.refresh())
  }

  return (
    <>
      <button
        onClick={toggle}
        disabled={isPending}
        className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-surface/90 backdrop-blur border border-line flex items-center justify-center hover:scale-110 transition-transform"
        aria-label={favorited ? 'Remove from saved' : 'Save listing'}
      >
        <Heart
          className={`w-4 h-4 transition-colors ${
            favorited ? 'fill-red-500 stroke-red-500' : 'stroke-ink-muted'
          }`}
        />
      </button>

      <SignInDialog
        open={showAuth}
        onOpenChange={setShowAuth}
        title="Save this listing"
        description="Sign in or create a free account to save listings and come back to them later."
        next={nextPath}
        source="save"
      />
    </>
  )
}
