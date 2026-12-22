// Registry: part name -> pieces. Each file adds its own section.
import type { MeshPiece, Piece, RawPiece } from './mesh.ts';
import type { Field } from './sim.ts';
import type { P3, Sdf } from './sdf.ts';
export interface PartDef { pieces: () => (Piece | MeshPiece | RawPiece)[]; ray?: () => Field | null /* occlusion by rays, against this body */; cover?: Sdf; hides?: { reach: number; edge: number; skip?: number[]; also?: (x: number, y: number, z: number) => boolean } /* what skin this may hide: cloth no further out than reach, edges no nearer than edge, metres; also = skin that is certainly covered */; meta?: Record<string, number | string | boolean> }
export const PARTS: Record<string, PartDef> = {};
export const part = (name: string, pieces: () => (Piece | MeshPiece | RawPiece)[], extra: Omit<PartDef, 'pieces'> = {}) => { PARTS[name] = { pieces, ...extra }; };
export const box3 = (x: number, y0: number, y1: number, z0: number, z1: number): { lo: P3; hi: P3 } => ({ lo: [-x, y0, z0], hi: [x, y1, z1] });
