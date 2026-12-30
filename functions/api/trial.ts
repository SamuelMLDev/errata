import { json, polite, type Env } from './env'
type Any = Record<string, any>
export async function trial(url: URL, env: Env): Promise<Response> {
  const id = url.searchParams.get('id') ?? ''; if (!/^NCT\d{8}$/.test(id)) return json({ error: 'shape' }, 400)
  const r = await polite(`https://clinicaltrials.gov/api/v2/studies/${id}`, env); if (r.status === 404) return json({ found: false }); if (!r.ok) return json({ error: 'unavailable' }, 502)
  const s = ((await r.json()) as Any).protocolSection ?? {}, st = s.statusModule ?? {}, cut = (x: unknown, n = 400) => String(x ?? '').slice(0, n)
  return json({ found: true, id, title: cut(s.identificationModule?.briefTitle), start: cut(st.startDateStruct?.date, 12), registered: cut(st.studyFirstSubmitDate ?? st.studyFirstPostDateStruct?.date, 12), updated: cut(st.lastUpdatePostDateStruct?.date, 12), people: Number(s.designModule?.enrollmentInfo?.count) || null, peopleType: cut(s.designModule?.enrollmentInfo?.type, 12), allocation: cut(s.designModule?.designInfo?.allocation, 24),
    primary: (s.outcomesModule?.primaryOutcomes ?? []).slice(0, 8).map((o: Any) => ({ measure: cut(o.measure), time: cut(o.timeFrame, 200) })), secondary: (s.outcomesModule?.secondaryOutcomes ?? []).slice(0, 30).map((o: Any) => ({ measure: cut(o.measure, 200) })), arms: (s.armsInterventionsModule?.armGroups ?? []).slice(0, 10).map((a: Any) => cut(a.label, 120)) }, 200, { 'cache-control': 'public, max-age=86400' })
}
