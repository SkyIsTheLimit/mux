import { once } from "node:events";
import { createServer, request } from "node:http";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

export async function pickWebPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (!address || typeof address === "string")
    throw new Error("Could not allocate a Web BFF port.");
  return address.port;
}

// Keep the installed public URL working while the Hub and Web BFF become separate processes.
export async function startLegacyRelay(
  port: number,
  webPort: number,
  satelliteOrigin: string,
) {
  const satellitePort = Number(new URL(satelliteOrigin).port);
  function forward(incoming: IncomingMessage) {
    const path = incoming.url ?? "/";
    const satellite = /^\/api\/(?:satellite|coding-runs)(?:\/|\?|$)/.test(path);
    return request({
      hostname: "127.0.0.1",
      port: satellite ? satellitePort : webPort,
      path,
      method: incoming.method,
      headers: incoming.headers,
      agent: false,
    });
  }

  const server = createServer((incoming, response) => {
    const upstream = forward(incoming);
    response.once("close", () => upstream.destroy());
    upstream.once("response", (reply) => {
      response.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.on("error", () => response.destroy());
      reply.pipe(response);
    });
    upstream.once("error", () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502).end();
    });
    incoming.on("error", () => upstream.destroy());
    incoming.pipe(upstream);
  });

  const upgrades = new Set<Duplex>();
  server.on("upgrade", (incoming, socket, head) => {
    upgrades.add(socket);
    const upstream = forward(incoming);
    socket.once("close", () => {
      upgrades.delete(socket);
      upstream.destroy();
    });
    socket.on("error", () => upstream.destroy());
    upstream.on("error", () => socket.destroy());
    upstream.setTimeout(8000, () => upstream.destroy());
    upstream.once("response", (reply) => {
      reply.resume();
      socket.end(
        `HTTP/1.1 ${reply.statusCode ?? 502} ${reply.statusMessage ?? "Bad Gateway"}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
      );
    });
    upstream.once("upgrade", (reply, target, pending) => {
      if (socket.destroyed) return target.destroy();
      target.setTimeout(0);
      for (const [source, destination] of [
        [target, socket],
        [socket, target],
      ] as const) {
        source.on("error", () => destination.destroy());
        source.once("close", () => destination.destroy());
      }
      const headers = reply.rawHeaders.flatMap((header, index, all) =>
        index % 2 === 0 ? [`${header}: ${all[index + 1]}`] : [],
      );
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\n${headers.join("\r\n")}\r\n\r\n`,
      );
      if (pending.length) socket.write(pending);
      if (head.length) target.write(head);
      socket.pipe(target).pipe(socket);
    });
    upstream.end();
  });

  server.listen(port, "0.0.0.0");
  await once(server, "listening");
  return {
    async stop() {
      for (const socket of upgrades) socket.destroy();
      const closed = new Promise<void>((resolve) =>
        server.close(() => resolve()),
      );
      server.closeAllConnections();
      await closed;
    },
  };
}
