import { expect, test } from 'vitest'
import { doubtful, pair } from '../src/checks/doubt'
const d = (rule: string, what: string, working: string, ...t: string[]) => doubtful(rule, what, working, t)
test('misreadings seen in real papers are dropped', () => {
  expect(d('agreement', '', '', '2.2 Data sources', '3.2 Data sources')).toBe(true)
  expect(d('bounds', 'The correlation is outside its limits.', '', 'positives with clinical and radiological correlation was 159 patients')).toBe(true)
  expect(d('interval', 'The paper gives 2.55, with a range of 13.78 to 23.70.', '', 'b = 18.27, S.E .= 2.55, 95% CI [13.78, 23.70].')).toBe(true)
  expect(d('interval', 'The paper gives 44, with a range of 54 to 76.', '', '(n = 44, 95% CI 54%, 76%)')).toBe(true)
  expect(d('effect', 'The paper gives an effect of 0.26. Its own test gives .45.', '', 'F(1, 78) = 64.19, p < .001, η^2 = 0.26')).toBe(true)
  expect(d('p', 'The paper says p=.60. Its own test gives < .001.', 'Z=226.50 gives p < .001', '(Z=226.50, p=.60)')).toBe(true)
  expect(d('p', 'The paper says p = 0.029. Its own test gives .057.', 't(313) = 1.91 gives p = .057', 't(313) = 1.91, p = 0.029')).toBe(true)
  expect(d('share', 'The paper says 32%. Its own table says 538%.', '3,822 ÷ 711 = 5.38', 'x')).toBe(true)
})
test('real mistakes are kept', () => {
  expect(d('agreement', '', '', 'garden size would need to increase by 500 m', 'garden size would need to increase by 50 m')).toBe(false)
  expect(d('bounds', 'The correlation is outside its limits.', '', 'Pearson r = 1.43')).toBe(false)
  expect(d('interval', 'The paper gives 1.48, with a range of 1.23 to 1.35.', '', '(aOR=1.48, 95%CI 1.23 to 1.35)')).toBe(false)
  expect(d('effect', 'The paper gives an effect of 0.38. Its own test gives .73.', '', 'F (2, 98) = 129.66, ηp^2 = 0.38')).toBe(false)
  expect(d('p', 'The paper says P =.047. Its own test gives .051.', 'F(1, 29) = 4.15 gives p = .051', 'F(1, 29) = 4.15, P =.047')).toBe(false)
  expect(d('share', 'The paper says 80%. Its own count gives 67%.', '30 ÷ 45 = 0.67', '93% (42/45), 89% (40/45), and 80% (30/45)')).toBe(false)
  expect(pair('The paper says p = 0.57. Its own test gives < .001.')).toEqual({ sign: '=', was: .57, now: .001, below: true })
})
