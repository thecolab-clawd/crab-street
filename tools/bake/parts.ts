// Registry: part name -> pieces. Each file adds its own section.
import type { MeshPiece, Piece } from './mesh.ts';
import type { Field } from './sim.ts';
import type { P3, Sdf } from './sdf.ts';
export interface PartDef { pieces: () => (Piece | MeshPiece)[]; ray?: () => Field | null /* occlusion by rays, against this body */; cover?: Sdf; meta?: Record<string, number | string | boolean> }
export const PARTS: Record<string, PartDef> = {};
export const part = (name: string, pieces: () => (Piece | MeshPiece)[], extra: Omit<PartDef, 'pieces'> = {}) => { PARTS[name] = { pieces, ...extra }; };
export const box3 = (x: number, y0: number, y1: number, z0: number, z1: number): { lo: P3; hi: P3 } => ({ lo: [-x, y0, z0], hi: [x, y1, z1] });
