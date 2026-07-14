import 'dotenv/config';

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export const config = {
  // Socket Mode needs no inbound port, but the container platform health-probes one.
  port: Number(process.env.PORT || 8080),

  slackBotToken: req('SLACK_BOT_TOKEN'),
  slackAppToken: req('SLACK_APP_TOKEN'),

  anthropicApiKey: req('ANTHROPIC_API_KEY'),
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6',

  teamChannelId: req('SOCIAL_TEAM_CHANNEL_ID'),
  teamUserIds: req('SOCIAL_TEAM_USER_IDS')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  // Optional: mirror each request to an external log/archive by POSTing to a
  // webhook (e.g. a spreadsheet automation, a database endpoint, or an internal
  // service). Both must be set to enable; otherwise the bot just skips the write
  // (the Slack thread stays the system of record either way).
  logWebhookUrl: process.env.LOG_WEBHOOK_URL || '',
  logWebhookSecret: process.env.LOG_WEBHOOK_SECRET || '',
};
