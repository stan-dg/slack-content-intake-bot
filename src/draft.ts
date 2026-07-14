import Anthropic from '@anthropic-ai/sdk';
import { config } from './config.js';
// The social engine's grounded system prompt lives under ./hooklab (strategy +
// top-post patterns + slop-strip). Named for the "hook lab" idea, not any vendor.
import { SOCIAL_SYSTEM_PROMPT, resolveRefs } from './hooklab/systemPrompt.js';
import { blogSystemPrompt } from './brand.js';
import { audienceContext } from './personas.js';

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

// Matches the form's "What do you need?" options. "Both" is detected by prefix
// so an em-dash/spacing tweak in the label can't silently break drafting.
export type ContentType = 'Blog' | 'Social media' | string;

export interface DraftInput {
  contentType: ContentType;
  story: string;
  goal: string;
  audience: string;
  tags: string;
  repost: string;
  context: string;
  materials: string;
}

export interface DraftResult {
  teamText: string;   // full draft posted in the team thread (depends on type)
  engine: 'social' | 'blog' | 'both' | 'skipped';
  suggestion: string; // single best-hook social variation, shown to the requester
}

function textOf(resp: Anthropic.Message): string {
  return resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

// Restate the request back to the requester as a plain recap they can verify or
// correct. Posted alongside the ticket so misunderstandings surface immediately.
const SUMMARY_SYSTEM =
  'You restate a content request back to the requester to confirm you understood it. ' +
  'In 2–4 short sentences, plainly summarize what they are asking for: the content type, ' +
  'the key message they want to land, what they want to achieve (the objective), the target ' +
  'audience, who to tag/mention if given, whether they are amplifying an existing story, and ' +
  'the requested timeline (with the reason if they gave one). Write in second person ' +
  '("You\'d like us to…"). No preamble, no headings, no bullet labels, no marketing fluff — ' +
  'just a clear recap they can quickly verify or correct.';

export async function summarizeRequest(input: {
  contentType: string; story: string; goal: string; audience: string; tags: string; repost: string; urgency: string; reason: string; context: string; materials: string;
}): Promise<string> {
  const userPrompt = [
    `Content type: ${input.contentType}`,
    `Key message to land: ${input.story.trim()}`,
    input.goal ? `Goal / objective: ${input.goal}` : '',
    `Audience: ${input.audience}`,
    input.tags ? `Who to tag / mention: ${input.tags}` : '',
    input.repost ? `Reposting / amplifying an existing story: ${input.repost}` : '',
    input.urgency ? `Requested timeline: ${input.urgency}` : '',
    input.reason ? `Reason for the timeline: ${input.reason}` : '',
    input.context ? `Campaign / context: ${input.context}` : '',
    input.materials ? `Links / materials: ${input.materials}` : '',
  ].filter(Boolean).join('\n');

  const resp = await anthropic.messages.create({
    model: config.anthropicModel,
    max_tokens: 400,
    system: [{ type: 'text', text: SUMMARY_SYSTEM }],
    messages: [{ role: 'user', content: userPrompt }],
  });
  return textOf(resp);
}

async function genSocial(input: DraftInput, audience: string): Promise<string> {
  const userPrompt = [
    `Key message to land:\n${input.story.trim()}`,
    input.goal ? `Objective (what this post should achieve — write the post to serve it):\n${input.goal}` : '',
    input.repost ? `Amplifying an existing story (reference / build on this, don't just repeat it):\n${input.repost}` : '',
    input.tags ? `Tag / mention in the post (work these in naturally — people or companies):\n${input.tags}` : '',
    'Target cluster: (use your best inference)',
    'Preferred format: (choose the single best-performing format for this story)',
    [
      'Author notes:',
      audience,
      input.context ? `Context: ${input.context}` : '',
      input.materials ? `Links / materials: ${input.materials}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    '',
    'Produce exactly ONE variation — the single strongest option. Choose the hook ' +
      'scenario you predict will perform best, grounded in the top-performing assets. ' +
      'Follow the output format. Scrub slop during generation.',
  ].filter(Boolean).join('\n\n');

  const resp = await anthropic.messages.create({
    model: config.anthropicModel,
    max_tokens: 2000,
    system: [{ type: 'text', text: SOCIAL_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userPrompt }],
  });
  return resolveRefs(textOf(resp));
}

async function genBlog(input: DraftInput, audience: string): Promise<string> {
  const userPrompt = [
    `Key message to land:\n${input.story.trim()}`,
    input.goal ? `Objective (what this post should achieve — write to serve it):\n${input.goal}` : '',
    input.repost ? `Amplifying an existing story (reference / build on this, don't just repeat it):\n${input.repost}` : '',
    input.tags ? `People / companies to mention or reference:\n${input.tags}` : '',
    input.context ? `Context: ${input.context}` : '',
    input.materials ? `Links / materials: ${input.materials}` : '',
    'Write a first-draft blog post.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const resp = await anthropic.messages.create({
    model: config.anthropicModel,
    max_tokens: 2500,
    system: [{ type: 'text', text: blogSystemPrompt(audience), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userPrompt }],
  });
  return textOf(resp);
}

export async function generateDraft(input: DraftInput): Promise<DraftResult> {
  if (!input.story?.trim()) {
    return { teamText: '[Skipped — no story provided]', engine: 'skipped', suggestion: '' };
  }
  const audience = audienceContext(input.audience);
  const isBoth = input.contentType.startsWith('Both');
  const wantsBlog = isBoth || input.contentType === 'Blog';
  const wantsSocial = isBoth || input.contentType === 'Social media';

  try {
    // Social runs only when the request involves social — blog-only requests get
    // no social suggestion. The single best-hook social variation doubles as the
    // requester's "for consideration" suggestion.
    const [social, blog] = await Promise.all([
      wantsSocial ? genSocial(input, audience) : Promise.resolve(''),
      wantsBlog ? genBlog(input, audience) : Promise.resolve(''),
    ]);

    if (isBoth) {
      const teamText = `📝 *BLOG DRAFT*\n\n${blog}\n\n━━━━━━━━━━\n\n📱 *SOCIAL DRAFT*\n\n${social}`;
      return { teamText, engine: 'both', suggestion: social };
    }
    if (wantsBlog) {
      return { teamText: blog, engine: 'blog', suggestion: '' };
    }
    return { teamText: social, engine: 'social', suggestion: social };
  } catch (err) {
    console.error('Draft generation failed:', err);
    return {
      teamText: `[AI draft failed: ${err instanceof Error ? err.message : String(err)}]`,
      engine: 'skipped',
      suggestion: '',
    };
  }
}
