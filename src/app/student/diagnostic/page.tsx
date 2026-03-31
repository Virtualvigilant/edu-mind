'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { PageLoader, GlassCard } from '@/components/ui'
import type { Course, Unit } from '@/lib/types'

type CourseWithUnits = Course & { course_units?: { units: Unit | null }[] }

export default function StudentOnboardingPage() {
  const router = useRouter()
  const supabase = createBrowserClient()
  
  const [courses, setCourses] = useState<CourseWithUnits[]>([])
  const [selectedCourseId, setSelectedCourseId] = useState<string>('')
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [userId, setUserId] = useState('')

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }
      setUserId(user.id)

      // Get institution of student
      const { data: p } = await supabase
        .from('profiles')
        .select('institution_id, role')
        .eq('id', user.id)
        .single()

      if (!p || p.role !== 'student') { router.replace('/login'); return }

      // Fetch all courses with their units (global selection for MVP)
      const { data: cData } = await supabase
        .from('courses')
        .select('*, course_units(units(*))')
        .order('name')

      setCourses(cData as any[] ?? [])
      setLoading(false)
    }
    init()
  }, [router, supabase])

  const handleSelectCourse = (courseId: string) => {
    setSelectedCourseId(courseId)
    // Auto-select all its units
    const course = courses.find(c => c.id === courseId)
    if (course && course.course_units) {
      const units = course.course_units.map(cu => cu.units?.id).filter(Boolean) as string[]
      setSelectedUnitIds(new Set(units))
    } else {
      setSelectedUnitIds(new Set())
    }
  }

  const toggleUnit = (unitId: string) => {
    const next = new Set(selectedUnitIds)
    if (next.has(unitId)) next.delete(unitId)
    else next.add(unitId)
    setSelectedUnitIds(next)
  }

  const handleSubmit = async () => {
    if (!selectedCourseId) return
    setSubmitting(true)

    // Ensure we delete any previous logic if they're resetting (though this page is for first onboarding usually)
    await Promise.all([
      supabase.from('student_courses').delete().eq('student_id', userId),
      supabase.from('student_units').delete().eq('student_id', userId)
    ])

    // Insert course
    await supabase.from('student_courses').insert({
      student_id: userId,
      course_id: selectedCourseId
    })

    // Insert units
    if (selectedUnitIds.size > 0) {
      const unitInserts = Array.from(selectedUnitIds).map(uid => ({
        student_id: userId,
        unit_id: uid
      }))
      await supabase.from('student_units').insert(unitInserts)
    }

    router.replace('/student')
  }

  if (loading) return <PageLoader />

  const activeCourse = courses.find(c => c.id === selectedCourseId)

  return (
    <div className="min-h-screen bg-[#eaf0fb] flex items-center justify-center p-6 lg:p-10">
      <main className="max-w-2xl w-full">
        <div className="mb-8 text-center animate-slide-up">
          <div className="w-16 h-16 bg-blue-500 rounded-full shadow-blue flex items-center justify-center mx-auto mb-6">
            <span className="text-white text-3xl">🎓</span>
          </div>
          <h1 className="font-display font-bold text-navy text-3xl mt-0.5">Welcome to EduMind</h1>
          <p className="text-slate-500 mt-3 text-lg">Set up your profile by selecting your enrolled course and units.</p>
        </div>

        <GlassCard className="animate-slide-up" style={{ animationDelay: '100ms' }}>
          <div className="flex flex-col gap-6">
            <div>
              <label className="block font-semibold text-navy mb-2">Select Your Course</label>
              <select
                value={selectedCourseId}
                onChange={(e) => handleSelectCourse(e.target.value)}
                className="w-full bg-white/80 border border-slate-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 text-navy font-medium"
              >
                <option value="">Choose a course...</option>
                {courses.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {activeCourse && (
              <div className="animate-fade-in bg-blue-50/50 border border-blue-100/50 rounded-2xl p-5">
                <h3 className="font-semibold text-navy mb-3">Which units are you taking?</h3>
                <p className="text-xs text-slate-500 mb-4">We've pre-selected all the standard units for this course.</p>
                
                <div className="flex flex-col gap-3 max-h-[40vh] overflow-y-auto pr-2">
                  {!activeCourse.course_units || activeCourse.course_units.length === 0 ? (
                    <p className="text-sm italic text-slate-400">No units defined for this course yet.</p>
                  ) : (
                    activeCourse.course_units.map(({ units: u }) => {
                      if (!u) return null;
                      const isSelected = selectedUnitIds.has(u.id)
                      return (
                        <label
                          key={u.id}
                          className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-colors border ${isSelected ? 'bg-white border-blue-200 shadow-sm' : 'bg-white/50 border-slate-100 opacity-60 hover:opacity-100'}`}
                        >
                          <input
                            type="checkbox"
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            checked={isSelected}
                            onChange={() => toggleUnit(u.id)}
                          />
                          <div>
                            <p className={`text-sm font-semibold ${isSelected ? 'text-blue-900' : 'text-slate-600'}`}>{u.name}</p>
                            {u.description && <p className="text-xs text-slate-400 mt-0.5">{u.description}</p>}
                          </div>
                        </label>
                      )
                    })
                  )}
                </div>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting || !selectedCourseId || selectedUnitIds.size === 0}
              className="btn-primary w-full py-4 text-lg mt-2 flex justify-center items-center gap-2"
            >
              {submitting ? 'Setting up...' : 'Complete Setup →'}
            </button>
          </div>
        </GlassCard>
      </main>
    </div>
  )
}
