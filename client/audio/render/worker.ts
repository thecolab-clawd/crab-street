// Loaded twice on purpose: once by the page, only to learn this chunk's address, and once as the worker itself.
import { Core } from './core.ts';
import type { ToCore } from './protocol.ts';
export const url = import.meta.url;
const G = globalThis as unknown as { document?: unknown; postMessage(m: unknown, t: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null; importScripts?: unknown };
if (typeof G.document === 'undefined' && typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined') {
  const core = new Core((m, t) => G.postMessage(m, t)), ch = new MessageChannel(); let running = false;
  const pump = () => { const t = performance.now(); let more = true; while (more && performance.now() - t < 12) more = core.step(); running = more; if (more) ch.port2.postMessage(0); };
  ch.port1.onmessage = pump; G.onmessage = e => { core.handle(e.data as ToCore); if (!running) { running = true; ch.port2.postMessage(0); } };
}
export { Core };
