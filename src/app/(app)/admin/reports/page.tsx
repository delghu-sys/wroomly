import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Flag, AlertTriangle } from 'lucide-react'
import { EmptyState } from '@/components/brand/EmptyState'
import { AdminReportActions } from '@/components/admin/AdminReportActions'
import { loadReportContexts, type ReportPerson } from '@/lib/admin/report-context'

export const metadata: Metadata = {
  title: 'Admin: Reports',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

const STATUS_TONES: Record<string, string> = {
  open: 'text-[oklch(0.55_0.15_25)] border-[oklch(0.85_0.10_25)] bg-[oklch(0.97_0.04_25)]',
  resolved: 'text-[oklch(0.40_0.13_142)] border-[oklch(0.85_0.10_142)] bg-[oklch(0.97_0.04_142)]',
  dismissed: 'text-ink-muted border-line bg-surface',
}

function Person({ label, p }: { label: string; p: ReportPerson | null }) {
  if (!p) return <p className="text-sm text-ink-muted">{label}: unknown</p>
  return (
    <div className="text-sm">
      <p className="text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold">{label}</p>
      <p className="text-ink font-medium mt-0.5">
        {p.name}
        {p.isVerified && <span className="ml-1.5 text-[11px] text-navy font-semibold">verified</span>}
        {p.isSuspended && <span className="ml-1.5 text-[11px] text-red-600 font-semibold">SUSPENDED</span>}
      </p>
      {p.email && <p className="text-ink-muted text-[13px]">{p.email}</p>}
      <p className="text-ink-muted text-[12px]">
        Joined {p.joined ? format(parseISO(p.joined), 'MMM d, yyyy') : '?'} ·{' '}
        <Link href={`/users/${p.id}`} className="underline underline-offset-2">profile</Link>
      </p>
    </div>
  )
}

export default async function AdminReportsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/sign-in')

  const { data: profileData } = await supabase.from('users').select('user_type').eq('id', user.id).single()
  if ((profileData as { user_type?: string } | null)?.user_type !== 'admin') redirect('/dashboard')

  // Admin confirmed above; the service client reads what the admin needs
  // (including reporter/host emails, which RLS column grants hide).
  let reports: Awaited<ReturnType<typeof loadReportContexts>> = []
  let loadError: string | null = null
  try {
    reports = await loadReportContexts(createServiceClient())
  } catch (e) {
    loadError = e instanceof Error ? e.message : 'Could not load reports.'
  }
  const open = reports.filter(r => r.status === 'open').length

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink mb-6 transition-colors">
        <ArrowLeft size={14} />
        Back to admin
      </Link>

      <div className="mb-8">
        <p className="text-xs uppercase tracking-[0.22em] text-ink-muted font-semibold mb-2">Admin · Moderation</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-tight text-ink leading-[1.02]">Reports</h1>
        <p className="text-ink-soft mt-2">
          {open} open · {reports.length} on record
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          Reports could not be loaded: {loadError}
        </p>
      ) : reports.length === 0 ? (
        <EmptyState
          icon={<Flag size={22} />}
          title="No reports right now"
          description="New reports from listing flags, message complaints, or user reports will land here."
        />
      ) : (
        <ul className="space-y-5">
          {reports.map(r => (
            <li key={r.id} className="rounded-2xl border border-line bg-surface px-5 py-5">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <p className="font-semibold text-ink">{r.reason}</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {r.targetType === 'message' ? 'Conversation' : r.targetType[0].toUpperCase() + r.targetType.slice(1)} report ·{' '}
                    {format(parseISO(r.createdAt), 'MMM d, yyyy, h:mm a')}
                  </p>
                </div>
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${STATUS_TONES[r.status] ?? STATUS_TONES.open}`}>
                  {r.status}
                </span>
              </div>

              {r.detail && (
                <blockquote className="mt-3 border-l-2 border-line pl-3 text-sm text-ink-soft leading-relaxed whitespace-pre-wrap">
                  {r.detail}
                </blockquote>
              )}

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <Person label="Reported by" p={r.reporter} />
                <Person label="Reported person" p={r.accused} />
                <div className="text-sm">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold">Listing</p>
                  {r.listing ? (
                    <>
                      <p className="text-ink font-medium mt-0.5">{r.listing.title}</p>
                      <p className="text-ink-muted text-[12px]">
                        {r.listing.status} ·{' '}
                        {r.listing.priceCents != null ? `$${Math.round(r.listing.priceCents / 100)}/mo` : 'no price'} ·{' '}
                        {r.listing.neighborhood ?? '?'}
                      </p>
                      <p className="text-[12px] text-ink-muted">
                        <Link href={`/listings/${r.listing.id}`} className="underline underline-offset-2">view</Link>
                        {' · '}
                        <Link href={`/admin/listings/${r.listing.id}`} className="underline underline-offset-2">admin</Link>
                      </p>
                    </>
                  ) : (
                    <p className="text-ink-muted mt-0.5">None</p>
                  )}
                </div>
              </div>

              {(r.otherConversations > 0 || r.otherReports > 0) && (
                <p className="mt-4 inline-flex items-start gap-1.5 text-[13px] text-[oklch(0.50_0.15_60)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
                  {r.otherConversations > 0 && `${r.otherConversations} other conversation${r.otherConversations === 1 ? '' : 's'} on this listing. `}
                  {r.otherReports > 0 && `${r.otherReports} other report${r.otherReports === 1 ? '' : 's'} on the same target.`}
                </p>
              )}

              {r.conversation && r.conversation.messages.length > 0 && (
                <details className="mt-4 rounded-xl border border-line bg-background/60">
                  <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-ink">
                    Conversation ({r.conversation.messages.length} messages)
                  </summary>
                  <ol className="px-4 pb-4 space-y-2.5">
                    {r.conversation.messages.map((m, i) => (
                      <li key={i} className="text-[13px] leading-relaxed">
                        <span className={`font-semibold ${m.fromAccused ? 'text-red-700' : 'text-ink'}`}>{m.senderName}</span>
                        <span className="text-ink-muted"> · {format(parseISO(m.at), 'MMM d, h:mm a')}</span>
                        <p className="text-ink-soft whitespace-pre-wrap">{m.text}</p>
                      </li>
                    ))}
                  </ol>
                </details>
              )}

              <div className="mt-4 pt-4 border-t border-line">
                <AdminReportActions
                  reportId={r.id}
                  status={r.status}
                  accused={r.accused ? { id: r.accused.id, name: r.accused.name, isSuspended: r.accused.isSuspended } : null}
                  listing={r.listing ? { id: r.listing.id, status: r.listing.status } : null}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
