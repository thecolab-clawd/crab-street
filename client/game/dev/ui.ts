// STAND-IN until client/ui/index.ts lands: no menus, no HUD.
import type { UiHandle } from '../../ui/api.ts';
export const createUI = (): UiHandle => ({ hud: { update() {}, onEvent() {}, setVisible() {}, chat() {} }, update() {}, matchStarted() {}, matchOver() {}, progress() {}, fatal: m => console.error(m), toast: m => console.log(m), blocking: false });
