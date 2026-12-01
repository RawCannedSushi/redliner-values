import { fetchSkins } from "./sheet.js";
import { ART_CONTEST_HOST } from "../public/settings.js";
import { fetchScamList } from "./scam-list.js";
import { fetchCredits } from "./credits.js";
import { getHistoryPage, recordSnapshot } from "./history.js";
import { handleDiscordInteraction } from "./discord-commands.js";
import { readSiteUpdates } from "./site-updates.js";
import {
  hasChangelogAuthor,
  readChangelogProfile,
  readChangelogProfileFields,
  readContestWinnerAvatars,
} from "./discord-profile.js";
export { DiscordPresence } from "./discord-presence.js";
export { ProfileThemeUpdates } from "./profile-theme-updates.js";

function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (url.pathname === "/api/discord/interactions") {
      return handleDiscordInteraction(request, env, ctx);
    }
    if (request.method !== "GET")
      return json({ error: "Use GET." }, 405, { Allow: "GET" });
    const themeProfileId = url.pathname.match(
      /^\/api\/site-updates\/profiles\/(\d{17,20})\/theme$/,
    )?.[1];
    if (themeProfileId) {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
        return json({ error: "Use a WebSocket." }, 426);
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin)
        return json({ error: "Origin not allowed." }, 403);
      if (
        !env.PROFILE_THEME_UPDATES ||
        (themeProfileId !== ART_CONTEST_HOST.id &&
          !(await hasChangelogAuthor(env.DB, themeProfileId)))
      )
        return json({ error: "Profile not found." }, 404);
      return env.PROFILE_THEME_UPDATES.getByName(themeProfileId).fetch(request);
    }
    let cacheUrl;
    let load;
    let maxAge = 120;
    const presenceId = url.pathname.match(
      /^\/api\/site-updates\/profiles\/(\d{17,20})\/presence$/,
    )?.[1];
    if (presenceId) {
      if (
        !env.DISCORD_PRESENCE ||
        !env.DISCORD_BOT_TOKEN ||
        !env.DISCORD_GUILD_ID
      )
        return json({ enabled: false, status: null });
      try {
        const presence = env.DISCORD_PRESENCE.getByName("changelog");
        return json(await presence.getPresence(presenceId));
      } catch {
        return json({ error: "Discord presence is unavailable." }, 503);
      }
    }
    const profileId = url.pathname.match(
      /^\/api\/site-updates\/profiles\/(\d{17,20})$/,
    )?.[1];
    if (url.pathname === "/api/skins") {
      // Refresh rechecks this shared cache; visitors cannot bypass upstream protection.
      cacheUrl = `${url.origin}/api/skins`;
      load = () => fetchSkins(env);
    } else if (url.pathname === "/api/site-updates") {
      cacheUrl = `${url.origin}/api/site-updates`;
      load = () => readSiteUpdates(env.DB);
      maxAge = 30;
    } else if (url.pathname === "/api/events/winner-avatars") {
      cacheUrl = `${url.origin}${url.pathname}`;
      load = () => readContestWinnerAvatars(env);
      maxAge = 900;
    } else if (profileId) {
      cacheUrl = `${url.origin}${url.pathname}?v=3`;
      load = () => readChangelogProfile(env, profileId);
      maxAge = env.DISCORD_BOT_TOKEN ? 900 : 120;
    } else if (url.pathname === "/api/scam-list") {
      cacheUrl = `${url.origin}/api/scam-list`;
      load = () => fetchScamList(env);
    } else if (
      url.pathname === "/api/credits" ||
      /^\/api\/credits\/\d+$/.test(url.pathname)
    ) {
      cacheUrl = `${url.origin}/api/credits/current`;
      load = () => fetchCredits(env);
    } else if (url.pathname === "/api/history") {
      const range = url.searchParams.get("range") || "7";
      if (!["1", "3", "7", "30", "90", "all"].includes(range))
        return json({ error: "Invalid history range." }, 400);
      const until =
        url.searchParams.get("until") ||
        new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
      const after = url.searchParams.get("after");
      const isTimestamp = (value) =>
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
        Number.isFinite(Date.parse(value));
      if (
        !isTimestamp(until) ||
        (after && (!isTimestamp(after) || after >= until))
      )
        return json({ error: "Invalid history cursor." }, 400);
      const params = new URLSearchParams({ range, until });
      if (after) params.set("after", after);
      cacheUrl = `${url.origin}/api/history?${params}`;
      load = () => getHistoryPage(env.DB, { range, until, after });
    } else return json({ error: "Not found." }, 404);

    try {
      const cache = caches.default;
      let response = await cache.match(cacheUrl);
      if (!response) {
        const data = await load();
        if (profileId && !data)
          return json({ error: "Profile not found." }, 404);
        response = json(data, 200, {
          "Cache-Control": `public, max-age=${maxAge}`,
        });
        ctx.waitUntil(cache.put(cacheUrl, response.clone()));
      }
      if (profileId) {
        const [profile, customization] = await Promise.all([
          response.json(),
          readChangelogProfileFields(env.DB, profileId),
        ]);
        return json({
          ...profile,
          customization,
          liveGradient: Boolean(env.PROFILE_THEME_UPDATES),
        });
      }
      return response;
    } catch (error) {
      console.error("Data request failed", url.pathname, error.message);
      return json(
        { error: "The requested data is unavailable. Please retry shortly." },
        502,
      );
    }
  },
  async scheduled(controller, env) {
    const skins = await fetchSkins(env);
    await recordSnapshot(env.DB, skins, new Date(controller.scheduledTime));
  },
};
