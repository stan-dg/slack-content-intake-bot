import { config } from './config.js';

export const REQUEST_CALLBACK = 'social_request_modal';
export const UPDATE_CALLBACK = 'social_update_modal';
export const SEND_UPDATE_ACTION = 'send_update';
export const OPEN_MODAL_ACTION = 'open_request_modal';

export interface UpdateMeta {
  requestId: string;
  submitterId: string;
  channelId: string;
  messageTs: string;
}

export interface RequestData {
  requestId: string;
  name: string;
  type: string; // Blog | Social media | Both — blog and social
  audience: string;
  urgency: string; // the requested delivery timeline
  context: string;
  story: string; // the key message to land
  goal: string;
  tags: string;
  repost: string; // reposting/amplifying an existing story (+ links)
  reason: string; // reason for the requested timeline
  materials: string;
  fileCount: number;
  draftEngine: 'social' | 'blog' | 'both' | 'skipped';
  submitterId: string;
  summary?: string; // AI recap shown to/confirmed by the requester; kept on the card
}

const simpleOption = (t: string) => ({ text: { type: 'plain_text', text: t }, value: t });

/** The intake form. The submitter's name is pulled from the Slack profile, not asked. */
export function buildRequestModal(): any {
  return {
    type: 'modal',
    callback_id: REQUEST_CALLBACK,
    title: { type: 'plain_text', text: 'Content request' },
    submit: { type: 'plain_text', text: 'Submit' },
    close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            '⚠️ *Suggestion form — not an order form.* Tell us your story so we can come back on *whether and when* posting fits the strategy. The more you give us (details, assets, who to tag), the more we can do with full context.\n\n' +
            "After you submit, we'll confirm we got it right, then draft a directional starting point (humans review + finalize) and come back to you with a suggested timeline.",
        },
      },
      { type: 'divider' },
      {
        type: 'input', block_id: 'type',
        label: { type: 'plain_text', text: 'What do you need?' },
        element: {
          type: 'static_select', action_id: 'type',
          options: ['Blog', 'Social media', 'Both — blog and social'].map(simpleOption),
        },
      },
      {
        type: 'input', block_id: 'story',
        label: { type: 'plain_text', text: 'What’s the key message you want to land?' },
        hint: { type: 'plain_text', text: 'The one thing you want people to take away.' },
        element: { type: 'plain_text_input', action_id: 'story', multiline: true },
      },
      {
        type: 'input', block_id: 'repost', optional: true,
        label: { type: 'plain_text', text: 'Are you reposting / amplifying an existing story?' },
        hint: { type: 'plain_text', text: 'Share links if relevant (e.g. an existing post, article, or announcement to amplify)' },
        element: { type: 'plain_text_input', action_id: 'repost', multiline: true },
      },
      {
        type: 'input', block_id: 'goal',
        label: { type: 'plain_text', text: 'What are you trying to achieve?' },
        hint: { type: 'plain_text', text: 'Be specific — e.g. product education, boost webinar registrations, drive API sign-ups' },
        element: { type: 'plain_text_input', action_id: 'goal', multiline: true },
      },
      {
        type: 'input', block_id: 'audience',
        label: { type: 'plain_text', text: 'Which audience are you aiming to engage?' },
        element: {
          type: 'plain_text_input', action_id: 'audience',
          placeholder: { type: 'plain_text', text: 'e.g. RevOps leads at Series B startups, sales managers, people-analytics teams' },
        },
      },
      {
        type: 'input', block_id: 'tags', optional: true,
        label: { type: 'plain_text', text: 'Who to tag in the post?' },
        hint: { type: 'plain_text', text: 'Specific people or companies to @-mention or name (e.g. a partner, a customer, a spokesperson)' },
        element: { type: 'plain_text_input', action_id: 'tags' },
      },
      {
        type: 'input', block_id: 'urgency',
        label: { type: 'plain_text', text: 'Requested delivery timeline' },
        hint: { type: 'plain_text', text: 'We need to understand how pressing it is — we’ll come back to you with a suggested timeline.' },
        element: {
          type: 'static_select', action_id: 'urgency',
          options: ['🔴 Urgent — next 72 hours', '🟡 Within 7 working days', '🟢 Within 14 working days'].map(simpleOption),
        },
      },
      {
        type: 'input', block_id: 'reason', optional: true,
        label: { type: 'plain_text', text: 'Reason for requested timeline' },
        hint: { type: 'plain_text', text: 'Essential for Urgent requests — e.g. an event date, launch, or external deadline.' },
        element: { type: 'plain_text_input', action_id: 'reason', multiline: true },
      },
      {
        type: 'input', block_id: 'context',
        label: { type: 'plain_text', text: 'Campaign or context' },
        hint: { type: 'plain_text', text: 'Give us the full picture so we place this right. Event? Add location, date & time, and speaker(s). Launch? What is launching and when. Webinar? Date, topic, registration link. Plus any campaign name, deadline, or background — the more you give, the better we can do.' },
        element: { type: 'plain_text_input', action_id: 'context', multiline: true },
      },
      {
        type: 'input', block_id: 'materials',
        label: { type: 'plain_text', text: 'Links or materials' },
        hint: { type: 'plain_text', text: 'Paste links to anything useful: briefs, landing pages, decks, docs, data & stats, brand assets, reference posts, images. The more you share, the stronger the draft.' },
        element: { type: 'plain_text_input', action_id: 'materials', multiline: true },
      },
      {
        type: 'input', block_id: 'files', optional: true,
        label: { type: 'plain_text', text: 'Upload files' },
        hint: { type: 'plain_text', text: 'Attach anything visual or supporting: images, logos, screenshots, decks, one-pagers, brand assets, PDFs.' },
        element: { type: 'file_input', action_id: 'files', max_files: 10 },
      },
    ],
  };
}

export function buildUpdateModal(meta: UpdateMeta): any {
  return {
    type: 'modal',
    callback_id: UPDATE_CALLBACK,
    private_metadata: JSON.stringify(meta),
    title: { type: 'plain_text', text: `Update ${meta.requestId}` },
    submit: { type: 'plain_text', text: 'Send' },
    close: { type: 'plain_text', text: 'Cancel' },
    blocks: [
      {
        type: 'input', block_id: 'timeline',
        label: { type: 'plain_text', text: 'Timeline / feedback for the requester' },
        element: {
          type: 'plain_text_input', action_id: 'timeline', multiline: true,
          placeholder: { type: 'plain_text', text: "e.g. We'll have a first draft by Thursday." },
        },
      },
    ],
  };
}

// Short preview shown on the card — long fields get a one-glance teaser, the full
// text lives in the thread (see buildDetailsText) so the card stays compact.
const previewText = (s: string, max = 320): string => {
  const t = (s || '').trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
};

// The ticket card: a compact, scannable header + key facts + a short summary
// teaser. The full brief (story, summary, context, materials, etc.) is posted as
// a thread reply by the app so the card never grows into a wall of text.
export function buildChannelMessage(d: RequestData): any[] {
  const team = config.teamUserIds.map((id) => `<@${id}>`).join(' ');

  const blocks: any[] = [
    { type: 'header', text: { type: 'plain_text', text: `🆕 New ${d.type} Request — ${d.requestId}`, emoji: true } },
    { type: 'section', text: { type: 'mrkdwn', text: `${team} — new request from <@${d.submitterId}>` } },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: `*Requestor*\n${d.name || `<@${d.submitterId}>`}` },
        { type: 'mrkdwn', text: `*Audience*\n${previewText(d.audience, 120) || '—'}` },
        { type: 'mrkdwn', text: `*Type*\n${d.type || '—'}` },
        { type: 'mrkdwn', text: `*Requested timeline*\n${d.urgency || '—'}` },
      ],
    },
  ];

  // One short teaser — prefer the confirmed summary, fall back to the key message.
  const teaser = previewText(d.summary || d.story);
  if (teaser) blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `*📋 Summary*\n${teaser}` } });

  if (d.fileCount > 0) blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `📎 ${d.fileCount} file${d.fileCount === 1 ? '' : 's'} attached in thread 👇` }] });

  blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `🧵 Full brief & details in thread 👇   ·   🤖 AI draft — directional, in thread 👇` }] });
  blocks.push({
    type: 'actions',
    elements: [
      {
        type: 'button', style: 'primary',
        text: { type: 'plain_text', text: '✏️ Send update' },
        action_id: SEND_UPDATE_ACTION,
        value: JSON.stringify({ requestId: d.requestId, submitterId: d.submitterId }),
      },
    ],
  });

  return blocks;
}

// The full brief, posted as a thread reply under the card. Returns one markdown
// string; the app chunks it across messages so even a very long brief posts
// cleanly without bloating the visible ticket.
export function buildDetailsText(d: RequestData): string {
  const parts: string[] = [`*📋 Full brief — ${d.requestId}*`];
  const add = (label: string, val?: string) => {
    const v = (val || '').trim();
    if (v) parts.push(`*${label}*\n${v}`);
  };
  add('Key message', d.story);
  add('What they want to achieve', d.goal);
  add('Audience', d.audience);
  add('Who to tag', d.tags);
  add('Reposting / amplifying', d.repost);
  add('Requested timeline', d.urgency);
  add('Reason for timeline', d.reason);
  add('Campaign / context', d.context);
  add('Links / materials', d.materials);
  add('Summary (confirmed)', d.summary);
  return parts.join('\n\n');
}
