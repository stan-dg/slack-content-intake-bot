// Northstar audience personas — used as INTERNAL reference only. The intake form
// asks for audience as free text; if that text matches a known persona we enrich
// the draft prompt with that persona's needs/pains/angle.
//
// Northstar is a FICTIONAL company (meeting-intelligence + workforce-analytics
// SaaS) used for this portfolio demo. Replace these personas with your own ICP.

export interface Persona {
  key: string;
  title: string;
  needs: string;
  pains: string;
  angle: string;
  match: RegExp;
}

const PERSONAS: Persona[] = [
  {
    key: 'revops_lead',
    title: 'RevOps Lead',
    needs: 'A single source of truth on pipeline, clean handoffs between sales and CS, forecast accuracy leadership can trust.',
    pains: 'Reps forget to log calls, CRM data rots, forecasts slip, tool sprawl across the go-to-market stack.',
    angle: 'Automatic capture from meetings, forecast confidence, less manual CRM hygiene, one connected go-to-market system.',
    match: /revops|rev ops|revenue operations|sales operations|sales ops|go.?to.?market ops/i,
  },
  {
    key: 'sales_manager',
    title: 'Sales Manager',
    needs: 'Coach reps at scale, spot at-risk deals early, ramp new hires fast on what "good" sounds like.',
    pains: 'Can\'t sit in on every call, deal reviews rely on rep memory, coaching is anecdotal, ramp is slow.',
    angle: 'Call intelligence, deal-risk signals, repeatable coaching, faster onboarding from real conversations.',
    match: /sales manager|sales leader|head of sales|account executive|\bae\b|sales rep|quota/i,
  },
  {
    key: 'cs_lead',
    title: 'Customer Success Lead',
    needs: 'Reduce churn, see account health across the book, hand renewals to the right person at the right time.',
    pains: 'Churn surprises, health scores that lag reality, context lost between sales and CS, reactive firefighting.',
    angle: 'Early churn signals, shared account context, proactive renewals, health that reflects real conversations.',
    match: /customer success|\bcs\b|account manager|renewal|churn|retention/i,
  },
  {
    key: 'people_analytics',
    title: 'People / HR Analytics Lead',
    needs: 'Understand how the org actually works, spot burnout and collaboration gaps, back people decisions with data.',
    pains: 'Survey fatigue, lagging engagement data, no visibility into real collaboration patterns, privacy scrutiny.',
    angle: 'Real collaboration signals, early burnout indicators, privacy-first analytics, evidence for people decisions.',
    match: /people analytics|hr analytics|\bhr\b|people ops|chief people|workforce|talent|employee experience/i,
  },
  {
    key: 'it_admin',
    title: 'IT / Security Admin',
    needs: 'Roll out tools safely, control access and data residency, keep spend in line with usage.',
    pains: 'Shadow IT, security review backlog, seat sprawl, procurement delays, integration risk.',
    angle: 'Enterprise readiness, SSO/SCIM, data governance and residency, easy seat management, ROI reporting.',
    match: /\bit\b|security|admin|infosec|compliance|procurement|it architect|seat allocation|data residency/i,
  },
  {
    key: 'knowledge_worker',
    title: 'Knowledge Worker',
    needs: 'Spend less time in and after meetings, remember commitments, stay in sync across time zones.',
    pains: 'Meeting overload, note-taking tax, dropped action items, context scattered across tools.',
    angle: 'Automatic notes and action items, less busywork, staying in sync, fits the tools they already use.',
    match: /knowledge worker|individual contributor|\bic\b|manager|project manager|team lead|engineer|designer/i,
  },
  {
    key: 'buyer',
    title: 'Buyer / enterprise decision-maker',
    needs: 'Pick tools that deliver ROI and fit the org; justify the spend.',
    pains: 'Risk of the wrong tool, proving value, security/compliance scrutiny.',
    angle: 'Business outcomes, security and compliance, ROI, enterprise readiness.',
    match: /buyer|enterprise buyer|decision.?maker|procurement lead|\bvp\b|\bcxo\b|\bcio\b|\bcro\b|\bcmo\b|\bceo\b/i,
  },
];

export function matchPersona(text: string): Persona | null {
  if (!text) return null;
  return PERSONAS.find((p) => p.match.test(text)) || null;
}

/** Builds an audience context block from the requester's free-text answer. */
export function audienceContext(freeText: string): string {
  const t = (freeText || '').trim();
  const base = `AUDIENCE (as described by the requester): ${t || 'general Northstar ICP — go-to-market and people teams trying to do more with less busywork'}.`;
  const p = matchPersona(t);
  if (!p) return `${base} Write so this reader sees their own situation; speak to their problem, not Northstar.`;
  return [
    base,
    `This maps to our "${p.title}" persona. They need: ${p.needs} Their pains: ${p.pains} Emphasise: ${p.angle}`,
  ].join('\n');
}
