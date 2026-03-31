import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'

// Load env
const envPath = path.resolve(process.cwd(), '.env.local')
const envContent = fs.readFileSync(envPath, 'utf8')
const env: Record<string, string> = {}
envContent.split('\n').forEach(line => {
  const [key, ...vals] = line.split('=')
  if (key && vals.length) env[key.trim()] = vals.join('=').trim()
})

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!)

async function seed() {
  console.log('Seeding fake students...')
  
  // 1. Get Institution
  const { data: inst } = await supabase.from('institutions').select('id').limit(1).single()
  if (!inst) { console.error('No institution found'); return }
  
  // 2. Get Unit 
  // Let's get the most recently created unit that a teacher teaches
  const { data: unit } = await supabase.from('units').select('id, name').order('created_at', { ascending: false }).limit(1).single()
  if (!unit) { console.error('No unit found'); return }

  const studentNames = ['Alice Johnson', 'Brian Kevin', 'Charlie Davis', 'Diana Prince', 'Evan Wright']
  
  for (const name of studentNames) {
    const email = `${name.toLowerCase().replace(' ', '.')}@test.com`
    
    // Create auth user
    const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
      email,
      password: 'password123',
      email_confirm: true
    })
    
    if (authErr) {
       console.log(`User ${email} might already exist:`, authErr.message)
       continue;
    }
    
    const userId = authData.user.id
    
    // Insert into profiles
    const { error: profErr } = await supabase.from('profiles').upsert({
      id: userId,
      full_name: name,
      role: 'student',
      institution_id: inst.id
    })
    
    if (profErr) {
      console.log('Error creating profile:', profErr.message)
    } else {
      console.log('Created profile for', name)
    }
    
    // Enroll in unit
    await supabase.from('student_units').insert({
      student_id: userId,
      unit_id: unit.id
    })
    console.log(`Enrolled ${name} in ${unit.name}\n`)
  }
  
  console.log('Done seeding.')
}

seed()
