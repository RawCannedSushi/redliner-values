import { readFileSync } from "node:fs";
import { discordCommands } from "../src/discord-commands.js";

const [applicationId, guildId] = process.argv.slice(2);
const snowflake = /^\d{17,20}$/;
if (
  !snowflake.test(applicationId ?? "") ||
  !snowflake.test(guildId ?? "") ||
  process.stdin.isTTY
) {
  console.error(
    "Usage: pass the bot token on stdin to node scripts/register-discord-commands.mjs APPLICATION_ID SERVER_ID",
  );
  process.exit(1);
}
const token = readFileSync(0, "utf8").trim();
if (!/^[\w.-]+$/.test(token)) {
  console.error("Provide a valid Discord bot token on stdin.");
  process.exit(1);
}

const url = `https://discord.com/api/v10/applications/${applicationId}/guilds/${guildId}/commands`;
try {
  for (const command of discordCommands) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error(
        `Discord could not register /${command.name} (HTTP ${response.status}). Verify the bot token, app ID, and server installation.`,
      );
      process.exit(1);
    }
    console.log(`Registered /${command.name} in server ${guildId}.`);
  }
} catch {
  console.error(
    "Could not reach Discord. Run this again to finish registering the commands.",
  );
  process.exit(1);
}
