'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, StatCard, GlassCard } from '@/components/ui'

export default function AdminDashboardPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<{ full_name: string } | null>(null)
  const [loading, setLoading] = useState(true)

  const [stats, setStats] = useState({
    teachers: 0,
    students: 0,
    courses: 0,
    units: 0,
  })

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single()

      if (!p || p.role !== 'admin') { router.replace('/login'); return }
      setProfile(p)

      // Fetch basic counts
      const [tCount, sCount, cCount, uCount] = await Promise.all([
        supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'teacher'),
        supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'student'),
        supabase.from('courses').select('*', { count: 'exact', head: true }),
        supabase.from('units').select('*', { count: 'exact', head: true })
      ])

      setStats({
        teachers: tCount.count ?? 0,
        students: sCount.count ?? 0,
        courses: cCount.count ?? 0,
        units: uCount.count ?? 0,
      })

      setLoading(false)
    }

    init()
  }, [router])

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="admin" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-5xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">System Management</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">Admin Dashboard</h1>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Total Teachers" value={stats.teachers} icon="👨‍🏫" delay={0} />
          <StatCard label="Total Students" value={stats.students} icon="🧑‍🎓" delay={50} />
          <StatCard label="Total Courses" value={stats.courses} icon="📚" delay={100} accent />
          <StatCard label="Total Units" value={stats.units} icon="📖" delay={150} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <GlassCard className="animate-slide-up" style={{ animationDelay: '200ms' }}>
            <h2 className="font-display font-bold text-navy text-xl mb-4 text-center">Manage Curriculum</h2>
            <p className="text-sm text-slate-500 mb-6 text-center">
              Create and organize the university's courses, units, and competencies. Define the structure that students will enroll in.
            </p>
            <div className="flex justify-center">
              <Link href="/admin/courses" className="btn-primary w-full sm:w-auto px-10 py-3 text-center">
                Go to Courses & Units →
              </Link>
            </div>
          </GlassCard>

          <GlassCard className="animate-slide-up" style={{ animationDelay: '250ms' }}>
            <h2 className="font-display font-bold text-navy text-xl mb-4 text-center">Manage Faculty</h2>
            <p className="text-sm text-slate-500 mb-6 text-center">
              Assign lecturers to units. Lecturers can only access, mark, and track students enrolled in the units they have been assigned.
            </p>
            <div className="flex justify-center">
              <Link href="/admin/teachers" className="btn-primary w-full sm:w-auto px-10 py-3 text-center" style={{ backgroundColor: '#10b981', color: 'white', border: 'none' }}>
                Go to Teacher Assignments →
              </Link>
            </div>
          </GlassCard>
        </div>
      </main>

      <MobileNav role="admin" />
    </div>
  )
}
