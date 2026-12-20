// Paint Bucket and PNG export. Both are pure functions of the cell array.

/** Flood fill with an explicit queue (no recursion, so no call-stack limit), 4-way neighbours. Returns the changes [[i, from, to], …]. */
export function floodFill(cells, size, start, color) {
  const target = cells[start];
  if (target === color) return [];
  const changes = [];
  const seen = new Uint8Array(cells.length);
  const queue = [start];
  let head = 0;
  seen[start] = 1;
  while (head < queue.length) {
    const i = queue[head++];
    changes.push([i, target, color]);
    const x = i % size, y = (i - x) / size;
    const next = [x > 0 && i - 1, x < size - 1 && i + 1, y > 0 && i - size, y < size - 1 && i + size];
    for (const n of next) {
      if (n === false || seen[n] || cells[n] !== target) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return changes;   // breadth-first order: the replay spreads outwards from the clicked cell
}

/** Draws the cells on an off-screen canvas (empty cells stay transparent) and returns a PNG Blob. */
export function toPng(cells, size, scale) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d");
  cells.forEach((col, i) => {
    if (!col) return;
    ctx.fillStyle = col;
    ctx.fillRect((i % size) * scale, Math.floor(i / size) * scale, scale, scale);
  });
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"));
}

/** Saves a Blob through a temporary object URL. */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
