'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, EmptyState } from '@/components/ui'
import { TASK_TYPE_BADGE, TASK_TYPE_COLORS } from '@/lib/bkt'
import { clsx } from 'clsx'
import type { Profile, TaskAssignment, TaskStatus } from '@/lib/types'

const TABS: { label: string; status: string }[] = [
  { label: 'Pending', status: 'pending' },
  { label: 'Completed', status: 'completed' },
  { label: 'Skipped', status: 'skipped' },
]

export default function StudentTasksPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [tasks, setTasks] = useState<TaskAssignment[]>([])
  const [activeTab, setActiveTab] = useState<string>('pending')
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState<string | null>(null)
  const [userId, setUserId] = useState('')

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'student') { router.replace('/login'); return }
      setProfile(p)
      setUserId(user.id)
      setLoading(false)
    }
    init()
  }, [router])

  useEffect(() => {
    const load = async () => {
      if (!userId) return
      // Load all statuses once; filter client-side for the currently selected tab.
      const res = await fetch(`/api/tasks/student/${userId}?status=all`)
      const data = await res.json()
      const allTasks: TaskAssignment[] = data.tasks ?? []
      const filtered =
        activeTab === 'pending'
          ? allTasks.filter(t => t.status === 'pending' || t.status === 'assigned')
          : activeTab === 'completed'
            ? allTasks.filter(t => t.status === 'completed')
            : allTasks.filter(t => t.status === 'skipped')

      setTasks(filtered)
    }
    load()
  }, [userId, activeTab])

  const updateStatus = async (taskId: string, status: TaskStatus) => {
    setUpdating(taskId)
    await fetch(`/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    setTasks(t => t.filter(tt => tt.id !== taskId))
    setUpdating(null)
  }

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="student" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-3xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">What to study next</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">My Tasks</h1>
        </div>

        {/* Tabs */}
        <div className="glass rounded-2xl p-1 flex gap-1 mb-6 animate-slide-up w-fit">
          {TABS.map(tab => (
            <button
              key={tab.status}
              onClick={() => setActiveTab(tab.status)}
              className={clsx(
                'px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                activeTab === tab.status
                  ? 'bg-blue-600 text-white shadow-blue'
                  : 'text-slate-500 hover:text-navy'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Task list */}
        {tasks.length === 0 ? (
          <EmptyState
            icon={activeTab === 'pending' ? '🎉' : activeTab === 'completed' ? '✅' : '⏭️'}
            title={activeTab === 'pending' ? 'All clear!' : activeTab === 'completed' ? 'No completed tasks' : 'Nothing skipped'}
            description={activeTab === 'pending' ? 'No pending tasks right now.' : 'Tasks will appear here once you update their status.'}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {tasks.map((task, i) => {
              const competency = task.competencies as { name: string; units?: { name: string } } | null
              const assigned = new Date(task.created_at).toLocaleDateString('en-KE', {
                day: 'numeric', month: 'short'
              })
              return (
                <GlassCard
                  key={task.id}
                  className={clsx('border-l-4 animate-slide-up', TASK_TYPE_COLORS[task.task_type])}
                  // @ts-ignore
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <span className={clsx('text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize', TASK_TYPE_BADGE[task.task_type])}>
                          {task.task_type}
                        </span>
                        <span className="text-xs text-slate-400">
                          {competency?.units?.name} · {competency?.name}
                        </span>
                        <span className="text-xs text-slate-300">· {assigned}</span>
                      </div>
                      <p className="text-sm text-navy font-medium leading-relaxed">{task.description}</p>
                      {task.hint && (
                        <p className="text-xs text-blue-600 mt-2 bg-blue-50 rounded-xl px-3 py-1.5">
                          💡 {task.hint}
                        </p>
                      )}
                    </div>

                    {activeTab === 'pending' && (
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          onClick={() => updateStatus(task.id, 'completed')}
                          disabled={updating === task.id}
                          className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap"
                        >
                          {updating === task.id ? '…' : 'Done ✓'}
                        </button>
                        <button
                          onClick={() => updateStatus(task.id, 'skipped')}
                          disabled={updating === task.id}
                          className="glass text-slate-400 text-xs font-medium px-3 py-1.5 rounded-xl hover:text-slate-600 transition-colors"
                        >
                          Skip
                        </button>
                      </div>
                    )}
                  </div>
                </GlassCard>
              )
            })}
          </div>
        )}
      </main>

      <MobileNav role="student" />
    </div>
  )
}
