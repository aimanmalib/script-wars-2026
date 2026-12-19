// Turns the search box into a matcher: plain text (case-insensitive) or a regular expression.
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Returns { matcher } or { error }. An empty query returns { matcher: null } (no search). */
export function buildMatcher(query, useRegex) {
  if (!query) return { matcher: null };
  let re;
  try {
    re = new RegExp(useRegex ? query : escape(query), "gi");
  } catch (err) {
    return { error: err instanceof SyntaxError ? err.message : String(err) };
  }
  return {
    matcher: {
      test(text) { re.lastIndex = 0; return ranges(text, 1).length > 0; },
      ranges: (text) => ranges(text, Infinity),
    },
  };

  // [start, end) pairs of every non-empty match, at most `limit` of them.
  function ranges(text, limit) {
    const out = [];
    re.lastIndex = 0;
    let m;
    while (out.length < limit && (m = re.exec(text))) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      out.push([m.index, m.index + m[0].length]);
    }
    return out;
  }
}

/** Appends text with <mark> around each match to `node`. Text nodes only — never parsed as HTML. */
export function paintMatches(node, text, matcher) {
  if (!matcher) { node.textContent = text; return; }
  const parts = [];
  let at = 0;
  for (const [s, e] of matcher.ranges(text)) {
    if (s > at) parts.push(text.slice(at, s));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(s, e);
    parts.push(mark);
    at = e;
  }
  if (at < text.length) parts.push(text.slice(at));
  node.replaceChildren(...parts);
}
