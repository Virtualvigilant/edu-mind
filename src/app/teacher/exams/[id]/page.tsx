'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, Spinner, EmptyState } from '@/components/ui'
import toast, { Toaster } from 'react-hot-toast'
import { clsx } from 'clsx'

interface AnalyticsState {
  exam: { title: string; unit: { name: string } }
  overallPassRate: number
  totalMarkedCount: number
  hardestTopics: { name: string; failRate: number }[]
  studentResults: {
    student_id: string
    full_name: string
    passes: number
    fails: number
    total: number
  }[]
}

export default function ExamAnalyticsDashboard() {
  const router = useRouter()
  const { id: examId } = useParams() as { id: string }
  const supabase = createBrowserClient()
  
  const [profile, setProfile] = useState<{ full_name: string } | null>(null)
  const [data, setData] = useState<AnalyticsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [resettingId, setResettingId] = useState<string | null>(null)

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('full_name, role').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      await fetchAnalytics()
    }
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId])

  const fetchAnalytics = async () => {
    setLoading(true)
    
    try {
      // 1. Get Exam metadata
      const { data: exm } = await supabase
        .from('exams')
        .select(`title, units(name)`)
        .eq('id', examId)
        .single()
        
      if (!exm) { router.push('/teacher/exams'); return }

      // 2. Get all questions with topics
      const { data: questions } = await supabase
        .from('questions')
        .select(`id, competencies(name)`)
        .eq('exam_id', examId)
        
      const qList = questions ?? []
      const compMap = new Map<string, string>() // question_id -> competency name
      qList.forEach(q => {
         const comp = Array.isArray(q.competencies) ? q.competencies[0] : q.competencies
         compMap.set(q.id, comp?.name ?? 'General')
      })

      // 3. Get all marks for this exam
      const { data: results } = await supabase
        .from('student_question_results')
        .select(`student_id, question_id, passed, profiles!inner(full_name)`)
        .eq('exam_id', examId)

      const marks = results ?? []

      if (marks.length === 0) {
        setData({
          exam: { title: exm.title, unit: { name: (exm.units as any)?.name ?? 'Unknown' } },
          overallPassRate: 0,
          totalMarkedCount: 0,
          hardestTopics: [],
          studentResults: []
        })
        setLoading(false)
        return
      }

      // 4. Calculate stats
      let globalPasses = 0;
      let globalTotal = marks.length;
      
      const topicStats = new Map<string, { total: number, fails: number }>()
      const studentStats = new Map<string, { full_name: string, passes: number, fails: number, total: number }>()

      marks.forEach(m => {
         // Global
         if (m.passed) globalPasses++;
         
         // Topic
         const tName = compMap.get(m.question_id) ?? 'Unknown'
         if (!topicStats.has(tName)) topicStats.set(tName, { total: 0, fails: 0 })
         const ts = topicStats.get(tName)!
         ts.total++
         if (!m.passed) ts.fails++
         
         // Student
         if (!studentStats.has(m.student_id)) {
            const p = (m as any).profiles
            const rawProfile = Array.isArray(p) ? p[0] : p
            studentStats.set(m.student_id, { full_name: rawProfile?.full_name ?? 'Unknown', passes: 0, fails: 0, total: 0 })
         }
         const sts = studentStats.get(m.student_id)!
         sts.total++
         if (m.passed) sts.passes++
         else sts.fails++
      })

      const hardestTopicsArr = Array.from(topicStats.entries())
        .map(([name, s]) => ({ name, failRate: s.total > 0 ? (s.fails / s.total) * 100 : 0 }))
        .filter(t => t.failRate > 0)
        .sort((a,b) => b.failRate - a.failRate)
        .slice(0, 5)

      setData({
        exam: { title: exm.title, unit: { name: (exm.units as any)?.name ?? 'Unknown' } },
        overallPassRate: globalTotal > 0 ? (globalPasses / globalTotal) * 100 : 0,
        totalMarkedCount: studentStats.size,
        hardestTopics: hardestTopicsArr,
        studentResults: Array.from(studentStats.entries()).map(([student_id, s]) => ({ student_id, ...s })).sort((a,b) => a.full_name.localeCompare(b.full_name))
      })

    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteMarks = async (studentId: string, studentName: string) => {
    if (!confirm(`Are you sure you want to completely RESET marks for ${studentName}? This will allow you to remark their paper.`)) return
    
    setResettingId(studentId)
    const toastId = toast.loading(`Resetting data for ${studentName}...`)
    
    try {
       // We call an API endpoint to safely rollback the database marks and trigger BKT recalculation
       const res = await fetch('/api/marks/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ exam_id: examId, student_id: studentId })
       })
       if (!res.ok) throw new Error('API failed')
       
       toast.success('Marks reset successfully!', { id: toastId })
      // Send teacher back to the marking deck so they can remark immediately.
      router.push(`/teacher/marks?exam=${examId}`)
    } catch (err) {
       toast.error('Failed to reset marks.', { id: toastId })
    } finally {
       setResettingId(null)
    }
  }

  if (loading || !data) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Toaster position="top-center" />
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-6xl mx-auto w-full">
        {/* Breadcrumb & Header */}
        <div className="mb-8 animate-slide-up flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500 mb-2 font-medium">
               <Link href="/teacher/exams" className="hover:text-blue-600 transition-colors">Exams</Link>
               <span>/</span>
               <span className="text-navy font-bold truncate">{data.exam.unit.name}</span>
            </div>
            <h1 className="font-display font-bold text-navy text-3xl mt-0.5">{data.exam.title}</h1>
            <p className="text-slate-500">Live Class Analytics</p>
          </div>
          <Link href={`/teacher/marks?exam=${examId}`} className="btn-primary py-2.5 px-6 shadow-md shrink-0 flex items-center justify-center">
            🚀 Go to Flashcard Marking
          </Link>
        </div>

        {data.totalMarkedCount === 0 ? (
           <EmptyState icon="📊" title="No Grades Yet" description="You haven't marked any students for this exam. Jump into the Flashcard Marking Deck to start!" />
        ) : (
          <div className="flex flex-col gap-8 animate-slide-up" style={{ animationDelay: '100ms' }}>
            
            {/* Top Stat Overview Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
               <GlassCard className="p-6 bg-gradient-to-br from-white to-blue-50/50 flex flex-col items-center text-center">
                 <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Total Marked</p>
                 <span className="font-display font-bold text-5xl text-blue-600">{data.totalMarkedCount}</span>
                 <p className="text-sm font-medium text-slate-500 mt-2">Students</p>
               </GlassCard>
               <GlassCard className="p-6 flex flex-col items-center text-center">
                 <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Class Pass Rate</p>
                 <span className="font-display font-bold text-5xl text-emerald-500">{Math.round(data.overallPassRate)}%</span>
                 <p className="text-sm font-medium text-slate-500 mt-2">Overall cohort accuracy</p>
               </GlassCard>
               <GlassCard className="p-6 flex flex-col justify-center border border-rose-100 bg-rose-50/30">
                 <p className="text-xs font-bold text-rose-400 uppercase tracking-wider mb-3">⚠️ Critical Weakness</p>
                 {data.hardestTopics.length > 0 ? (
                    <div>
                      <span className="font-display font-bold text-xl text-rose-600 leading-tight block mb-2">{data.hardestTopics[0].name}</span>
                      <p className="text-sm text-rose-500"><strong className="font-bold">{Math.round(data.hardestTopics[0].failRate)}%</strong> of class failed this topic.</p>
                    </div>
                 ) : (
                    <p className="text-sm text-slate-500">Every topic was perfectly answered!</p>
                 )}
               </GlassCard>
            </div>

            {/* Topic Warning Bars */}
            {data.hardestTopics.length > 0 && (
              <GlassCard className="p-6">
                <h3 className="font-display font-bold text-navy text-lg mb-6">Class Struggle Areas</h3>
                <div className="flex flex-col gap-5">
                  {data.hardestTopics.map(t => (
                    <div key={t.name}>
                      <div className="flex justify-between items-center mb-1 text-sm">
                        <span className="font-bold text-navy">{t.name}</span>
                        <span className="text-rose-500 font-bold">{Math.round(t.failRate)}% Fail Rate</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div className="bg-rose-400 h-full rounded-full transition-all duration-1000" style={{ width: `${t.failRate}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </GlassCard>
            )}

            {/* Roster Table */}
            <GlassCard className="p-0 overflow-hidden border border-white/40">
              <div className="p-5 border-b border-slate-100 bg-white/40 flex items-center justify-between">
                <h3 className="font-display font-bold text-navy text-lg">Marked Students</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/50">
                      <th className="p-4 text-xs font-bold text-slate-400 uppercase">Student Name</th>
                      <th className="p-4 text-xs font-bold text-slate-400 uppercase">Score</th>
                      <th className="p-4 text-xs font-bold text-slate-400 uppercase">Verdict</th>
                      <th className="p-4 text-xs font-bold text-slate-400 uppercase text-right">Settings</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm divide-y divide-slate-50">
                    {data.studentResults.map(s => {
                      const perc = (s.passes / s.total) * 100
                      return (
                        <tr key={s.student_id} className="hover:bg-white/60 transition-colors">
                          <td className="p-4 font-semibold text-navy">{s.full_name}</td>
                          <td className="p-4">
                            <span className="font-bold">{s.passes}</span> / {s.total}
                          </td>
                          <td className="p-4">
                            <span className={clsx("px-2 py-1 rounded-full text-xs font-bold", perc >= 50 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')}>
                              {Math.round(perc)}%
                            </span>
                          </td>
                          <td className="p-4 text-right">
                             <button
                               disabled={resettingId === s.student_id}
                               onClick={() => handleDeleteMarks(s.student_id, s.full_name)}
                               className="text-xs font-bold text-rose-500 hover:text-white hover:bg-rose-500 border border-rose-200 px-3 py-1.5 rounded-md transition-all active:scale-95 disabled:opacity-50"
                             >
                               {resettingId === s.student_id ? 'Resetting...' : 'Reset Marks'}
                             </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </GlassCard>

          </div>
        )}
      </main>
      <MobileNav role="teacher" />
    </div>
  )
}
