// Every tunable number and word list for LogStream lives here; the other modules only read it.
export const CONFIG = {
  initialLogs: 50000,      // logs generated before the stream starts
  loadChunk: 5000,         // logs generated per frame while loading, so the page keeps painting
  ratePerSecond: 25,       // live stream rate
  tickMs: 200,             // stream timer; each tick emits the logs that are due
  rowHeight: 24,           // px; fixed so scroll math is exact (also written to the --row CSS variable)
  maxRows: 60,             // hard cap on .log-row nodes in the document
  overscan: 5,             // extra rows above and below the visible window
  maxLogs: 200000,         // oldest logs are dropped beyond this, so memory stays bounded
  trimBatch: 10000,        // how many to drop at once when the cap is passed
  pinSlack: 2,             // px from the bottom that still counts as "at the latest log"
  glideTauMs: 60,          // time constant of the follow animation while pinned
  glideSnapMs: 100,        // a frame slower than this jumps straight to the latest log instead of gliding
  searchDelayMs: 120,      // typing pause before a search runs
  sparkSeconds: 60,        // width of the error-rate sparkline window
  seed: 20261220,          // fixed seed: the same 50,000 logs on every load
};

export const LEVELS = ["INFO", "WARN", "ERROR", "DEBUG"];
// Relative frequency of each level in generated logs.
export const LEVEL_WEIGHTS = { INFO: 62, WARN: 14, ERROR: 6, DEBUG: 18 };

export const SERVICES = ["api", "auth", "billing", "cache", "edge", "queue", "search", "worker"];

// {n} = number, {id} = short id, {ms} = duration, {path} = route, {ip} = address. Picked per level.
export const TEMPLATES = {
  INFO: [
    "GET {path} 200 in {ms}ms",
    "POST {path} 201 in {ms}ms",
    "user {id} signed in from {ip}",
    "job {id} finished, {n} items processed",
    "cache warmed with {n} keys",
    "deploy {id} healthy on {n} nodes",
  ],
  WARN: [
    "slow query on orders took {ms}ms",
    "retrying webhook {id}, attempt {n}",
    "rate limit at 80% for client {ip}",
    "disk usage {n}% on volume data-{n}",
    "deprecated header sent by {ip}",
  ],
  ERROR: [
    "GET {path} 500 in {ms}ms",
    "payment {id} declined: card_expired",
    "timeout after {ms}ms calling inventory",
    "rejected payload <script>alert({n})</script> from {ip}",
    "worker {id} crashed, restarting",
  ],
  DEBUG: [
    "cache miss key=user:{id}",
    "parsed {n} headers for request {id}",
    "pool size {n}, idle {n}",
    "feature flag new-checkout={id}",
  ],
};

export const PATHS = ["/api/orders", "/api/users", "/api/cart", "/api/search", "/health", "/api/invoices", "/login"];
