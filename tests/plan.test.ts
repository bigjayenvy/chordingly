import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { addMonths, canPayNow, paidUntil, planOf, reminder, type Payment } from '../src/premium/plan'
import { CHARGE_FROM, isFreeOn } from '../src/premium/limits'
import { chargeText, planText } from '../src/ui/Subscribe'

const at = (day: string) => Date.parse(`${day}T10:00:00Z`)
const paid = (...days: string[]): Payment[] => days.map((day) => ({ id: day, time: at(day), test: false }))

it('counts months, also to shorter ones', () => {
  expect(addMonths(at('2027-01-31'), 1)).toBe(at('2027-02-28'))
  expect(addMonths(at('2027-08-31'), 6)).toBe(at('2028-02-29'))
  expect(addMonths(at('2027-11-15'), 2)).toBe(at('2028-01-15'))
})

it('gives a month for each payment, and loses no days when someone pays early', () => {
  expect(paidUntil([])).toBeUndefined()
  expect(paidUntil(paid('2027-01-05'))).toBe(at('2027-02-05'))
  expect(paidUntil(paid('2027-02-01', '2027-01-05'))).toBe(at('2027-03-05'))
  // After a break, the month starts on the day of paying.
  expect(paidUntil(paid('2027-01-05', '2027-05-10'))).toBe(at('2027-06-10'))
})

it('ends by itself', () => {
  expect(planOf([], at('2027-01-05'))).toBeUndefined()
  expect(planOf(paid('2027-01-05'), at('2027-02-04'))).toEqual({ state: 'paid', until: at('2027-02-05') })
  expect(planOf(paid('2027-01-05'), at('2027-02-05'))).toEqual({ state: 'stopped', until: at('2027-02-05') })
})

it('lets people pay again in the last week, and reminds them around the end', () => {
  const plan = (day: string) => planOf(paid('2027-01-05'), at(day))
  expect(canPayNow(undefined, 0)).toBe(true)
  expect(['2027-01-06', '2027-01-30', '2027-03-01'].map((day) => canPayNow(plan(day), at(day)))).toEqual([false, true, true])
  expect(['2027-01-20', '2027-02-03', '2027-02-06', '2027-02-20'].map((day) => reminder(plan(day), at(day)))).toEqual([undefined, 'ends', 'ended', undefined])
})

it('says that nothing renews, and what will change before it does', () => {
  expect(planText(planOf(paid('2027-01-05'), at('2027-01-06'))!)).toMatch(/until .*2027.*won't be charged again/)
  expect(chargeText('2027-02-01')).toMatch(/^From .*February.*2027|^From February/)
  expect(chargeText('2027-02-01')).toContain('US$9 a month')
})

it('stops being free on the day that the terms name', () => {
  const free = (day: string) => isFreeOn(Date.parse(day), '2027-05-01')
  expect([free('2027-04-30T23:59:00Z'), free('2027-05-01T12:00:00Z')]).toEqual([true, false])
  expect(isFreeOn(Date.parse('2099-01-01'), '')).toBe(true)
  const terms = readFileSync('legal/terms.md', 'utf8')
  if (!CHARGE_FROM) return expect(terms).toContain('It is free for everyone right now.')
  const [year, month, day] = CHARGE_FROM.split('-').map(Number) as [number, number, number]
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  expect(terms).toContain(`until ${day} ${months[month - 1]} ${year}`)
})
