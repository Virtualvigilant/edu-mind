'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, StatCard, EmptyState, MasteryBadge, MasteryBar } from '@/components/ui'
import { getMasteryLevel, TASK_TYPE_BADGE } from '@/lib/bkt'
import { clsx } from 'clsx'
import type { Profile, TaskAssignment, KnowledgeStateWithLevel } from '@/lib/types'

export default function StudentDashboard() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [tasks, setTasks] = useState<TaskAssignment[]>([])
  const [knowledge, setKnowledge] = useState<KnowledgeStateWithLevel[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingTask, setUpdatingTask] = useState<string | null>(null)

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'student') { router.replace('/login'); return }
      setProfile(p)

      const [tasksRes, knowledgeRes, { count: unitCount }] = await Promise.all([
        fetch(`/api/tasks/student/${user.id}?status=all`),
        fetch(`/api/knowledge/student/${user.id}`),
        supabase.from('student_units').select('*', { count: 'exact', head: true }).eq('student_id', user.id)
      ])

      const tData = await tasksRes.json()
      const kData = await knowledgeRes.json()
      
      if (unitCount === 0) {
        router.replace('/student/diagnostic')
        return
      }

      const allTasks: TaskAssignment[] = tData.tasks ?? []
      // Students should see both "pending" and "assigned" tasks.
      setTasks(allTasks.filter(t => t.status === 'pending' || t.status === 'assigned'))
      setKnowledge(kData.knowledge ?? [])
      setLoading(false)
    }
    init()
  }, [router])

  const completeTask = async (taskId: string) => {
    setUpdatingTask(taskId)
    await fetch(`/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    })
    setTasks(t => t.filter(tt => tt.id !== taskId))
    setUpdatingTask(null)
  }

  if (loading) return <PageLoader />

  const mastered = knowledge.filter(k => k.p_mastery >= 0.80).length
  const developing = knowledge.filter(k => k.p_mastery >= 0.55 && k.p_mastery < 0.80).length
  const struggling = knowledge.filter(k => k.p_mastery < 0.55).length
  const firstName = profile?.full_name?.split(' ')[0] ?? 'Student'

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="student" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-5xl mx-auto w-full">
        {/* Greeting */}
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Your learning hub 🧠</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">
            Hey, {firstName}!
          </h1>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Mastered" value={mastered} icon="🏆" accent delay={0} />
          <StatCard label="Developing" value={developing} icon="📈" delay={60} />
          <StatCard label="Need Work" value={struggling} icon="💪" delay={120} />
          <StatCard label="Pending Tasks" value={tasks.length} icon="✅" delay={180} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Tasks */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-navy text-lg">Your Tasks</h2>
              <Link href="/student/tasks" className="btn-ghost text-sm">See all →</Link>
            </div>

            {tasks.length === 0 ? (
              <GlassCard>
                <EmptyState icon="🎉" title="All caught up!" description="No pending tasks. Check your progress to see how you're doing." />
              </GlassCard>
            ) : (
              tasks.slice(0, 4).map((task, i) => {
                const competency = task.competencies as { name: string; units?: { name: string } } | null
                return (
                  <GlassCard
                    key={task.id}
                    className={clsx('animate-slide-up')}
                    // @ts-ignore
                    style={{ animationDelay: `${i * 60}ms` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded-full capitalize', TASK_TYPE_BADGE[task.task_type])}>
                            {task.task_type}
                          </span>
                          <span className="text-xs text-slate-400">{competency?.units?.name} · {competency?.name}</span>
                        </div>
                        <p className="text-sm text-navy font-medium leading-relaxed">{task.description}</p>
                        {task.hint && (
                          <p className="text-xs text-slate-400 mt-2 italic">💡 {task.hint}</p>
                        )}
                      </div>
                      <button
                        onClick={() => completeTask(task.id)}
                        disabled={updatingTask === task.id}
                        className="shrink-0 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors"
                      >
                        {updatingTask === task.id ? '…' : 'Done ✓'}
                      </button>
                    </div>
                  </GlassCard>
                )
              })
            )}
          </div>

          {/* Knowledge sidebar */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-navy text-lg">Competency Levels</h2>
              <Link href="/student/progress" className="btn-ghost text-sm">Full view →</Link>
            </div>

            <GlassCard className="animate-slide-up p-0 overflow-hidden" style={{ animationDelay: '200ms' }}>
              <div className="overflow-y-auto max-h-[420px]">
                {knowledge.slice(0, 12).map((ks, i) => {
                  const competency = ks.competencies as { name: string; units?: { name: string } } | null
                  const level = getMasteryLevel(ks.p_mastery)
                  return (
                    <div key={ks.id} className="flex flex-col gap-1.5 px-4 py-3 border-b border-slate-100/60 last:border-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-navy truncate flex-1">{competency?.name ?? '—'}</p>
                        <MasteryBadge level={level} />
                      </div>
                      <MasteryBar pMastery={ks.p_mastery} level={level} showPercent size="sm" />
                    </div>
                  )
                })}
                {knowledge.length === 0 && (
                  <p className="text-center text-slate-400 text-sm py-8">No data yet — get marked by your teacher!</p>
                )}
              </div>
            </GlassCard>
          </div>
        </div>
      </main>

      <MobileNav role="student" />
    </div>
  )
}
