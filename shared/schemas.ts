import { z } from 'zod'

export const LangSchema = z.enum(['hi', 'en', 'kn', 'ta', 'te'])
export const TimeOfDaySchema = z.enum(['morning', 'afternoon', 'evening', 'night'])
export const FoodSchema = z.enum(['before', 'after', 'with', 'any'])

export const InterpretationSchema = z.object({
  intent: z.enum([
    'dose_timing', 'what_now', 'purpose', 'replay_recording', 'simple_explanation',
    'mark_taken', 'snooze', 'finished', 'yes', 'no', 'choose_option',
    'out_of_scope', 'emergency', 'meal_done', 'ate_unclear', 'alcohol', 'unclear',
  ]),
  language: z.union([LangSchema, z.literal('unknown')]),
  languageConfidence: z.number().min(0).max(1),
  candidateMedicineIds: z.array(z.string()),
  matchedOn: z.array(z.enum(['name', 'nickname', 'purpose', 'appearance'])),
  optionIndex: z.number().int().min(0).optional(),
  timeOfDay: TimeOfDaySchema.optional(),
  meal: z.enum(['breakfast', 'lunch', 'dinner']).optional(),
})

const ReviewableFieldSchema = z.enum(['name', 'strength', 'dose', 'times', 'food', 'durationDays', 'purpose'])

export const ExtractedMedicineSchema = z.object({
  name: z.string(),
  strength: z.string(),
  dose: z.string(),
  times: z.array(TimeOfDaySchema),
  food: FoodSchema,
  purpose: z.string(),
  durationDays: z.number().int().positive().optional(),
  needsReview: z.array(ReviewableFieldSchema),
})
export const ExtractionSchema = z.object({ medicines: z.array(ExtractedMedicineSchema) })

export const MergeSchema = z.object({
  strength: z.string().optional(),
  dose: z.string().optional(),
  times: z.array(TimeOfDaySchema).optional(),
  food: FoodSchema.optional(),
  purpose: z.string().optional(),
  durationDays: z.number().int().positive().optional(),
  nicknames: z.array(z.string()).optional(),
  appearance: z.object({ tablet: z.string(), strip: z.string() }).partial().optional(),
  clock: z.partialRecord(TimeOfDaySchema, z.string().regex(/^\d{2}:\d{2}$/)).optional(),
  mealGapMin: z.number().int().min(5).max(120).optional(),
  separateFrom: z.array(z.object({ name: z.string(), hours: z.number().min(1).max(12) })).optional(),
  warnings: z.array(z.enum(['no_alcohol', 'complete_course'])).optional(),
})
