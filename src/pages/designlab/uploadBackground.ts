const BACKGROUND_TOLERANCE = 26;
const EDGE_TOLERANCE = 42;

/** Clear a near-uniform background connected to the image border. */
export function clearArtworkBackground({ data, width, height }: ImageData): boolean {
  if (width < 3 || height < 3) return false;
  const area = width * height;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return false;
  }

  const border: number[] = [];
  for (let x = 0; x < width; x++) border.push(x, area - width + x);
  for (let y = 1; y < height - 1; y++) border.push(y * width, (y + 1) * width - 1);

  // Find the dominant border color without assuming the background is white.
  const counts = new Uint32Array(4096);
  const colorBin = (i: number) => (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
  let dominant = 0;
  for (const pixel of border) {
    const bin = colorBin(pixel * 4);
    counts[bin]++;
    if (counts[bin] > counts[dominant]) dominant = bin;
  }
  const color = [0, 0, 0];
  for (const pixel of border) {
    const i = pixel * 4;
    if (colorBin(i) !== dominant) continue;
    for (let channel = 0; channel < 3; channel++) color[channel] += data[i + channel];
  }
  const [red, green, blue] = color.map(channel => channel / counts[dominant]);
  const distance = (pixel: number) => {
    const i = pixel * 4;
    return Math.max(Math.abs(data[i] - red), Math.abs(data[i + 1] - green), Math.abs(data[i + 2] - blue));
  };
  if (border.filter(pixel => distance(pixel) <= BACKGROUND_TOLERANCE).length < border.length * 0.85) return false;

  // Traverse only connected background pixels, preserving matching colors inside the artwork.
  const visited = new Uint8Array(area);
  const queue = new Uint32Array(area);
  let end = 0;
  const visit = (pixel: number) => {
    if (visited[pixel]) return;
    if (distance(pixel) <= BACKGROUND_TOLERANCE) {
      visited[pixel] = 1;
      queue[end++] = pixel;
    } else {
      visited[pixel] = 2;
    }
  };
  for (const pixel of border) visit(pixel);
  for (let start = 0; start < end; start++) {
    const pixel = queue[start];
    const x = pixel % width;
    if (x > 0) visit(pixel - 1);
    if (x < width - 1) visit(pixel + 1);
    if (pixel >= width) visit(pixel - width);
    if (pixel < area - width) visit(pixel + width);
  }
  if (end < area * 0.02 || area - end < Math.max(3, area * 0.002)) return false;

  for (let pixel = 0; pixel < area; pixel++) {
    if (visited[pixel] === 1) data[pixel * 4 + 3] = 0;
    if (visited[pixel] === 2) {
      // Feather the bordering JPEG/antialiasing pixels instead of leaving a hard fringe.
      const difference = distance(pixel);
      if (difference < EDGE_TOLERANCE) {
        data[pixel * 4 + 3] = Math.round(255 * (difference - BACKGROUND_TOLERANCE) / (EDGE_TOLERANCE - BACKGROUND_TOLERANCE));
      }
    }
  }
  return true;
}
