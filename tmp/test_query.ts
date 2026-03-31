import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'

const envPath = path.resolve(process.cwd(), '.env.local')
const envContent = fs.readFileSync(envPath, 'utf8')
const env: Record<string, string> = {}
envContent.split('\n').forEach(line => {
  const [key, ...vals] = line.split('=')
  if (key && vals.length) env[key.trim()] = vals.join('=').trim()
})

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!)

async function test() {
  const { data: units } = await supabase.from('units').select('id, name')
  console.log('UNITS:', units)
  
  const { data: e } = await supabase
    .from('student_units')
    .select('student_id, unit_id, profiles(id, full_name, role)')

  console.log('ALL STUDENT_UNITS:', JSON.stringify(e, null, 2))
}

test()
