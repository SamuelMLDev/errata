import { DEEP } from '../config'
import { topics } from '../ai/questions'

// Papers, flags, confirmed. Null means the result has not been established.
// Counts are report items before the final switches and rounding guard.
// See TESTING.md for the cohorts, limitations and separate search for omissions.
const rule = (on = true, papers = 0, flags: number | null = null, confirmed: number | null = null) => ({ on, papers, flags, confirmed })
const local = (n=0) => rule(true,831,n,n)
export const rules: Record<string,ReturnType<typeof rule>> = {
  p:rule(true,831,3,3), 'inferred-share':rule(false), share:rule(true,831,36,34),
  freedom:local(), interval:local(9), 'interval-p':local(), effect:local(1), total:local(2),
  difference:local(), grim:local(), spread:local(), people:local(), repeat:local(2), many:rule(true,30),
  block:local(1), agreement:local(1), threshold:local(1), pointer:rule(false,312,19),
  'table-text':local(2), 'table-value':rule(false,1325,6,0), caption:local(1), bounds:local(2), median:local(), diagnostic:local(),
  joint:local(), se:local(), 'mean-ci':local(), 'whole-percent':local(2),
  'test-df':local(), combined:local(), 'group-p':local(),
  retraction:rule(true,15,15,15), plan:rule(), design:rule(true,30),
  'claim-cause_from_link':rule(true,30), 'claim-no_effect_from_non_significant':rule(true,30),
  'claim-wider_than_sample':rule(true,30), 'claim-stronger_than_result':rule(true,30),
  'claim-secondary_as_main':rule(true,30), 'claim-no_direct_comparison':rule(true,30),
  'claim-not_in_results':rule(true,30),
  'm-funding':rule(true,831,41,41), 'm-conflicts':rule(true,831,26,25),
  'm-data':rule(true,831,45,45), 'm-ethics':local(1),
  'm-registration':rule(false,831,5), 'm-size':rule(false,831,3),
  deep:rule(DEEP,11,4,1), panels:rule(false,62,1,0), chart:rule(true,62,0,0), letters:rule(true,62,0,0),
  ...Object.fromEntries(topics.map(t=>['deep-'+t,rule()])),
  ...Object.fromEntries(['assigned','hidden','blind','itt','control','causes','conditions','start'].map(t=>['q-'+t,rule(true,30)]))
}
