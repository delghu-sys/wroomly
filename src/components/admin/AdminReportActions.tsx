'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

interface Props {
  reportId: string
  status: 'open' | 'resolved' | 'dismissed'
  /** The person the report is about (listing host, or the reported user). */
  accused: { id: string; name: string; isSuspended: boolean } | null
  listing: { id: string; status: string } | null
}

type Pending = 'suspend' | 'unsuspend' | 'archive' | 'resolved' | 'dismissed' | 'open'

/**
 * Moderation controls on one report. Every action goes through
 * /api/admin/actions, which re-checks that the caller is an admin and logs
 * the action in admin_actions. Destructive actions ask for confirmation.
 */
export function AdminReportActions({ reportId, status, accused, listing }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState<Pending | null>(null)

  async function post(pending: Pending, body: Record<string, unknown>, ok: string) {
    setBusy(pending)
    try {
      const res = await fetch('/api/admin/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error ?? 'Action failed.')
        return
      }
      toast.success(ok)
      router.refresh()
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  const note = `After report ${reportId.slice(0, 8)}`

  return (
    <div className="flex flex-wrap items-center gap-2">
      {accused &&
        (accused.isSuspended ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!!busy}
            onClick={() => post('unsuspend', { kind: 'user', userId: accused.id, action: 'unsuspend' }, 'User reinstated.')}
          >
            {busy === 'unsuspend' ? '…' : `Reinstate ${accused.name}`}
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="text-red-600 border-red-200 hover:bg-red-50"
            disabled={!!busy}
            onClick={() => {
              if (!confirm(`Suspend ${accused.name}? They will be signed out of Wroomly and blocked from using it.`)) return
              void post('suspend', { kind: 'user', userId: accused.id, action: 'suspend' }, 'User suspended.')
            }}
          >
            {busy === 'suspend' ? '…' : `Suspend ${accused.name}`}
          </Button>
        ))}

      {listing && listing.status !== 'archived' && (
        <Button
          size="sm"
          variant="outline"
          className="text-red-600 border-red-200 hover:bg-red-50"
          disabled={!!busy}
          onClick={() => {
            if (!confirm('Take this listing down? It is archived (reversible), not deleted.')) return
            void post('archive', { kind: 'listing', listingId: listing.id, action: 'reject', notes: note }, 'Listing taken down.')
          }}
        >
          {busy === 'archive' ? '…' : 'Take listing down'}
        </Button>
      )}

      {status === 'open' ? (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={!!busy}
            onClick={() => post('resolved', { kind: 'report', reportId, status: 'resolved' }, 'Report marked resolved.')}
          >
            {busy === 'resolved' ? '…' : 'Mark resolved'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!!busy}
            onClick={() => post('dismissed', { kind: 'report', reportId, status: 'dismissed' }, 'Report dismissed.')}
          >
            {busy === 'dismissed' ? '…' : 'Dismiss'}
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          disabled={!!busy}
          onClick={() => post('open', { kind: 'report', reportId, status: 'open' }, 'Report reopened.')}
        >
          {busy === 'open' ? '…' : 'Reopen'}
        </Button>
      )}
    </div>
  )
}
