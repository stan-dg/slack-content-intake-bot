import { config } from './config.js';

// Optional append-only mirror of each intake request to an external log/archive.
// We POST the row to a webhook you configure (LOG_WEBHOOK_URL) — e.g. a
// spreadsheet automation, a database endpoint, or an internal service. The Slack
// thread remains the system of record; this is a convenience mirror, so a failed
// write must never break the intake flow.

export interface LogRow {
  date: string;        // ISO date (YYYY-MM-DD)
  requestCode: string; // e.g. SOC-20260101-A1B2
  requestor: string;   // display name or Slack mention
  contentType: string; // Blog | Social media | Both
  goal: string;
  audience: string;
  tags: string;        // who to tag / mention
  urgency: string;     // requested delivery timeline
  story: string;       // the key message to land
  links: string;       // links / materials
  summary: string;     // the AI recap
  draft: string;       // the generated copy
}

// Fire-and-forget. Resolves to true on a logged row, false if skipped/failed.
export async function logRequest(row: LogRow): Promise<boolean> {
  if (!config.logWebhookUrl || !config.logWebhookSecret) return false; // not configured

  try {
    const res = await fetch(config.logWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: config.logWebhookSecret, ...row }),
      // Serverless log targets can be slow on cold start; don't hang the handler.
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error('Log webhook failed:', res.status, await res.text().catch(() => ''));
      return false;
    }
    return true;
  } catch (err) {
    console.error('Log webhook error:', err instanceof Error ? err.message : String(err));
    return false;
  }
}
