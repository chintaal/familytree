import type { Attachment } from "./types.ts";

export interface PhotoDetails {
  title: string;
  description: string;
  photographer: string;
  taken: string;
  scanned: string;
  place: string;
  credit: string;
  rights: string;
}

/** Fractions of the upright original, measured from the top left. */
export interface PhotoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PhotoTag {
  id: string;
  pid: string | null;
  name: string;
  status: "identified" | "unidentified" | "disputed";
  rect: PhotoRect | null;
}

export interface Album {
  id: string;
  title: string;
}

export interface Photo extends Attachment, PhotoDetails {
  ownerName: string;
  tags: PhotoTag[];
  albums: Album[];
  events: { id: string; title: string }[];
  portraits: string[];
  sources: string[];
}

export interface Portrait {
  attachmentId: string;
  crop: PhotoRect | null;
}
