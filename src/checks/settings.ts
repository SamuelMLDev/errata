// Papers, flags, confirmed. A null count means that adjudication is outstanding.
const rule = (on = true, papers = 0, flags = 0, confirmed: number | null = null) => ({ on, papers, flags, confirmed })
export const rules: Record<string,ReturnType<typeof rule>> = {
  p:rule(), 'inferred-share':rule(false), share:rule(), freedom:rule(), interval:rule(), 'interval-p':rule(), effect:rule(), total:rule(),
  difference:rule(), grim:rule(), spread:rule(), people:rule(), repeat:rule(), many:rule(),
  block:rule(), agreement:rule(), threshold:rule(), pointer:rule(false), 'table-text':rule(), caption:rule(),
  bounds:rule(), median:rule(), diagnostic:rule(), joint:rule(), se:rule(), 'mean-ci':rule(),
  'whole-percent':rule(), 'test-df':rule(), combined:rule(), 'group-p':rule(),
  retraction:rule(), plan:rule(), design:rule(), 'claim-cause_from_link':rule(), 'claim-no_effect_from_non_significant':rule(),
  'claim-wider_than_sample':rule(), 'claim-stronger_than_result':rule(), 'claim-secondary_as_main':rule(),
  'claim-no_direct_comparison':rule(), 'claim-not_in_results':rule(),
  'm-funding':rule(), 'm-conflicts':rule(), 'm-data':rule(), 'm-ethics':rule(), 'm-registration':rule(), 'm-size':rule(),
  deep:rule(), panels:rule(false,62,1,0), chart:rule(), letters:rule()
}
