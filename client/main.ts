// App entry: menus first, 3D second.
import { createInput } from './input/index.ts';
import { profile } from './profile.ts';
import { audio } from './audio/index.ts';
import { App } from './game/app.ts';
import { createUI } from './ui/index.ts';
import { createOnline, serverUrl } from './net/index.ts';

declare const DEBUG: boolean;
const query = new URLSearchParams(location.search), settings = () => profile.settings;
const app = new App(createInput(settings), settings, createOnline(serverUrl()));
app.ui = createUI(app); audio.applySettings(profile.settings);
for (const t of ['pointerdown', 'keydown', 'touchend'] as const) addEventListener(t, () => audio.unlock(), { capture: true, passive: true });
if (DEBUG || query.has('dev')) import('./game/devhook.ts').then(m => m.installDevHook(app, settings));
app.run(); app.load().catch(() => {});
