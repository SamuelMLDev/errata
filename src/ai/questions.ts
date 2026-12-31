// Static wording is shared by the browser and route. The visitor supplies IDs only.
export const questions = {
  fair: ['Does a known difference between comparison groups remain unaddressed?', 'The groups may have differed from the start.', 'That difference could explain the result.'],
  control: ['Does the experiment explicitly lack a necessary control?', 'A comparison may be missing.', 'It is hard to separate the change from what would have happened anyway.'],
  cause: ['Do the authors say that one thing causes, improves, reduces or prevents another, although this study only observed people and did not assign them at random?', 'A link is described as a cause.', 'Another difference may explain the link.'],
  scope: ['Is the conclusion about a wider group than the one studied, such as all patients, other countries or other ages?', 'The claim may reach beyond the group studied.', 'A result in this group may not apply to others.'],
  null: ['Do the authors conclude that there is no effect or no difference because a result was not statistically significant?', 'An uncertain result is described as no effect.', 'A small study can miss a meaningful difference.'],
  secondary: ['Does the main conclusion rest on a secondary outcome or a subgroup, and not on the main outcome?', 'A side result seems to take the place of the main one.', 'Readers may give this result more weight than planned.'],
  contrast: ['Do the authors say an effect exists in one group but not in another because only one of the two results was significant?', 'Two results may need a direct comparison.', 'One clear result and one uncertain result can be close together.'],
  multiple: ['Were many outcomes or comparisons tested, with no mention of any correction for that?', 'Several tests share one cut-off.', 'With more tests, one can pass by chance.'],
  excluded: ['Were exclusions chosen after inspecting outcomes?', 'Some exclusions may have been decided after the results were known.', 'Which observations are included can change the answer.'],
  switched: ['Does the paper document an unplanned change to the primary outcome or analysis?', 'The main analysis may have changed.', 'A change in what was measured can change the conclusion.'],
  repeats: ['Were repeated observations from one person, animal or dish counted as independent?', 'Some observations may be counted as separate when they are linked.', 'Related measurements can make the result look more precise.'],
  confound: ['Does the study identify an outside cause without accounting for it?', 'Another cause may explain the result.', 'A difference outside the study could affect both groups.'],
  reported: ['Does the paper report every outcome named in the methods? A no requires an explicit omission.', 'A planned outcome may have been left out.', 'The missing result could change the overall picture.'],
  unsupported: ['Does a conclusion here go against, or further than, a result given in these sentences?', 'The discussion and results may differ.', 'The claim could go further than the comparison shows.']
} as const
export type Topic = keyof typeof questions
export const topics=Object.keys(questions) as Topic[]
export const knownProblems = ['block','p','share','interval','interval-p','effect','people','many','design','freedom','grim','spread','repeat','difference','total','agreement','caption','pointer','threshold','table-text','joint','whole-percent','test-df','combined','group-p','bounds','diagnostic','median','se','mean-ci','claim-cause_from_link','claim-no_effect_from_non_significant','claim-wider_than_sample','claim-stronger_than_result','claim-secondary_as_main','claim-no_direct_comparison','claim-not_in_results', ...topics.map(t=>'deep-'+t)]
