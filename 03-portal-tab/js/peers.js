// Peer discovery over BroadcastChannel: every window broadcasts its bounds on a heartbeat; silence means it is gone.
import { CONFIG } from "./config.js";

/**
 * createPeers({ id, bounds, balls, onChange, onMessage }) — `bounds()` and `balls()` are read on every beat.
 * Messages: hello (I just opened) · beat (bounds + ball count) · bye (I am closing) · anything else goes to onMessage.
 */
export function createPeers({ id, bounds, balls, onChange, onMessage }) {
  const peers = new Map(); // id → { bounds, balls, seen }
  let channel = new BroadcastChannel(CONFIG.channelName);
  let lastKey = "";

  const send = (msg) => channel && channel.postMessage({ ...msg, from: id });
  const beat = () => send({ t: "beat", bounds: bounds(), balls: balls() });

  channel.onmessage = ({ data }) => {
    if (!data || data.from === id || (data.to && data.to !== id)) return;
    if (data.t === "hello" || data.t === "beat") {
      const known = peers.has(data.from);
      peers.set(data.from, { bounds: data.bounds, balls: data.balls, seen: performance.now() });
      if (data.t === "hello") beat(); // answer at once so the newcomer does not wait a full beat
      if (!known || changed()) onChange(peers, known ? null : data.from);
    } else if (data.t === "bye") {
      if (peers.delete(data.from)) onChange(peers, null, data.from);
      onMessage(data);
    } else {
      onMessage(data);
    }
  };

  // Bounds + ball count of every peer: onChange fires on joins, leaves, moves and balls coming or going, not every beat.
  function changed() {
    const key = [...peers].map(([k, p]) => `${k}:${p.bounds.x},${p.bounds.y},${p.bounds.width},${p.bounds.height},${p.balls}`).join("|");
    if (key === lastKey) return false;
    lastKey = key;
    return true;
  }

  function prune() {
    const now = performance.now();
    for (const [k, p] of peers) if (now - p.seen > CONFIG.peerTimeoutMs) { peers.delete(k); onChange(peers, null, k); }
  }

  const timer = setInterval(() => { beat(); prune(); }, CONFIG.beatMs);
  send({ t: "hello", bounds: bounds(), balls: balls() });

  return {
    peers,
    send,
    beat,
    /** Says goodbye (with `extra`, e.g. balls to adopt) and stops every timer and listener. Safe to call twice. */
    close(extra = {}) {
      clearInterval(timer);
      if (!channel) return;
      send({ t: "bye", ...extra });
      channel.onmessage = null;
      channel.close();
      channel = null;
    },
  };
}
