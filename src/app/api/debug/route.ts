import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  const { data: institutions } = await supabaseAdmin.from('institutions').select('*')
  const { data: courses } = await supabaseAdmin.from('courses').select('*')
  const { data: profiles } = await supabaseAdmin.from('profiles').select('*')
  
  return NextResponse.json({ institutions, courses, profiles })
}
