import { DurableObject } from "cloudflare:workers";

const gateway = "wss://gateway.discord.gg/?v=10&encoding=json";
const idleTimeout = 5 * 60_000;
const statuses = new Set(["online", "idle", "dnd", "offline"]);

export class DiscordPresence extends DurableObject {
  socket;
  timer;
  sequence = null;
  acknowledged = true;
  guildReady = false;
  lastAccess = 0;
  retryAt = 0;
  records = new Map();

  async setSharing(id, show, interactionId) {
    const sharing = await this.ctx.storage.transaction(async (storage) => {
      const key = `sharing:${id}`;
      const previous = await storage.get(key);
      if (previous && BigInt(previous.interactionId) >= BigInt(interactionId))
        return previous.show;
      await storage.put(key, { interactionId, show });
      return show;
    });
    if (!sharing) this.records.delete(id);
    return sharing;
  }

  async getPresence(id) {
    const sharing = await this.ctx.storage.get(`sharing:${id}`);
    if (!sharing?.show) return { enabled: false, status: null };

    const now = Date.now();
    this.lastAccess = now;
    if (!this.socket && now >= this.retryAt) this.ctx.waitUntil(this.connect());
    let record = this.records.get(id);
    if (!record) {
      record = {};
      this.records.set(id, record);
    }
    record.lastAccess = now;
    this.requestMember(id, record, now);
    return {
      enabled: true,
      status: this.guildReady && record.member ? record.status : null,
    };
  }

  async connect() {
    this.retryAt = Date.now() + 30_000;
    const persistedRetry = await this.ctx.storage.get("gatewayRetryAt");
    if (persistedRetry > Date.now()) {
      this.retryAt = persistedRetry;
      return;
    }
    await this.ctx.storage.put("gatewayRetryAt", this.retryAt);
    const socket = new WebSocket(gateway);
    this.socket = socket;
    this.timer = setTimeout(() => this.disconnect(socket), 10_000);
    socket.addEventListener("message", ({ data }) => {
      if (this.socket !== socket) return;
      try {
        this.receive(socket, JSON.parse(data));
      } catch {
        this.disconnect(socket);
      }
    });
    socket.addEventListener("close", ({ code }) => {
      if (this.socket !== socket) return;
      this.disconnect(socket);
      if (code === 4004 || code === 4014) {
        this.retryAt = Date.now() + idleTimeout;
        this.ctx.waitUntil(
          this.ctx.storage.put("gatewayRetryAt", this.retryAt),
        );
        console.warn(`Discord presence gateway closed with code ${code}.`);
      }
    });
    socket.addEventListener("error", () => this.disconnect(socket));
  }

  disconnect(socket) {
    if (this.socket !== socket) return;
    this.socket = null;
    this.guildReady = false;
    this.sequence = null;
    this.acknowledged = true;
    clearTimeout(this.timer);
    this.records.clear();
    socket.close(1000);
  }

  send(socket, op, d) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ op, d }));
    } else {
      this.disconnect(socket);
    }
  }

  heartbeat(socket, interval, delay) {
    this.timer = setTimeout(() => {
      if (this.socket !== socket) return;
      const cutoff = Date.now() - idleTimeout;
      if (!this.acknowledged || this.lastAccess < cutoff) {
        this.disconnect(socket);
        return;
      }
      for (const [id, record] of this.records) {
        if (record.lastAccess < cutoff) this.records.delete(id);
      }
      this.acknowledged = false;
      this.send(socket, 1, this.sequence);
      this.heartbeat(socket, interval, interval);
    }, delay);
  }

  requestMember(id, record, now) {
    if (!this.guildReady || record.nextCheck > now) return;
    record.requestedAt = now;
    record.nonce = `${id}.${now.toString(36)}`;
    record.nextCheck = now + 20_000;
    this.send(this.socket, 8, {
      guild_id: this.env.DISCORD_GUILD_ID,
      user_ids: [id],
      presences: true,
      nonce: record.nonce,
    });
  }

  receive(socket, { op, d, s, t }) {
    if (s != null) this.sequence = s;
    if (op === 10) {
      clearTimeout(this.timer);
      const interval = d.heartbeat_interval;
      this.heartbeat(socket, interval, Math.random() * interval);
      this.send(socket, 2, {
        token: this.env.DISCORD_BOT_TOKEN,
        intents: (1 << 0) | (1 << 8),
        properties: {
          os: "linux",
          browser: "redliner-values",
          device: "redliner-values",
        },
        presence: {
          status: "invisible",
          activities: [],
          since: null,
          afk: false,
        },
      });
    } else if (op === 11) this.acknowledged = true;
    else if (op === 1) this.send(socket, 1, this.sequence);
    else if (op === 7 || op === 9) this.disconnect(socket);
    else if (op === 0) this.dispatch(t, d);
  }

  dispatch(event, data) {
    if (event === "GUILD_CREATE" && data.id === this.env.DISCORD_GUILD_ID) {
      this.guildReady = !data.unavailable;
      for (const [id, record] of this.records)
        this.requestMember(id, record, Date.now());
      return;
    }
    if (event === "GUILD_DELETE" && data.id === this.env.DISCORD_GUILD_ID) {
      this.guildReady = false;
      this.records.clear();
      return;
    }
    if (data.guild_id !== this.env.DISCORD_GUILD_ID) return;

    if (event === "PRESENCE_UPDATE" && statuses.has(data.status)) {
      const record = this.records.get(data.user.id);
      if (record) {
        record.status = data.status;
        record.updatedAt = Date.now();
      }
    } else if (event === "GUILD_MEMBERS_CHUNK") {
      const id = data.nonce?.split(".")[0];
      const record = this.records.get(id);
      if (!record?.nonce || record.nonce !== data.nonce) return;
      record.member = data.members.some((member) => member.user.id === id);
      if (!(record.updatedAt >= record.requestedAt)) {
        const status = data.presences?.find(
          ({ user }) => user.id === id,
        )?.status;
        record.status = statuses.has(status) ? status : "offline";
      }
      record.nonce = null;
      record.nextCheck = Date.now() + idleTimeout;
    }
  }
}
