'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, GlassCard, EmptyState } from '@/components/ui'
import type { Course, Unit } from '@/lib/types'

export default function AdminCoursesPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<{ full_name: string, institution_id: string } | null>(null)
  const [courses, setCourses] = useState<(Course & { course_units?: { units: Unit }[] })[]>([])
  const [loading, setLoading] = useState(true)

  // Form states
  const [newCourseName, setNewCourseName] = useState('')
  const [newCourseDesc, setNewCourseDesc] = useState('')
  const [creatingCourse, setCreatingCourse] = useState(false)

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)
  const [newUnitName, setNewUnitName] = useState('')
  const [newUnitDesc, setNewUnitDesc] = useState('')
  const [creatingUnit, setCreatingUnit] = useState(false)

  const supabase = createBrowserClient()

  const loadData = async (instId: string) => {
    const { data: coursesData } = await supabase
      .from('courses')
      .select('*, course_units(units(*))')
      .eq('institution_id', instId)
      .order('name')

    if (coursesData) {
      setCourses(coursesData as any)
    }
  }

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!p || p.role !== 'admin') { router.replace('/login'); return }
      setProfile(p)

      await loadData(p.institution_id)
      setLoading(false)
    }
    init()
  }, [router, supabase])

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCourseName.trim() || !profile) return

    setCreatingCourse(true)
    const { error } = await supabase.from('courses').insert({
      institution_id: profile.institution_id,
      name: newCourseName,
      description: newCourseDesc,
    })

    if (!error) {
      setNewCourseName('')
      setNewCourseDesc('')
      await loadData(profile.institution_id)
    }
    setCreatingCourse(false)
  }

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newUnitName.trim() || !profile || !selectedCourseId) return

    setCreatingUnit(true)
    
    // 1. Create Unit
    const { data: unit, error: unitErr } = await supabase.from('units').insert({
      institution_id: profile.institution_id,
      name: newUnitName,
      description: newUnitDesc,
    }).select().single()

    if (!unitErr && unit) {
      // 2. Link Unit to Course
      await supabase.from('course_units').insert({
        course_id: selectedCourseId,
        unit_id: unit.id
      })
      
      setNewUnitName('')
      setNewUnitDesc('')
      setSelectedCourseId(null)
      await loadData(profile.institution_id)
    }
    
    setCreatingUnit(false)
  }

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="admin" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-6xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Curriculum Management</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">Courses & Units</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Col: Lists */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            {courses.length === 0 ? (
              <EmptyState icon="📚" title="No courses found" description="Create a course to begin building your curriculum." />
            ) : (
              courses.map(course => (
                <GlassCard key={course.id} className="animate-slide-up">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h2 className="font-display font-bold text-navy text-lg">{course.name}</h2>
                      {course.description && <p className="text-sm text-slate-500">{course.description}</p>}
                    </div>
                    <button
                      onClick={() => setSelectedCourseId(course.id)}
                      className="text-xs font-semibold bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      + Add Unit
                    </button>
                  </div>

                  <div className="bg-white/50 rounded-xl p-4 border border-white/40">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Units in this Course</h3>
                    
                    {!course.course_units || course.course_units.length === 0 ? (
                      <p className="text-sm text-slate-500 italic">No units assigned to this course yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {course.course_units.map(({ units: u }) => {
                          if (!u) return null;
                          return (
                            <div key={u.id} className="bg-white/80 rounded-lg p-3 text-sm border border-slate-100">
                              <p className="font-semibold text-navy">{u.name}</p>
                              {u.description && <p className="text-xs text-slate-500 mt-1 truncate">{u.description}</p>}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </GlassCard>
              ))
            )}
          </div>

          {/* Right Col: Forms */}
          <div className="flex flex-col gap-6">
            <GlassCard className="animate-slide-up bg-blue-50/50 border-blue-100">
              <h2 className="font-display font-bold text-navy mb-4">Create New Course</h2>
              <form onSubmit={handleCreateCourse} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Course Name</label>
                  <input
                    type="text"
                    required
                    value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)}
                    className="w-full bg-white/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. Bachelor of Science in Computer Science"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Description (Optional)</label>
                  <textarea
                    value={newCourseDesc}
                    onChange={(e) => setNewCourseDesc(e.target.value)}
                    className="w-full bg-white/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[80px]"
                    placeholder="Brief description..."
                  />
                </div>
                <button type="submit" disabled={creatingCourse} className="btn-primary w-full py-2.5 text-sm">
                  {creatingCourse ? 'Creating...' : 'Create Course'}
                </button>
              </form>
            </GlassCard>

            {selectedCourseId && (
              <GlassCard className="animate-slide-up border-emerald-200 bg-emerald-50/30">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="font-display font-bold text-navy">Add Unit</h2>
                  <button onClick={() => setSelectedCourseId(null)} className="text-slate-400 hover:text-slate-600">✕</button>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Adding unit to: <span className="font-semibold text-navy">{courses.find(c => c.id === selectedCourseId)?.name}</span>
                </p>
                <form onSubmit={handleCreateUnit} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Unit Name</label>
                    <input
                      type="text"
                      required
                      value={newUnitName}
                      onChange={(e) => setNewUnitName(e.target.value)}
                      className="w-full bg-white/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      placeholder="e.g. Data Structures & Algorithms"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Description (Optional)</label>
                    <textarea
                      value={newUnitDesc}
                      onChange={(e) => setNewUnitDesc(e.target.value)}
                      className="w-full bg-white/80 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 min-h-[80px]"
                      placeholder="Brief description..."
                    />
                  </div>
                  <button type="submit" disabled={creatingUnit} className="bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl w-full py-2.5 text-sm transition-colors">
                    {creatingUnit ? 'Adding...' : 'Add Unit'}
                  </button>
                </form>
              </GlassCard>
            )}
          </div>
        </div>
      </main>

      <MobileNav role="admin" />
    </div>
  )
}
