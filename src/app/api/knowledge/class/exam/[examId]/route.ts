import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { getMasteryLevel } from '@/lib/bkt'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ examId: string }> }
) {
  const { examId } = await params

  // Get enrolled students for this exam
  const { data: enrollments, error: eErr } = await supabaseAdmin
    .from('exam_enrollments')
    .select('student_id, profiles(id, full_name)')
    .eq('exam_id', examId)

  if (eErr) return NextResponse.json({ error: eErr.message }, { status: 500 })

  const studentIds = (enrollments ?? []).map((e: { student_id: string }) => e.student_id)
  if (studentIds.length === 0) return NextResponse.json({ class_knowledge: [] })

  const { data: states, error: ksErr } = await supabaseAdmin
    .from('knowledge_states')
    .select('student_id, topic_id, p_mastery, topics(name, subjects(name))')
    .in('student_id', studentIds)

  if (ksErr) return NextResponse.json({ error: ksErr.message }, { status: 500 })

  const profileMap = new Map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (enrollments ?? []).map((e: any) => {
      const p = Array.isArray(e.profiles) ? e.profiles[0] : e.profiles
      return [e.student_id, p?.full_name ?? 'Unknown'] as [string, string]
    })
  )

  const class_knowledge = (states ?? []).map((s: { student_id: string; topic_id: string; p_mastery: number; topics: unknown }) => {
    const topic = s.topics as { name: string; subjects?: { name: string } } | null
    return {
      student_id: s.student_id,
      student_name: profileMap.get(s.student_id) ?? 'Unknown',
      topic_id: s.topic_id,
      topic_name: topic?.name ?? 'Unknown',
      subject_name: topic?.subjects?.name ?? 'Unknown',
      p_mastery: s.p_mastery,
      mastery_level: getMasteryLevel(s.p_mastery),
    }
  })

  return NextResponse.json({ class_knowledge })
}
