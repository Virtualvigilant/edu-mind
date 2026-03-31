import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import Groq from 'groq-sdk'
// @ts-ignore
import PDFParser from 'pdf2json'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

function extractTextFromPDFBuffer(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    // 1 -> raw text mode
    const pdfParser = new PDFParser(null, 1 as any)

    pdfParser.on('pdfParser_dataError', (errData: any) => reject(new Error(errData.parserError)))
    pdfParser.on('pdfParser_dataReady', () => {
      const rawText = pdfParser.getRawTextContent()
      resolve(rawText)
    })

    pdfParser.parseBuffer(buffer)
  })
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const unitId = formData.get('unit_id') as string | null

    if (!file || !unitId) {
      return NextResponse.json({ error: 'File and Unit ID are required.' }, { status: 400 })
    }

    // 1. Fetch competencies for the unit
    const { data: competencies } = await supabaseAdmin
      .from('competencies')
      .select('id, name')
      .eq('unit_id', unitId)

    if (!competencies || competencies.length === 0) {
      return NextResponse.json(
        { error: 'This unit has no topics defined! Go to Settings in the sidebar to add them first.' },
        { status: 400 }
      )
    }

    // 2. Extract Text from PDF
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    
    let rawText = ''
    try {
      rawText = await extractTextFromPDFBuffer(buffer)
    } catch (parseErr: any) {
      return NextResponse.json({ error: 'Could not read text from this PDF: ' + parseErr.message }, { status: 400 })
    }

    if (!rawText || !rawText.trim()) {
      return NextResponse.json({ error: 'No readable text retrieved from the PDF.' }, { status: 400 })
    }

    // 3. Construct AI Prompt
    const compMap = competencies.map(c => `ID: ${c.id} | Topic: ${c.name}`).join('\n')
    
    const prompt = `You are an educational assistant. 
I have a text extracted from a printed paper exam.
Your job is to identify every individual question in the text and map it to the most relevant Topic (Competency) from the provided list.

Here are the available Topics for this unit:
${compMap}

Here is the extracted text from the exam PDF:
"""
${rawText}
"""

Instructions:
1. Extract each distinct question smoothly (remove weird PDF line break artifacts).
2. For each question, predict which Topic (Competency ID) it maps to. If unsure, pick the closest one.
3. You must output EXACTLY a valid JSON object matching this schema:
{
  "questions": [
    {
      "text": "The full text of the question here",
      "competency_id": "the exact UUID string of the chosen topic"
    }
  ]
}

DO NOT output markdown formatting like \`\`\`json. Output ONLY the raw JSON object.`

    const completion = await groq.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      model: 'llama-3.1-8b-instant',
      temperature: 0,
      response_format: { type: 'json_object' }
    })

    const resultText = completion.choices[0]?.message?.content || '{}'
    const resultObj = JSON.parse(resultText)

    if (!resultObj.questions || !Array.isArray(resultObj.questions)) {
      throw new Error("AI returned malformed JSON structure.")
    }

    return NextResponse.json({ questions: resultObj.questions })
    
  } catch (err: any) {
    console.error('[POST /api/exams/parse]', err)
    return NextResponse.json({ error: err.message || 'Error processing the PDF' }, { status: 500 })
  }
}
