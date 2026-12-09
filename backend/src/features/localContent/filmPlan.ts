export type OverlayKind = "hook" | "offer" | "signal" | "cta" | null;

export type Segment = {
  type: "clip" | "photo" | "endcard";
  clipIndex?: number;
  photoPath?: string;
  overlay: OverlayKind;
  seconds: number;
};

export function planFilm(seconds: 30 | 60 | 90, photos: string[]): Segment[] {
  const clips = seconds / 10;
  const photosNeeded = seconds / 10 - 1;
  const segments: Segment[] = [
    { type: "clip", clipIndex: 0, overlay: "hook", seconds: 5 },
  ];
  let c = 1;
  let p = 0;
  while (c < clips || p < photosNeeded) {
    if (c < clips) {
      segments.push({ type: "clip", clipIndex: c, overlay: "offer", seconds: 5 });
      c++;
    }
    if (p < photosNeeded) {
      const overlay: OverlayKind =
        p === 0 ? "signal" : p === photosNeeded - 1 ? "cta" : "offer";
      segments.push({
        type: "photo",
        photoPath: photos[p % Math.max(photos.length, 1)],
        overlay,
        seconds: 5,
      });
      p++;
    }
  }
  segments.push({ type: "endcard", overlay: null, seconds: 5 });
  return segments;
}