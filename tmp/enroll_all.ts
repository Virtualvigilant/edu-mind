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

async function run() {
  const studentNames = ['Alice Johnson', 'Brian Kevin', 'Charlie Davis', 'Diana Prince', 'Evan Wright']
  
  // Get all these students
  const { data: students } = await supabase.from('profiles').select('id').in('full_name', studentNames)
  
  // Get ALL units just to be safe
  const { data: units } = await supabase.from('units').select('id, name')
  
  if (students && units) {
     for (const st of students) {
        for (const u of units) {
            await supabase.from('student_units').upsert({
               student_id: st.id,
               unit_id: u.id
            })
        }
     }
     console.log('Successfully enrolled the dummy students across EVERY unit!')
  }
}
run()
