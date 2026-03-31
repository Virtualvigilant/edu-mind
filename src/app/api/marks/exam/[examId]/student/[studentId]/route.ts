import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ examId: string; studentId: string }> }
) {
  const { examId, studentId } = await params

  const { data, error } = await supabaseAdmin
    .from('student_question_results')
    .select('question_id, passed')
    .eq('exam_id', examId)
    .eq('student_id', studentId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ results: data ?? [] })
}
