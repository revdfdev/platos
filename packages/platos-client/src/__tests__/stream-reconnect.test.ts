import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Server } from "socket.io";
import { afterEach, describe, expect, it } from "vitest";
import { PlatosClient } from "../client.js";
import type { PlatosStreamEvent } from "../types.js";

let server: Server | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

async function listen(port = 0): Promise<number> {
  const http = createServer();
  const io = new Server(http);
  server = io;
  io.of("/agent").on("connection", (socket) => {
    socket.on("message", () => void io.close());
    socket.on("resume_stream", () => socket.emit("agent_event", { type: "done" }));
  });
  await new Promise<void>((resolve) => http.listen(port, "127.0.0.1", resolve));
  return (http.address() as AddressInfo).port;
}

function send(port: number, maxReconnectRetries: number) {
  const client = new PlatosClient({ baseUrl: `http://127.0.0.1:${port}`, sessionToken: "token" });
  return client.threads.send("thread-1", "hi", { maxReconnectRetries });
}

describe("threads.send reconnect", () => {
  it("keeps retrying after a reconnect attempt fails", async () => {
    const port = await listen();
    const events: PlatosStreamEvent[] = [];

    for await (const event of send(port, 3)) {
      events.push(event);
      if (event.type === "reconnecting" && event.retryCount === 2) await listen(port);
    }

    expect(events.filter((e) => e.type === "reconnecting")).toHaveLength(2);
    expect(events.some((e) => e.type === "done")).toBe(true);
  });

  it("throws once the retries run out", async () => {
    const port = await listen();
    const retries: number[] = [];

    await expect(async () => {
      for await (const event of send(port, 2)) {
        if (event.type === "reconnecting") retries.push(event.retryCount);
      }
    }).rejects.toThrow("exhausted 2 reconnection retries");

    expect(retries).toEqual([1, 2]);
  });
});
