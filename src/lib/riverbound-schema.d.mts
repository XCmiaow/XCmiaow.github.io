export interface RiverboundPhoto {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
}
export interface RiverboundCollection {
  slug: string;
  title: string;
  date: string;
  body: string;
  photos: RiverboundPhoto[];
}
export function validateRiverbound(rows: unknown): RiverboundCollection[];
