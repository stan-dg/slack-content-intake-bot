import { createServer } from 'node:http';

import { App } from '@slack/bolt';

import { config } from './config.js';
import { generateDraft, summarizeRequest } from './draft.js';
import { logRequest } from './logsink.js';
import {
  buildRequestModal, buildUpdateModal, buildChannelMessage, buildDetailsText,
  REQUEST_CALLBACK, UPDATE_CALLBACK, SEND_UPDATE_ACTION, OPEN_MODAL_ACTION,
  type UpdateMeta,
} from './views.js';

const app = new App({
  token: config.slackBotToken,
  appToken: config.slackAppToken,
  socketMode: true,
});

// --- modal value extractors ---
const sel = (v: any, id: string): string => v.state.values[id]?.[id]?.selected_option?.value || '';
const txt = (v: any, id: string): string => v.state.values[id]?.[id]?.value || '';
const files = (v: any, id: string): any[] => v.state.values[id]?.[id]?.files || [];

// Links in summaries/briefs/drafts would unfurl into big preview cards that bloat
// the channel and threads — suppress unfurling on everything we post.
const NO_UNFURL = { unfurl_links: false, unfurl_media: false };

// Files uploaded via a modal's file_input are private to the app + uploader, so
// a permalink alone won't render for the team. We download each and re-upload it
// into the request thread, where everyone in the channel can open it.
async function reshareFiles(client: any, channel: string, ts: string, uploaded: any[]) {
  for (const f of uploaded) {
    try {
      const res = await fetch(f.url_private_download || f.url_private, {
        headers: { Authorization: `Bearer ${config.slackBotToken}` },
      });
      const buf = Buffer.from(await res.arrayBuffer());
      await client.files.uploadV2({
        channel_id: channel,
        thread_ts: ts,
        file: buf,
        filename: f.name || f.title || 'attachment',
      });
    } catch (err) {
      console.error('File re-share failed:', f?.id, err);
      await client.chat.postMessage({ channel, thread_ts: ts, text: `⚠️ Couldn't attach a file (${f?.name || f?.id}).`, ...NO_UNFURL });
    }
  }
}

// --- request IDs ---
// No spreadsheet to track a running counter. A date + short random suffix is
// unique enough for a human reference; the Slack channel thread is the record.
function newRequestId(): string {
  const d = new Date();
  const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SOC-${day}-${suffix}`;
}

// --- thread posting (long AI / brief text exceeds a single Slack block) ---
const DRAFT_CHUNK = 2800;
function chunk(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += DRAFT_CHUNK) out.push(text.slice(i, i + DRAFT_CHUNK));
  return out;
}

// One scannable line: it's a directional starting point, not the final copy.
function draftHeader(): string {
  return `🤖 *AI draft — directional, not final.*\n`;
}

async function postDraftThread(client: any, channel: string, ts: string, draft: string) {
  if (!draft || draft.startsWith('[')) {
    await client.chat.postMessage({ channel, thread_ts: ts, text: `🤖 ${draft || 'No AI draft generated.'}`, ...NO_UNFURL });
    return;
  }
  const parts = chunk(draft);
  for (let i = 0; i < parts.length; i++) {
    await client.chat.postMessage({
      channel, thread_ts: ts,
      text: (i === 0 ? draftHeader() + '\n' : '') + parts[i],
      ...NO_UNFURL,
    });
  }
}

// Post a long markdown body as one or more thread replies, splitting only when it
// exceeds a single Slack block. Used for the full request brief under the card.
async function postLongThread(client: any, channel: string, ts: string, text: string) {
  for (const part of chunk(text)) {
    await client.chat.postMessage({ channel, thread_ts: ts, text: part, ...NO_UNFURL });
  }
}

// --- entry point 1: @mention -> ephemeral button ---
app.event('app_mention', async ({ event, client }: any) => {
  await client.chat.postEphemeral({
    channel: event.channel,
    user: event.user,
    text: 'Start a content request',
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '👋 *Need a blog or social post?* Tell us the story and the audience — we handle format, channels, and timing.',
        },
      },
      {
        type: 'actions',
        elements: [{
          type: 'button', style: 'primary',
          text: { type: 'plain_text', text: '📝 Start a request' },
          action_id: OPEN_MODAL_ACTION,
        }],
      },
    ],
  });
});

// --- entry point 2: /social slash command ---
app.command('/social', async ({ ack, body, client }: any) => {
  await ack();
  await client.views.open({ trigger_id: body.trigger_id, view: buildRequestModal() });
});

// --- button -> open modal ---
app.action(OPEN_MODAL_ACTION, async ({ ack, body, client }: any) => {
  await ack();
  await client.views.open({ trigger_id: body.trigger_id, view: buildRequestModal() });
});

// URL buttons still deliver an interaction payload that must be acked — the link
// itself opens client-side, so this handler just acknowledges and does nothing.
app.action('open_confirm_link', async ({ ack }: any) => {
  await ack();
});

// --- request submission: generate + post the ticket immediately, no confirm gate ---
// Flow: ack modal → recap + draft (in parallel) → post the ticket card (facts +
// summary, team looped in) → full brief, files, and AI draft in the thread → DM
// the requester that it's recorded and to reply in-thread with any changes.
app.view(REQUEST_CALLBACK, async ({ ack, body, view, client }: any) => {
  await ack(); // close modal fast; heavy work runs after

  const submitterId = body.user.id;
  try {
    const info = await client.users.info({ user: submitterId });
    const name = info.user?.profile?.real_name || info.user?.real_name || '';

    const type = sel(view, 'type');
    const story = txt(view, 'story');
    const repost = txt(view, 'repost');
    const goal = txt(view, 'goal');
    const audience = txt(view, 'audience');
    const tags = txt(view, 'tags');
    const urgency = sel(view, 'urgency');
    const reason = txt(view, 'reason');
    const context = txt(view, 'context');
    const materials = txt(view, 'materials');
    const uploaded = files(view, 'files');
    const requestId = newRequestId();

    // Recap and draft are both needed for the ticket — run them together.
    const [summary, draft] = await Promise.all([
      summarizeRequest({ contentType: type, story, goal, audience, tags, repost, urgency, reason, context, materials }),
      generateDraft({ contentType: type, story, goal, audience, tags, repost, context, materials }),
    ]);
    const { teamText, engine } = draft;

    const data = {
      requestId, name, type, audience, urgency, context, story, goal, tags, repost, reason,
      materials, summary, fileCount: uploaded.length, draftEngine: engine, submitterId,
    };

    // Ticket card (facts + summary teaser) — this loops in the team.
    const posted = await client.chat.postMessage({
      channel: config.teamChannelId,
      text: `🆕 New ${type} Request — ${requestId}`,
      blocks: buildChannelMessage(data),
      ...NO_UNFURL,
    });
    const ts = posted.ts as string;

    // Thread: the full brief, then any uploaded files, then the AI draft.
    await postLongThread(client, config.teamChannelId, ts, buildDetailsText(data));
    if (uploaded.length) await reshareFiles(client, config.teamChannelId, ts, uploaded);
    await postDraftThread(client, config.teamChannelId, ts, teamText);

    // Tell the requester it's recorded and where to talk to us.
    try {
      const { permalink } = await client.chat.getPermalink({
        channel: config.teamChannelId, message_ts: ts,
      });
      await client.chat.postMessage({
        channel: submitterId,
        text: `✅ Your ${type} request ${requestId} has been recorded.`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text:
                `✅ *Your ${type} request ${requestId} has been recorded* — thanks!\n\n` +
                `We've shared it with the team along with an AI starting-point draft. ` +
                `*See a mistake, or want to change or add anything? Just reply in the thread* and we'll pick it up. 🙌`,
            },
          },
          {
            type: 'actions',
            elements: [{
              type: 'button', style: 'primary',
              text: { type: 'plain_text', text: '💬 Open the thread' },
              action_id: 'open_confirm_link',
              url: permalink,
            }],
          },
        ],
        ...NO_UNFURL,
      });
    } catch (err) {
      console.error('Requester recorded-DM failed:', err);
    }

    // Best-effort mirror to the external log webhook (no-op unless configured).
    await logRequest({
      date: new Date().toISOString().slice(0, 10),
      requestCode: requestId,
      requestor: name || `<@${submitterId}>`,
      contentType: type,
      goal,
      audience,
      tags,
      urgency,
      story,
      links: materials,
      summary,
      draft: teamText,
    });
  } catch (err) {
    console.error('Submission processing failed:', err);
    await client.chat.postMessage({
      channel: submitterId,
      text: '⚠️ Something went wrong processing your request. Please ping the social team directly.',
      ...NO_UNFURL,
    });
  }
});

// --- "Send update" button -> open update modal ---
app.action(SEND_UPDATE_ACTION, async ({ ack, body, client, action }: any) => {
  await ack();
  const v = JSON.parse(action.value);
  const meta: UpdateMeta = {
    requestId: v.requestId,
    submitterId: v.submitterId,
    channelId: body.channel?.id || body.container?.channel_id,
    messageTs: body.message?.ts || body.container?.message_ts,
  };
  await client.views.open({ trigger_id: body.trigger_id, view: buildUpdateModal(meta) });
});

// --- update submission -> DM + thread confirm ---
app.view(UPDATE_CALLBACK, async ({ ack, body, view, client }: any) => {
  await ack();
  const meta: UpdateMeta = JSON.parse(view.private_metadata);
  const timeline = txt(view, 'timeline');
  const fromUser = body.user.id;

  try {
    await client.chat.postMessage({
      channel: meta.submitterId,
      text:
        `📣 Update on your request *${meta.requestId}* from <@${fromUser}>:\n\n` +
        `> ${timeline.split('\n').join('\n> ')}`,
      ...NO_UNFURL,
    });

    if (meta.channelId && meta.messageTs) {
      await client.chat.postMessage({
        channel: meta.channelId,
        thread_ts: meta.messageTs,
        text: `✅ <@${fromUser}> sent an update to <@${meta.submitterId}> (via DM):\n> ${timeline}`,
        ...NO_UNFURL,
      });
    }
  } catch (err) {
    console.error('Update delivery failed:', err);
  }
});

// Health endpoint for container-platform liveness/readiness probes. Socket Mode
// itself opens an outbound WebSocket and binds no inbound port.
function startHealthServer() {
  createServer((req, res) => {
    if (req.url === '/healthz' || req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('ok');
    } else {
      res.writeHead(404);
      res.end();
    }
  }).listen(config.port, () => console.log(`🩺 Health server on :${config.port}`));
}

(async () => {
  startHealthServer();
  await app.start();
  console.log('⚡️ Social intake bot running (Socket Mode)');
})();
