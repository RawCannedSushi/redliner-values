import { DurableObject } from "cloudflare:workers";

export class ProfileThemeUpdates extends DurableObject {
  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  notify() {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState === WebSocket.OPEN) {
        try {
          socket.send("gradient");
        } catch {
          // A viewer may close the popout during the broadcast.
        }
      }
    }
  }

  webSocketClose(socket) {
    socket.close();
  }
}
