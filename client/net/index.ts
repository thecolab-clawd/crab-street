export { createOnline, type NetLobbyState, type NetOptions, type NetPlayer, type OnlineClient } from './online.ts';
/** The game's own server, wherever the page came from. */
export const serverUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
