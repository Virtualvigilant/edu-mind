import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  const { studentId } = await params
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status') ?? 'pending'

  const query = supabaseAdmin
    .from('task_assignments')
    .select('*, competencies(id, name, units(id, name))')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })

  if (status !== 'all') query.eq('status', status)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ tasks: data ?? [] })
}
