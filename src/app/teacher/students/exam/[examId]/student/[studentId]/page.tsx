'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, Spinner, EmptyState } from '@/components/ui'
import { clsx } from 'clsx'

interface AnalyticsState {
  student: { full_name: string }
  exam: { title: string, unit: { name: string } }
  passes: number
  fails: number
  total: number
  
  weakTopics: { compId: string; name: string; failCount: number; questions: string[] }[]
  tasks: any[]
}

export default function IndividualStudentExamAnalyticsPage() {
  const router = useRouter()
  // @ts-ignore - Next.js generic param typing issue
  const { examId, studentId } = useParams()
  
  const supabase = createBrowserClient()
  
  const [profile, setProfile] = useState<{ full_name: string } | null>(null)
  const [data, setData] = useState<AnalyticsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [assigningTaskId, setAssigningTaskId] = useState<string | null>(null)

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('full_name, role').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      await fetchData()
    }
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId, studentId])

  const fetchData = async () => {
    try {
      // 1. Get Exam and Student
      const { data: exm } = await supabase.from('exams').select('title, units(name)').eq('id', examId).single()
      const { data: std } = await supabase.from('profiles').select('full_name').eq('id', studentId).single()
      
      if (!exm || !std) { router.push('/teacher/students'); return }

      // 2. Get questions and competencies for the exam
      const { data: questions } = await supabase.from('questions').select('id, text, competencies(id, name)').eq('exam_id', examId)
      
      // 3. Get marks for this student on this exam
      const { data: results } = await supabase
        .from('student_question_results')
        .select('question_id, passed')
        .eq('exam_id', examId)
        .eq('student_id', studentId)

      const marks = results ?? []
      
      if (marks.length === 0) {
        setData({ student: std, exam: { title: exm.title, unit: { name: (exm.units as any)?.name ?? 'Unknown' } }, passes: 0, fails: 0, total: 0, weakTopics: [], tasks: [] })
        setLoading(false)
        return
      }

      const qMap = new Map((questions ?? []).map(q => [q.id, q]))
      
      let passes = 0, fails = 0;
      
      // Group failed questions by competency
      const weakTopicsMap = new Map<string, { compId: string, name: string; failCount: number; questions: string[] }>()

      marks.forEach(m => {
        if (m.passed) {
          passes++;
        } else {
          fails++;
          const q = qMap.get(m.question_id)
          if (q) {
             const compArr = Array.isArray(q.competencies) ? q.competencies[0] : q.competencies
             const compId = compArr?.id ?? 'general'
             const compName = compArr?.name ?? 'General'
             
             if (!weakTopicsMap.has(compId)) weakTopicsMap.set(compId, { compId, name: compName, failCount: 0, questions: [] })
             const wt = weakTopicsMap.get(compId)!
             wt.failCount++
             wt.questions.push(q.text || 'Question')
          }
        }
      })

      const weakTopicsArr = Array.from(weakTopicsMap.values()).sort((a,b) => b.failCount - a.failCount)
      const weakCompIds = weakTopicsArr.map(w => w.compId)

      // 4. Fetch the AI tasks generated for this student relating to these weak competencies
      let studentTasks: any[] = []
      if (weakCompIds.length > 0) {
         const { data: tasks } = await supabase
           .from('task_assignments')
           .select('*')
           .eq('student_id', studentId)
           .in('competency_id', weakCompIds)
           .order('created_at', { ascending: false })
         
         // Dedup by competency_id to only show the most recent task per weak topic
         const taskMap = new Map()
         tasks?.forEach(t => {
            if (!taskMap.has(t.competency_id)) taskMap.set(t.competency_id, t)
         })
         studentTasks = Array.from(taskMap.values())
      }

      setData({
        student: std,
        exam: { title: exm.title, unit: { name: (exm.units as any)?.name ?? 'Unknown' } },
        passes,
        fails,
        total: passes + fails,
        weakTopics: weakTopicsArr,
        tasks: studentTasks
      })

    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleAssignTask = async (taskId: string) => {
    setAssigningTaskId(taskId)
    
    // Switch the status from pending to assigned so the student can visibly act on it.
    const { error } = await supabase
      .from('task_assignments')
      .update({ status: 'assigned' })
      .eq('id', taskId)

    if (!error && data) {
       setData({
         ...data,
         tasks: data.tasks.map(t => t.id === taskId ? { ...t, status: 'assigned' } : t)
       })
    }
    setAssigningTaskId(null)
  }

  if (loading || !data) return <PageLoader />

  const scorePerc = data.total > 0 ? (data.passes / data.total) * 100 : 0

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-6xl mx-auto w-full">
        {/* Breadcrumb & Header */}
        <div className="mb-8 animate-slide-up flex flex-col md:flex-row justify-between md:items-end gap-4">
          <div>
             <div className="flex items-center gap-2 text-sm text-slate-500 mb-2 font-medium">
                <Link href="/teacher/students" className="hover:text-blue-600 transition-colors">Students Directory</Link>
                <span>/</span>
                <span className="truncate max-w-[150px] font-semibold">{data.exam.unit.name}</span>
                <span>/</span>
                <span className="truncate max-w-[150px] font-semibold">{data.exam.title}</span>
                <span>/</span>
                <span className="text-navy font-bold">{data.student.full_name}</span>
             </div>
             <h1 className="font-display font-bold text-navy text-3xl mt-0.5">{data.student.full_name}'s Report</h1>
             <p className="text-slate-500 mt-1">Individual Drilldown for {data.exam.title}</p>
          </div>
          <div className="shrink-0">
             <div className="bg-white px-5 py-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
               <div>
                 <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Score</p>
                 <p className="text-2xl font-display font-bold text-navy">{Math.round(scorePerc)}%</p>
               </div>
               <div className="h-10 w-px bg-slate-200 mx-1" />
               <div>
                  <div className="flex items-center gap-2 mb-1">
                     <span className="w-2 h-2 rounded-full bg-emerald-500" />
                     <span className="text-sm font-semibold text-slate-600">{data.passes} Passed</span>
                  </div>
                  <div className="flex items-center gap-2">
                     <span className="w-2 h-2 rounded-full bg-rose-500" />
                     <span className="text-sm font-semibold text-slate-600">{data.fails} Failed</span>
                  </div>
               </div>
             </div>
          </div>
        </div>

        {data.total === 0 ? (
           <EmptyState icon="📄" title="Unmarked Paper" description={`${data.student.full_name} has no markings saved for this exam yet.`} />
        ) : data.fails === 0 ? (
           <EmptyState icon="🌟" title="Perfect Score" description={`${data.student.full_name} answered every question flawlessly! No weak topics detected.`} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-slide-up" style={{ animationDelay: '100ms' }}>
            
            {/* Left: Weak Topics & Failed Questions */}
            <div className="flex flex-col gap-6">
              <h2 className="font-display font-bold text-xl text-navy">Struggling Topics</h2>
              {data.weakTopics.map(wt => (
                 <GlassCard key={wt.compId} className="p-0 overflow-hidden border-2 border-rose-100">
                    <div className="bg-rose-50/50 p-4 border-b border-rose-100 flex items-center justify-between">
                       <h3 className="font-display font-bold text-navy text-lg">{wt.name}</h3>
                       <span className="text-xs font-bold bg-rose-100 text-rose-700 px-3 py-1 rounded-full uppercase tracking-wider">
                          {wt.failCount} Error{wt.failCount !== 1 ? 's' : ''}
                       </span>
                    </div>
                    <div className="p-4 flex flex-col gap-3">
                       <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Failed Questions:</p>
                       <ul className="space-y-3">
                         {wt.questions.map((q, i) => (
                            <li key={i} className="text-sm text-slate-600 bg-white p-3 rounded-lg border border-slate-100 shadow-sm leading-relaxed">
                               {q}
                            </li>
                         ))}
                       </ul>
                    </div>
                 </GlassCard>
              ))}
            </div>

            {/* Right: AI Tasks to Assign */}
            <div className="flex flex-col gap-6">
              <h2 className="font-display font-bold text-xl text-navy">AI Recommended Interventions</h2>
              
              {data.tasks.length === 0 ? (
                 <GlassCard className="p-6 text-center border-dashed border-2">
                    <p className="text-sm text-slate-500 font-medium">No tasks generated for these topics yet. Check the BKT engine.</p>
                 </GlassCard>
              ) : (
                 data.weakTopics.map(wt => {
                    const task = data.tasks.find(t => t.competency_id === wt.compId)
                    if (!task) return null
                    
                    const isPending = task.status === 'pending'
                    const isAssigned = task.status === 'assigned'
                    
                    return (
                      <GlassCard key={task.id} className={clsx("p-0 overflow-hidden transition-all duration-300", isAssigned ? "border-emerald-200 shadow-lg" : "border-slate-200")}>
                         <div className={clsx("p-4 border-b flex items-center justify-between", isAssigned ? "bg-emerald-50/50 border-emerald-100" : "bg-slate-50/50 border-slate-100")}>
                            <h3 className="font-display font-bold text-navy text-base flex items-center gap-2">
                               <span className="text-xl">🤖</span> Action Plan
                            </h3>
                            <span className={clsx(
                               "text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider",
                               isPending ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                            )}>
                               {isPending ? 'Pending Assignment' : 'Task Deployed ✓'}
                            </span>
                         </div>
                         <div className="p-5 flex flex-col gap-4">
                            <div>
                               <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Generated Brief</p>
                               <p className="text-sm text-slate-700 leading-relaxed font-medium">
                                  {task.description}
                               </p>
                            </div>
                            
                            {task.hint && (
                               <div className="bg-yellow-50 p-4 rounded-xl border border-yellow-100">
                                  <p className="text-xs font-bold text-yellow-600 uppercase tracking-wider mb-1">Pedagogical Hint</p>
                                  <p className="text-sm text-yellow-800 leading-relaxed">
                                     {task.hint}
                                  </p>
                               </div>
                            )}

                            {isPending && (
                               <button
                                 disabled={assigningTaskId === task.id}
                                 onClick={() => handleAssignTask(task.id)}
                                 className="mt-2 w-full btn-primary py-3 rounded-xl flex items-center justify-center gap-2 group"
                               >
                                 {assigningTaskId === task.id ? <Spinner size="sm" /> : (
                                    <>Assign to {data.student.full_name} <span className="group-hover:translate-x-1 transition-transform">→</span></>
                                 )}
                               </button>
                            )}
                         </div>
                      </GlassCard>
                    )
                 })
              )}
            </div>

          </div>
        )}
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
