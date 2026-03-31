import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function POST(req: NextRequest) {
  try {
    const { user_id, full_name, role, institution_id } = await req.json()

    if (!user_id || !full_name || !role) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    if (!['student', 'teacher'].includes(role)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
    }

    // Verify the user actually exists in auth.users before creating profile.
    // If email confirmation is enabled, signUp may return a user object
    // but the user isn't fully committed, or the email is already taken
    // (Supabase returns a fake user to prevent email enumeration).
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(user_id)

    if (authError || !authUser?.user) {
      return NextResponse.json(
        { error: 'Account not ready. If you already have an account, try logging in instead. Otherwise, check your email for a confirmation link.' },
        { status: 400 }
      )
    }

    // Use admin client to bypass RLS
    const { error } = await supabaseAdmin.from('profiles').upsert(
      {
        id: user_id,
        full_name,
        role,
        institution_id: institution_id ?? null,
      },
      { onConflict: 'id' }
    )

    if (error) {
      console.error('[POST /api/profile/create]', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[POST /api/profile/create]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  
  }
}
