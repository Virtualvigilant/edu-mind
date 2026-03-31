import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function POST(req: NextRequest) {
  try {
    const { exam_id, student_id } = await req.json()

    if (!exam_id || !student_id) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Completely wipe the student's results for this specific exam
    const { error } = await supabaseAdmin
      .from('student_question_results')
      .delete()
      .eq('exam_id', exam_id)
      .eq('student_id', student_id)

    if (error) throw error

    // Also wipe any derived knowledge/tasks that were generated from competencies touched by this exam.
    // This makes "Reset Marks" a true restart for that student's CAT attempt.
    const { data: examQuestions, error: qErr } = await supabaseAdmin
      .from('questions')
      .select('competency_id')
      .eq('exam_id', exam_id)

    if (qErr) throw qErr

    const competencyIds = Array.from(
      new Set((examQuestions ?? []).map(q => q.competency_id).filter(Boolean))
    )

    if (competencyIds.length > 0) {
      const { error: ksErr } = await supabaseAdmin
        .from('knowledge_states')
        .delete()
        .eq('student_id', student_id)
        .in('competency_id', competencyIds)

      if (ksErr) throw ksErr

      const { error: taErr } = await supabaseAdmin
        .from('task_assignments')
        .delete()
        .eq('student_id', student_id)
        .in('competency_id', competencyIds)

      if (taErr) throw taErr
    }

    return NextResponse.json({ success: true, message: 'Marks reset successfully. Ready for re-marking.' })
  } catch (err: any) {
    console.error('[POST /api/marks/delete]', err)
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
