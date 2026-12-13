// Reminder replies: meal words never mark the reminder's dose (G7, in the reminder reply list).
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../providers/tts/webSpeech', () => ({ webSpeechTts: { speak: async () => undefined, stop: () => undefined } }))

const { handleReminderReply } = await import('./scheduler')
const { getApp, setDemo } = await import('./store')
const { visit1Medicines: visit1 } = await import('../domain/demo')
const { todayDoses } = await import('../domain/schedule')
const { istAt } = await import('../domain/time')

function openReminder() {
  const meds = visit1()
  setDemo({ offsetMs: istAt('2026-12-14', '08:31') - Date.now() })
  const now = Date.now() + getApp().demo.offsetMs
  const due = todayDoses(meds, now, {}).filter((d) => d.status === 'due')
  getApp().set({ medicines: meds, doseLog: {}, started: true, reminder: { doseKeys: due.map((d) => d.key), shownAt: Date.now() } })
  return due
}

beforeEach(() => getApp().set({ reminder: undefined, doseLog: {} }))

describe('reminder replies', () => {
  it.each(['Le li', 'kha li', 'ले ली', 'taken', 'done'])('G-2 "%s" marks the reminder taken', async (text) => {
    const due = openReminder()
    expect(await handleReminderReply(text)).toBe(true)
    for (const d of due) expect(getApp().doseLog[d.key]?.status).toBe('taken')
  })

  it.each(['Nashta kar liya', 'khana kha liya', 'नाश्ता कर लिया'])('H4 "%s" during a reminder is not a dose', async (text) => {
    const due = openReminder()
    expect(await handleReminderReply(text)).toBe(false)
    for (const d of due) expect(getApp().doseLog[d.key]).toBeUndefined()
  })
})
