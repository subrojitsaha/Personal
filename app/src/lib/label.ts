import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import type { Nutrients } from './nutrients'

const num = z.number().nullable()

const LabelSchema = z.object({
  is_nutrition_label: z.boolean(),
  product_name: z.string().nullable(),
  brand: z.string().nullable(),
  basis: z.enum(['per_100g', 'per_100ml', 'per_serving']),
  serving_size_g: num,
  per_basis: z.object({
    kcal: num,
    protein_g: num,
    carbs_g: num,
    sugar_g: num,
    fiber_g: num,
    fat_g: num,
    sat_fat_g: num,
    trans_fat_g: num,
    cholesterol_mg: num,
    sodium_mg: num,
    potassium_mg: num,
    calcium_mg: num,
    iron_mg: num,
    vit_a_ug: num,
    vit_c_mg: num,
    vit_d_ug: num,
  }),
  notes: z.string().nullable(),
})

export type LabelReading = z.infer<typeof LabelSchema>

const PROMPT = `Read the nutrition facts label in this photo (often an Indian FSSAI label).
Copy the numbers exactly as printed. Prefer the "per 100 g" (or per 100 ml) column when the label has one; otherwise use the per-serving column and give the serving size in grams.
Convert units only where needed: energy in kcal (if only kJ is printed, divide by 4.184), sodium in mg (if only salt is printed, sodium = salt × 400 mg per g), vitamins in the units of the field names.
Use null for anything not printed. Never guess values that are not on the label.
Set is_nutrition_label to false if the photo has no readable nutrition table. Put anything uncertain (blurry digits, cut-off rows) in notes, in one short sentence.`

/** Shrink and re-encode a photo so the upload is small and fast. */
export async function prepareImage(file: File, maxSide = 1568): Promise<{ data: string; mediaType: 'image/jpeg'; previewUrl: string }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const previewUrl = canvas.toDataURL('image/jpeg', 0.85)
  return { data: previewUrl.split(',')[1], mediaType: 'image/jpeg', previewUrl }
}

export async function readLabel(apiKey: string, image: { data: string; mediaType: 'image/jpeg' }): Promise<LabelReading> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  try {
    const res = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(LabelSchema) },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    })
    if (res.stop_reason === 'refusal') throw new Error('The label could not be read. Try another photo.')
    if (!res.parsed_output) throw new Error('Could not read the label. Try a sharper, closer photo.')
    return res.parsed_output
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Your Anthropic API key was rejected. Check it in Settings.')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Rate limited by Anthropic. Wait a minute and try again.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach Anthropic. Check your connection.')
    if (e instanceof Anthropic.APIError) throw new Error(`Anthropic error ${e.status ?? ''}: ${e.message}`)
    throw e
  }
}

/** Convert a reading into per-100 g nutrients. Returns null when there is no gram basis. */
export function readingPer100(r: LabelReading): Nutrients | null {
  const p = r.per_basis
  const raw: Nutrients = {
    kcal: p.kcal ?? undefined,
    protein: p.protein_g ?? undefined,
    carbs: p.carbs_g ?? undefined,
    sugar: p.sugar_g ?? undefined,
    fiber: p.fiber_g ?? undefined,
    fat: p.fat_g ?? undefined,
    satFat: p.sat_fat_g ?? undefined,
    transFat: p.trans_fat_g ?? undefined,
    cholesterol: p.cholesterol_mg ?? undefined,
    sodium: p.sodium_mg ?? undefined,
    potassium: p.potassium_mg ?? undefined,
    calcium: p.calcium_mg ?? undefined,
    iron: p.iron_mg ?? undefined,
    vitA: p.vit_a_ug ?? undefined,
    vitC: p.vit_c_mg ?? undefined,
    vitD: p.vit_d_ug ?? undefined,
  }
  for (const k of Object.keys(raw) as (keyof Nutrients)[]) if (raw[k] == null) delete raw[k]
  if (r.basis !== 'per_serving') return raw
  if (!r.serving_size_g) return null
  const f = 100 / r.serving_size_g
  const out: Nutrients = {}
  for (const k of Object.keys(raw) as (keyof Nutrients)[]) out[k] = raw[k]! * f
  return out
}
