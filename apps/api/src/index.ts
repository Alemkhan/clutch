import { registerGroupChallengeRoutes } from './groupChallenges/routes';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import { releaseExpiredRematchInvites } from './notifications/expiry';
import { registerAccountRoutes } from './account/deleteAccount';
import { registerSettingsRoutes } from './settings/settings';
import { registerClanRoutes, settleClanWeeks } from './clans/clans';
import { registerClanShareRoutes } from './clans/clanShare';
import { registerAuthRoutes } from './auth/auth';
import { registerLastStandRoutes } from './lastStand/lastStand';
import { registerRematchRoutes } from './rematch/rematch';
import { registerMyRunsRoutes } from './myRuns/myRuns';
import { registerSoloRunRoutes } from './solo/soloRuns';
import { registerTrainingRoutes } from './training/training';
import { registerFriendInviteRoutes } from './rematch/friendInvites';
import { registerPreparedShareRoutes } from './share/prepared';
import { registerPreviewRoutes } from './share/previews';
import { registerShareRoutes } from './share/share';
import { registerSystemRoutes } from './http/system';
import { registerProfileRoutes } from './profile/profile';
import { registerEconomyRoutes } from './economy/routes';
import { registerTelemetryRoutes } from './telemetry/telemetry';
import { registerTiebreakerRoutes } from './tiebreaker/tiebreaker';
import { registerWikiPathRoutes } from './wikiPath/wikiPath';
import { registerDailyNotificationRoutes, sendDailyChallengeDigests } from './notifications/daily';
import { sendScheduledAnnouncements } from './notifications/announcements';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', cors({ allowHeaders: ['Content-Type', 'Authorization', 'X-Clutch-Locale'] }));

registerSystemRoutes(app);
registerClanShareRoutes(app);
registerShareRoutes(app);
registerPreviewRoutes(app);
registerPreparedShareRoutes(app);
registerAuthRoutes(app);
registerAccountRoutes(app);
registerSettingsRoutes(app);
registerClanRoutes(app);
registerRematchRoutes(app);
registerMyRunsRoutes(app);
registerProfileRoutes(app);
registerEconomyRoutes(app);
registerTelemetryRoutes(app);
registerTiebreakerRoutes(app);
registerWikiPathRoutes(app);
registerDailyNotificationRoutes(app);
registerSoloRunRoutes(app);
registerTrainingRoutes(app);
registerFriendInviteRoutes(app);
registerGroupChallengeRoutes(app);
registerLastStandRoutes(app);

export { validateTelegramInitData } from './auth/telegram';
// Тот же Hono-app (fetch и app.request не меняются) плюс плановый обработчик cron.
export default Object.assign(app, {
  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const now = controller.scheduledTime || Date.now();
    const [expiry, digest, announcements, clanWeeks] = await Promise.all([
      releaseExpiredRematchInvites(env.DB, now),
      settleClanWeeks(env.DB, now),
      sendDailyChallengeDigests(env, now),
      sendScheduledAnnouncements(env, now),
    ]);
    console.log('scheduled maintenance', JSON.stringify({ expiry, digest, announcements, clanWeeks }));
  },
});
