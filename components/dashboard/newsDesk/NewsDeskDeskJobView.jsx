import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useLayout } from '../DashboardLayout'
import newsDeskApi, { formatNewsDeskError } from '../../../lib/api/services/newsDeskApi'
import { DEFAULT_NEWS_ROOM_BASE, newsRoomPaths } from '../../../lib/newsDesk/paths'
import NewsDeskAccessGate from './NewsDeskAccessGate'
import NewsDeskPageShell from './NewsDeskPageShell'
import NewsDeskPageHeader from './NewsDeskPageHeader'
import NewsDeskSection from './NewsDeskSection'
import NewsDeskDeskPaperEditor from './NewsDeskDeskPaperEditor'
import { Badge, Button, Spinner, toast } from '../../ui'

const STATE = {
  WAITING: { label: 'Waiting', variant: 'secondary' },
  WRITING: { label: 'Writing', variant: 'info' },
  READY: { label: 'Ready', variant: 'success' },
  NEEDS_EDITOR: { label: 'Needs editor', variant: 'warning' },
  PUBLISHED: { label: 'Published', variant: 'primary' },
  FAILED: { label: 'Failed', variant: 'danger' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
}

const STAGE_TEXT = {
  READING_FACTS: 'Reading the facts from the source…',
  WRITING_PAPERS: 'Writing each paper, one after another…',
  FACTS_FAILED: 'Could not read the facts from the source. Open the full job page to retry.',
  NO_PIPELINE: 'This post has no desk pipeline.',
}

const SECTION_TEXT = {
  DISTRICT: 'District',
  STATE: 'State',
  NATIONAL: 'National',
  WORLD: 'World',
  SPORTS: 'Sports',
  ENTERTAINMENT: 'Entertainment',
  BUSINESS: 'Business',
  STOCK_MARKET: 'Stock market',
}

/** One desk post: every paper's progress, checks and review, refreshed while papers are being written. */
export default function NewsDeskDeskJobView({ jobId, basePath = DEFAULT_NEWS_ROOM_BASE }) {
  const paths = newsRoomPaths(basePath)
  const { user } = useLayout()
  const [view, setView] = useState(null)
  const [error, setError] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [publishing, setPublishing] = useState(null)
  const timer = useRef(null)

  const load = useCallback(async () => {
    if (!jobId) return
    try {
      const res = await newsDeskApi.getDeskJob(jobId)
      setView(res)
      setError(null)
    } catch (e) {
      setError(formatNewsDeskError(e))
    }
  }, [jobId])

  useEffect(() => {
    load()
  }, [load])

  // Refresh every 4 s while anything is still being written; retry every 6 s while the server is unreachable
  const busy = Boolean(view && (view.stage === 'READING_FACTS' || view.counts?.writing > 0))
  useEffect(() => {
    clearTimeout(timer.current)
    if (busy) timer.current = setTimeout(load, 4000)
    else if (error) timer.current = setTimeout(load, 6000)
    return () => clearTimeout(timer.current)
  }, [busy, error, view, load])

  // Open the first paper that needs a look once writing is done
  useEffect(() => {
    if (openId || !view?.papers) return
    const first = view.papers.find((p) => p.state === 'NEEDS_EDITOR') || view.papers.find((p) => p.state === 'READY')
    if (first) setOpenId(first.tenantId)
  }, [view, openId])

  const publish = async (tenantIds, label) => {
    setPublishing(label)
    try {
      const res = await newsDeskApi.publishDeskJob(jobId, tenantIds ? { tenantIds } : {})
      const rows = res?.results || []
      const ok = rows.filter((r) => r.ok && !r.skipped).length
      const bad = rows.filter((r) => !r.ok)
      if (ok) toast.success(`Published ${ok} paper${ok === 1 ? '' : 's'} (web + print)`)
      bad.forEach((r) => toast.error(`${r.nativeName || r.tenantId}: ${r.code || 'failed'}`))
    } catch (e) {
      toast.error(formatNewsDeskError(e))
    } finally {
      setPublishing(null)
      load()
    }
  }

  if (!view) {
    return (
      <NewsDeskAccessGate user={user}>
        <NewsDeskPageShell>
          {error ? (
            <p className="text-sm text-red-700 py-10" role="alert">
              {error} — trying again…
            </p>
          ) : (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          )}
        </NewsDeskPageShell>
      </NewsDeskAccessGate>
    )
  }

  const c = view.counts || {}
  const publishable = (c.ready || 0) + (c.needsEditor || 0)

  return (
    <NewsDeskAccessGate user={user}>
      <NewsDeskPageShell>
        <NewsDeskPageHeader
          title="Desk post"
          description={view.category?.name ? `${view.category.name} · ${view.publishMode === 'auto' ? 'clean drafts publish themselves' : 'you review first'}` : undefined}
          backHref={paths.posts}
          backLabel="All posts"
          actions={
            <>
              <Link href={paths.post} className="text-sm text-brand hover:underline">
                New desk post
              </Link>
              <Link href={paths.review(jobId)} className="text-sm text-slate-500 hover:text-slate-800">
                Full job page
              </Link>
            </>
          }
        />

        <NewsDeskSection>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Count n={c.writing} label="writing" />
            <Count n={c.ready} label="ready" />
            <Count n={c.needsEditor} label="need you" tone={c.needsEditor ? 'text-amber-700' : ''} />
            <Count n={c.published} label="published" />
            {c.failed ? <Count n={c.failed} label="failed" tone="text-red-700" /> : null}
            <div className="ml-auto flex items-center gap-3">
              {busy ? (
                <span className="flex items-center gap-2 text-sm text-slate-600" aria-live="polite">
                  <Spinner size="sm" /> {STAGE_TEXT[view.stage] || 'Working…'}
                </span>
              ) : view.stage === 'FACTS_FAILED' ? (
                <span className="text-sm text-red-700">{STAGE_TEXT.FACTS_FAILED}</span>
              ) : null}
              <Button type="button" onClick={() => publish(null, 'all')} disabled={!publishable || Boolean(publishing)}>
                {publishing === 'all' ? 'Publishing…' : `Publish all ready (${publishable})`}
              </Button>
            </div>
          </div>
          {view.shortNewsId ? <p className="text-xs text-slate-500 mt-3">Kaburlu short news posted.</p> : null}
        </NewsDeskSection>

        <ul className="space-y-3">
          {view.papers.map((p) => {
            const st = STATE[p.state] || STATE.WAITING
            const open = openId === p.tenantId
            const sim = p.draft?.similarityMax
            return (
              <li key={p.tenantId} className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <button
                  type="button"
                  className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 hover:bg-slate-50"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : p.tenantId)}
                  disabled={!p.draft}
                >
                  <span className="font-medium text-slate-900 min-w-[10rem]">{p.nativeName}</span>
                  <Badge variant={st.variant} dot>
                    {st.label}
                  </Badge>
                  <span className="text-sm text-slate-700 flex-1 min-w-[12rem] truncate">{p.draft?.headline || (p.error ? p.error.slice(0, 120) : '—')}</span>
                  {sim != null && p.draft ? (
                    <span className="text-xs text-slate-500" title="Highest body similarity to another paper (limit 35%)">
                      {Math.round(Number(sim) * 100)}% like others
                    </span>
                  ) : null}
                  {p.draft?.flags?.length ? <span className="text-xs text-amber-700">{p.draft.flags.length} warning{p.draft.flags.length === 1 ? '' : 's'}</span> : null}
                </button>

                {p.published ? (
                  <div className="px-4 pb-3 -mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    {p.published.articleUrl ? (
                      <a href={p.published.articleUrl} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                        Open web article
                      </a>
                    ) : null}
                    <span>{p.published.newspaperArticleId ? 'Print story saved' : 'No print story'}</span>
                    {p.published.printSection ? <span>Section: {SECTION_TEXT[p.published.printSection] || p.published.printSection}</span> : null}
                    {p.published.mainPageTagged ? <span className="text-emerald-700">Offered for page 1</span> : null}
                  </div>
                ) : null}

                {open && p.draft ? (
                  <div className="border-t border-slate-100 px-4 py-4">
                    <NewsDeskDeskPaperEditor
                      jobId={jobId}
                      paper={p}
                      onChanged={load}
                      publishing={publishing === p.tenantId}
                      onPublish={(tid) => publish([tid], tid)}
                    />
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      </NewsDeskPageShell>
    </NewsDeskAccessGate>
  )
}

function Count({ n, label, tone = '' }) {
  return (
    <span className={`text-sm text-slate-600 ${tone}`.trim()}>
      <strong className="text-lg font-semibold text-slate-900 tabular-nums mr-1">{n || 0}</strong>
      {label}
    </span>
  )
}
