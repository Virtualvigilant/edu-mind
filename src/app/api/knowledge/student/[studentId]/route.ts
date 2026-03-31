import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { getMasteryLevel } from '@/lib/bkt'
import type { KnowledgeStateWithLevel, Competency, Unit } from '@/lib/types'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  const { studentId } = await params

  const { data, error } = await supabaseAdmin
    .from('knowledge_states')
    .select('*, competencies(id, name, units(id, name))')
    .eq('student_id', studentId)
    .order('updated_at', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const knowledge: KnowledgeStateWithLevel[] = (data ?? []).map((ks: {
    id: string
    student_id: string
    competency_id: string
    p_mastery: number
    updated_at: string
    competencies?: Competency & { units?: Unit }
  }) => ({
    ...ks,
    mastery_level: getMasteryLevel(ks.p_mastery),
  }))

  return NextResponse.json({ knowledge })
}
