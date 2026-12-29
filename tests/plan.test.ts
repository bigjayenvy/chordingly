import { expect, it } from 'vitest'
import { addMonths, isPaid, planOf, reminder, type Paid } from '../src/premium/plan'
import { planText } from '../src/ui/Subscribe'

const at = (day: string) => Date.parse(`${day}T10:00:00Z`)
const start = at('2027-01-01')
const paid = (by: Partial<Paid> = {}): Paid => ({ id: 'I-1', again: false, active: true, start, ...by })

it('counts months, also to shorter ones', () => {
  expect(addMonths(at('2027-01-31'), 1)).toBe(at('2027-02-28'))
  expect(addMonths(at('2027-08-31'), 6)).toBe(at('2028-02-29'))
  expect(addMonths(at('2027-11-15'), 2)).toBe(at('2028-01-15'))
})

it('goes from the trial to the lower price, and then the usual one', () => {
  const rises = at('2027-07-08')
  expect(planOf(paid({ next: at('2027-01-08') }), at('2027-01-03'))).toEqual({ state: 'trial', until: at('2027-01-08'), rises })
  expect(planOf(paid({ next: at('2027-03-08') }), at('2027-02-20'))).toEqual({ state: 'first', until: at('2027-03-08'), rises })
  expect(planOf(paid({ next: at('2027-08-08') }), at('2027-07-20'))).toEqual({ state: 'full', until: at('2027-08-08') })
  expect(planOf(paid({ again: true, next: at('2027-02-01') }), at('2027-01-03'))).toEqual({ state: 'full', until: at('2027-02-01') })
})

it('keeps what was paid for after cancelling, and nothing more', () => {
  const inTrial = paid({ active: false })
  expect(isPaid(inTrial, at('2027-01-07'))).toBe(true)
  expect(isPaid(inTrial, at('2027-01-09'))).toBe(false)
  const later = paid({ active: false, paid: at('2027-03-08') })
  expect(planOf(later, at('2027-03-20'))).toEqual({ state: 'ending', until: at('2027-04-08') })
  expect(planOf(later, at('2027-04-09')).state).toBe('stopped')
  expect(isPaid(undefined, start)).toBe(false)
  // Someone who came back gets no new trial by cancelling at once.
  expect(isPaid(paid({ again: true, active: false }), at('2027-01-02'))).toBe(false)
})

it('reminds people before they pay for the first time, or more', () => {
  const on = (day: string, by: Partial<Paid> = {}) => reminder(planOf(paid(by), at(day)), at(day))
  expect(['2027-01-02', '2027-01-06', '2027-01-09', '2027-06-20', '2027-06-28', '2027-07-09'].map((day) => on(day))).toEqual([
    undefined, 'trial', undefined, undefined, 'rises', undefined,
  ])
  expect(on('2027-01-06', { active: false })).toBeUndefined()
})

it('says every price that is still to come', () => {
  expect(planText(planOf(paid({ next: at('2027-01-08') }), at('2027-01-03')))).toMatch(/US\$5 a month for 6 months, and then US\$15/)
  expect(planText(planOf(paid({ next: at('2027-03-08') }), at('2027-02-20')))).toMatch(/US\$5 a month until .*2027, and US\$15/)
})
