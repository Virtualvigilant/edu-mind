'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, StatCard, EmptyState, MasteryBadge } from '@/components/ui'
import { clsx } from 'clsx'
import type { Exam, Profile, QuestionSummaryItem } from '@/lib/types'

export default function TeacherDashboard() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [exams, setExams] = useState<Exam[]>([])
  const [selectedExam, setSelectedExam] = useState<string>('')
  const [summary, setSummary] = useState<QuestionSummaryItem[]>([])
  const [studentCount, setStudentCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [globalWeaknesses, setGlobalWeaknesses] = useState<{ name: string; fail_rate: number }[]>([])
  const [loadingWeaknesses, setLoadingWeaknesses] = useState(false)

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase
        .from('profiles')
        .select('*, institutions(name)')
        .eq('id', user.id)
        .single()

      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      const { data: e } = await supabase
        .from('exams')
        .select('*, units(name)')
        .eq('teacher_id', user.id)
        .order('created_at', { ascending: false })

      setExams(e ?? [])
      if (e && e.length > 0) setSelectedExam(e[0].id)

      const { count } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'student')
        .eq('institution_id', p.institution_id)

      setStudentCount(count ?? 0)
      setLoading(false)
    }
    init()
  }, [router])

  const fetchSummary = useCallback(async (examId: string) => {
    if (!examId) return
    setSummaryLoading(true)
    const res = await fetch(`/api/marks/exam/${examId}/summary`)
    const data = await res.json()
    setSummary(data.summary ?? [])
    setSummaryLoading(false)
  }, [])

  useEffect(() => {
    if (selectedExam) fetchSummary(selectedExam)
  }, [selectedExam, fetchSummary])

  useEffect(() => {
    const fetchGlobalWeaknesses = async () => {
      setLoadingWeaknesses(true)
      try {
        const res = await fetch('/api/teacher/analytics/global-weaknesses')
        const data = await res.json()
        setGlobalWeaknesses(data.weaknesses ?? [])
      } catch (err) {
        console.error(err)
      } finally {
        setLoadingWeaknesses(false)
      }
    }
    fetchGlobalWeaknesses()
  }, [])

  if (loading) return <PageLoader />

  const highFailCount = summary.filter(q => q.failure_rate > 0.5).length

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-5xl mx-auto w-full">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 animate-slide-up">
          <div>
            <p className="text-slate-500 text-sm font-medium">Good day 👋</p>
            <h1 className="font-display font-bold text-navy text-2xl mt-0.5">
              {profile?.full_name?.split(' ')[0]}
            </h1>
          </div>
          <Link href="/teacher/exams/create" className="btn-primary text-sm px-5 py-2.5 hidden sm:inline-flex">
            + New Exam
          </Link>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Students" value={studentCount} icon="🎓" delay={0} />
          <StatCard label="Exams" value={exams.length} icon="📋" delay={80} />
          <StatCard label="High Failure" value={highFailCount} icon="⚠️" delay={160} />
          <StatCard label="Questions" value={summary.length} icon="❓" accent delay={240} />
        </div>

        {/* Global Critical Topics Widget */}
        {globalWeaknesses.length > 0 && (
          <div className="mb-8 animate-slide-up" style={{ animationDelay: '100ms' }}>
            <GlassCard className="border-l-4 border-l-rose-500 bg-rose-50/20">
               <div className="flex items-center gap-3 mb-4">
                 <span className="text-2xl">⚠️</span>
                 <h2 className="font-display font-bold text-rose-700 text-lg">Critical Classroom Gaps</h2>
               </div>
               <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {globalWeaknesses.map(w => (
                    <div key={w.name} className="bg-white/60 p-4 rounded-xl border border-rose-100 shadow-sm">
                       <p className="text-xs font-bold text-rose-400 uppercase tracking-widest mb-1">High Fail Rate</p>
                       <p className="font-bold text-navy text-sm mb-2">{w.name}</p>
                       <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                             <div className="h-full bg-rose-500 rounded-full" style={{ width: `${w.fail_rate * 100}%` }} />
                          </div>
                          <span className="text-xs font-extrabold text-rose-600">{Math.round(w.fail_rate * 100)}%</span>
                       </div>
                    </div>
                  ))}
               </div>
               <p className="text-xs text-slate-500 mt-4 font-medium italic">
                 Based on the last 5 exams. Consider scheduling a remedial session for these topics.
               </p>
            </GlassCard>
          </div>
        )}

        {/* Exam selector + summary */}
        <GlassCard className="animate-slide-up" style={{ animationDelay: '200ms' }}>
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <h2 className="font-display font-bold text-navy text-lg">Exam Analysis</h2>
            <div className="flex items-center gap-3">
              <select
                value={selectedExam}
                onChange={e => setSelectedExam(e.target.value)}
                className="input w-auto text-sm py-2 pr-8"
              >
                {exams.length === 0 && <option>No exams yet</option>}
                {exams.map(ex => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
              {selectedExam && (
                 <Link href={`/teacher/exams/${selectedExam}`} className="btn-ghost text-sm py-2 px-4 whitespace-nowrap hidden sm:inline-flex">
                    Full Report →
                 </Link>
              )}
            </div>
          </div>

          {summaryLoading ? (
            <div className="flex justify-center py-10">
              <div className="w-6 h-6 rounded-full border-2 border-blue-100 border-t-blue-500 animate-spin" />
            </div>
          ) : summary.length === 0 ? (
            <EmptyState icon="📊" title="No data yet" description="Mark some students to see failure rates." />
          ) : (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-12 text-xs font-semibold text-slate-400 uppercase px-3 pb-1">
                <span className="col-span-1">#</span>
                <span className="col-span-4">Competency</span>
                <span className="col-span-4">Failure rate</span>
                <span className="col-span-3 text-right">Responses</span>
              </div>
              {summary.map((q, i) => {
                const pct = Math.round(q.failure_rate * 100)
                const color = pct > 60 ? 'bg-rose-400' : pct > 30 ? 'bg-amber-400' : 'bg-emerald-400'
                const textColor = pct > 60 ? 'text-rose-600' : pct > 30 ? 'text-amber-600' : 'text-emerald-600'
                return (
                  <div
                    key={q.question_id}
                    className={clsx(
                      'grid grid-cols-12 items-center px-3 py-3 rounded-2xl transition-colors gap-1',
                      pct > 50 ? 'bg-rose-50/60' : 'hover:bg-slate-50/60'
                    )}
                  >
                    <span className="col-span-1 text-xs text-slate-400 font-medium">{i + 1}</span>
                    <div className="col-span-4">
                      <p className="text-sm font-medium text-navy truncate">
                        {q.question_text ?? `Q${q.order_index + 1}`}
                      </p>
                      <p className="text-xs text-slate-400">{q.competency_name}</p>
                    </div>
                    <div className="col-span-4 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className={clsx('h-full rounded-full transition-all duration-700', color)}
                          style={{ width: `${pct}%` }} />
                      </div>
                      <span className={clsx('text-xs font-bold w-8', textColor)}>{pct}%</span>
                    </div>
                    <div className="col-span-3 text-right">
                      <span className="text-xs text-slate-400">{q.total_count} responses</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </GlassCard>

        {/* Recent exams */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-navy text-lg">Your Exams</h2>
            <Link href="/teacher/exams" className="btn-ghost text-sm">See all →</Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {exams.slice(0, 4).map((exam, i) => (
              <GlassCard
                key={exam.id}
                className="animate-slide-up"
                // @ts-ignore
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-navy text-sm">{exam.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {(exam.units as { name: string } | null)?.name ?? 'No unit'}
                    </p>
                  </div>
                  <Link
                    href={`/teacher/marks?exam=${exam.id}`}
                    className="text-xs bg-blue-50 text-blue-600 font-semibold px-3 py-1.5 rounded-xl hover:bg-blue-100 transition-colors"
                  >
                    Mark →
                  </Link>
                </div>
              </GlassCard>
            ))}
            {exams.length === 0 && (
              <EmptyState icon="📋" title="No exams yet" description="Create your first exam to get started." />
            )}
          </div>
        </div>
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
