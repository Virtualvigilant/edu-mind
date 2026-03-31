'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, GlassCard, EmptyState } from '@/components/ui'
import type { Profile } from '@/lib/types'

interface StudentWithUnits extends Profile {
  student_units?: { unit_id: string; units: { name: string } | null }[]
  student_courses?: { course_id: string; courses: { name: string } | null }[]
}

export default function AdminStudentsPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<{ full_name: string, institution_id: string } | null>(null)
  const [students, setStudents] = useState<StudentWithUnits[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!p || p.role !== 'admin') { router.replace('/login'); return }
      setProfile(p)

      // Fetch students and their unit/course enrollments
      const { data: stds } = await supabase
        .from('profiles')
        .select(`
          *,
          student_courses(course_id, courses(name)),
          student_units(unit_id, units(name))
        `)
        .eq('institution_id', p.institution_id)
        .eq('role', 'student')
        .order('full_name')

      if (stds) setStudents(stds as any[])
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
          <p className="text-slate-500 text-sm">Student Directory</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">Students Overview ({students.length})</h1>
        </div>

        <div className="glass rounded-[2rem] p-6 lg:p-8 animate-slide-up">
          {students.length === 0 ? (
            <EmptyState icon="🧑‍🎓" title="No students found" description="There are no students registered in this institution yet." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {students.map((student, i) => (
                <GlassCard
                  key={student.id}
                  className="p-5 border border-white/10"
                  // @ts-ignore
                  style={{ animationDelay: `${i * 30}ms` }}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                      <span className="text-blue-600 font-bold">{student.full_name[0]}</span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-navy text-md leading-tight truncate">{student.full_name}</h3>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{student.email}</p>
                    </div>
                  </div>
                  
                  <div className="mb-3">
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-1 px-1">Enrolled Course</p>
                    {student.student_courses && student.student_courses.length > 0 ? (
                      <p className="text-xs font-semibold text-blue-800 bg-blue-50 px-2.5 py-1.5 rounded-lg truncate">
                        {student.student_courses[0].courses?.name ?? 'Unknown Course'}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 italic px-1">Not enrolled in any course</p>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1 px-1">
                      <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Units</p>
                      <p className="text-[10px] font-bold text-slate-500 text-right">{student.student_units?.length || 0}</p>
                    </div>
                    {student.student_units && student.student_units.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {student.student_units.slice(0, 3).map(su => (
                          <span key={su.unit_id} className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-1 rounded-md max-w-[120px] truncate">
                            {su.units?.name ?? 'Unknown'}
                          </span>
                        ))}
                        {student.student_units.length > 3 && (
                          <span className="text-[10px] font-semibold bg-slate-100 text-slate-500 px-2 py-1 rounded-md">
                            +{student.student_units.length - 3} more
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic px-1">No unit enrollments</p>
                    )}
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </div>
      </main>

      <MobileNav role="admin" />
    </div>
  )
}
