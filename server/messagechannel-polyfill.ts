// react-dom/server.browser instantiates a MessageChannel at module init for
// its work scheduler. The Workers runtime does not provide the global, so
// install a queueMicrotask-based shim before any react-dom import runs.
// Node (parity tests) already has MessageChannel and is left untouched.
type MessageEventLike = { data: unknown };

class ShimPort {
  onmessage: ((event: MessageEventLike) => void) | null = null;
  _peer: ShimPort | null = null;

  postMessage(data: unknown): void {
    const peer = this._peer;
    if (!peer?.onmessage) return;
    queueMicrotask(() => peer.onmessage?.({ data }));
  }
}

class ShimMessageChannel {
  port1 = new ShimPort();
  port2 = new ShimPort();

  constructor() {
    this.port1._peer = this.port2;
    this.port2._peer = this.port1;
  }
}

if (typeof (globalThis as { MessageChannel?: unknown }).MessageChannel === "undefined") {
  (globalThis as { MessageChannel: unknown }).MessageChannel = ShimMessageChannel;
}

export {};
