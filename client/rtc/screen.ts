// The facecam menu, as an ordinary UI screen: same widgets, same focus rules, so pad, keyboard and touch all work without anything special here.
// Push it from the lobby or the pause menu. An online match carries on behind it.
import { big, button, h, sheet, toggle } from '../ui/kit.ts';
import type { Screen, Shell } from '../ui/shell.ts';
import type { Facecam, PeerView } from './index.ts';

const status = (p: PeerView) => p.blocked ? 'Blocked' : p.mutual ? (p.link === 'failed' ? 'Could not connect' : p.cam || p.mic ? (p.link === 'live' ? (p.cam && p.mic ? 'Camera and mic on' : p.cam ? 'Camera on' : 'Mic on') : 'Connecting') : 'In, nothing switched on') : p.asking ? 'Wants to do facecam' : p.accepted ? 'Asked. Up to them now' : 'Not connected';

export function facecamScreen(shell: Shell, fc: Facecam): Screen {
  let off: (() => void) | null = null, last = ''; const redraw = (k?: string) => { if (shell.top?.id === 'facecam') shell.refresh(k); };
  const notice = () => {
    const s = fc.state; return h('div.fc-scr', null, big('Facecam', 'worn'), sheet('fc-note', 'trbl', null,
      h('p', null, h('b', null, 'Entirely optional. '), 'The game is the same without it.'),
      h('p', null, 'Facecam connects your browser ', h('b', null, 'directly'), " to the other players' browsers, so they may be able to see your IP address, which gives a rough idea of where you are."),
      h('p', null, 'Nothing is recorded or stored, by us or the server. What other people do with their own screens is up to them.'),
      h('p', null, s.open ? 'There may be strangers in this room, so nobody is connected until you accept them one by one, and they accept you.' : 'Yes covers everyone in this room right now. Each of them has to say yes as well, and anyone who turns up later has to ask you first.'),
      h('div.fc-go', null, button('yes', 'Fair enough, go on', () => { fc.answerNotice(true); redraw('cam'); }, { cls: 'go' }), button('no', 'No thanks', () => { fc.answerNotice(false); redraw('cam'); }, { cls: 'go' }))));
  };
  const person = (p: PeerView, holes: Map<number, HTMLElement>) => {
    const hole = h('div.fc-hole', { style: `--c:${p.color}` }); holes.set(p.slot, hole); const k = (x: string) => x + p.id, b = (key: string, t: string, f: () => void, to = key) => button(k(key), t, () => { f(); redraw(k(to)); }, { cls: 'light' });
    const acts = p.blocked ? [] : [
      !p.accepted ? b('acc', p.asking ? 'Accept' : 'Ask', () => fc.accept(p.id), 'dis') : null, p.accepted && p.link === 'failed' ? b('ret', 'Try again', () => fc.retry(p.id), 'dis') : null,
      p.mutual ? b('mut', p.muted ? 'Unmute' : 'Mute', () => fc.mute(p.id)) : null, p.mutual ? b('hid', p.hidden ? 'Show' : 'Hide', () => fc.hide(p.id)) : null,
      p.accepted ? b('dis', p.mutual ? 'Disconnect' : 'Never mind', () => fc.withdraw(p.id), 'acc') : null, b('blk', 'Block', () => fc.block(p.id))];
    return h('div.fc-p', null, hole, h('div', null, h('span.fc-nm', null, p.name), h('span.fc-st', null, status(p)), h('div.fc-act', null, acts)));
  };
  return {
    id: 'facecam', wall: 'ink', focus0: 'cam', seed: 61,
    enter() { off?.(); last = ''; off = fc.on(() => { const s = JSON.stringify(fc.state); if (s !== last) { last = s; redraw(); } }); }, leave() { off?.(); off = null; fc.view.borrow(null); },
    onBack() { if (fc.state.notice) { fc.answerNotice(false); redraw('cam'); } else shell.pop(); },
    view() {
      const s = fc.state; if (s.notice) { fc.view.borrow(null); return notice(); }
      const holes = new Map<number, HTMLElement>(), mine = h('div.fc-hole', { style: `--c:${fc.me.color}` }); holes.set(fc.me.slot, mine); const any = s.cam || s.mic || s.camBusy || s.micBusy || s.peers.some(p => p.accepted);
      const v = h('div.fc-scr', null, big('Facecam', 'worn'), h('div.fc-cols', null,
        sheet('', 'trbl', null, h('div.fc-me', null, h('p.fc-say', null, s.problem === 'insecure' ? 'Needs a secure page (https) to work.' : s.problem ? 'This browser cannot do it. Everything else works.' : !s.room ? 'Just you here, so this is a mirror. Nothing is sent anywhere.' : s.agreed ? 'Off whenever you like. Leaving the room turns it all off.' : 'Your face and voice, for the people in this room. Off until you say so.'), mine),
          toggle('cam', 'Camera', s.cam || s.camBusy, () => fc.toggleCamera(), s.camBusy ? 'Waiting for the browser' : undefined), s.room ? toggle('mic', 'Microphone', s.mic || s.micBusy, () => fc.toggleMic(), s.micBusy ? 'Waiting for the browser' : undefined) : null,
          toggle('poster', 'Gig poster', fc.view.poster, x => { fc.view.setPoster(x); redraw(); }, s.videoLevel ? 'Resting while the game catches its breath' : 'Prints every face, on your screen only'), toggle('dave', 'Dave mode', fc.view.dave, x => { fc.view.setDave(x); redraw(); }, 'A moustache for everyone, on your screen only'),
          h('div.fc-go', null, s.room && !s.agreed ? button('join', 'Just watch', () => { fc.join(); redraw('yes'); }) : null, any ? button('alloff', 'Everything off', () => { fc.allOff(); redraw('cam'); }) : null)),
        s.room ? h('div.fc-list', { 'data-scroll': 'fc' }, s.peers.length ? s.peers.map(p => person(p, holes)) : h('p.fc-say', null, 'Nobody else here yet.')) : null)); // the list sits on the wall itself
      fc.view.borrow(holes); return v;
    },
  };
}
