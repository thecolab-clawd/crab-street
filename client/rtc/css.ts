// Facecam's own styles, in the game's print language. Added as a constructed stylesheet: the page's CSP allows no <style> elements.
export const CSS = `
#facecam{position:fixed;inset:0;z-index:40;pointer-events:none;overflow:hidden}
.fc-air{position:absolute;bottom:calc(1.3rem + var(--sab,0px));right:calc(4.5rem + var(--sar,0px));display:flex;align-items:stretch;height:2.9rem;font:800 1.5rem/2.9rem var(--sten);text-transform:uppercase;letter-spacing:.04em;color:#fbf6ea;background:#14110f;transform:rotate(-.5deg);transform-origin:0 0}
.fc-air>span{padding:0 1rem}.fc-air .fc-on{background:#ff4b1f;color:#14110f;display:flex;align-items:center;gap:.6rem}.fc-air .fc-on::before{content:'';width:1.1rem;height:1.1rem;border-radius:50%;background:#14110f;animation:fc-blink 1.4s steps(2,jump-none) infinite}
.fc-off{all:unset;position:relative;pointer-events:auto;cursor:pointer;padding:0 1.1rem;background:#fbf6ea;color:#14110f}.fc-off::after{content:'';position:absolute;inset:-1.6rem -1.6rem -2rem -.6rem}.fc-off:hover,.fc-off:active{background:#ff4b1f}
body.playing .fc-air{bottom:auto;right:auto;top:var(--sat,0px);height:3.4rem;line-height:3.4rem;font-size:1.7rem;left:calc(2rem + var(--sal,0px))}
.fc-tray{position:absolute;top:calc(5rem + var(--sat,0px));display:none;gap:1.1rem}.fc-tray.l{left:calc(2rem + var(--sal,0px))}.fc-tray.r{right:calc(2rem + var(--sar,0px));flex-direction:row-reverse}
body.playing .fc-tray{display:flex}.fc-hush .fc-tray,.fc-hush .fc-spot{display:none!important}
.fc-row{display:flex;gap:1.2rem;flex-wrap:wrap}
.fc-spot{position:absolute;display:flex}.fc-spot[data-mode=goal]{left:6%;bottom:14%;--fw:34rem}.fc-spot[data-mode=results]{right:5%;top:16%;--fw:28rem}
.fc-spot .fc-b{transform:rotate(-3deg);animation:fc-slam .2s cubic-bezier(.2,.9,.3,1)}
.fc-b{--w:var(--fw,10rem);position:relative;width:var(--w);height:calc(var(--w)*.8);flex:none;color:#14110f;font-size:calc(var(--w)*.1)}
.fc-b:nth-child(odd){transform:rotate(-1.4deg)}.fc-b:nth-child(even){transform:rotate(1.2deg)}
.fc-ring{position:absolute;inset:-3%;background:var(--c);transform:scale(.94);transition:transform .1s}.fc-b[data-lv="1"] .fc-ring{transform:scale(1.03)}.fc-b[data-lv="2"] .fc-ring{transform:scale(1.07) rotate(.8deg)}.fc-b[data-lv="3"] .fc-ring{transform:scale(1.12) rotate(-1.2deg)}
.fc-paper{position:absolute;inset:0;background:#fbf6ea}
.fc-face{position:absolute;inset:4.5%;overflow:hidden;background:#14110f}.fc-vid,.fc-tint,.fc-vid::after,.fc-face video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.fc-b.me video{transform:scaleX(-1)}
/* Halftone without touching a pixel in script (reading video back stalls the graphics card, and the game needs it): half picture, half dot screen, then enough contrast that only ink and paper are left. Dark areas grow bigger dots, as they should. */
.fc-tint{display:none}.fc-b.print .fc-vid{background:#fff;filter:contrast(12)}.fc-b.print video{filter:grayscale(1) contrast(1.5) brightness(1.02)}
.fc-b.print .fc-vid::after{content:'';inset:-40%;width:auto;height:auto;opacity:.5;background:radial-gradient(circle,#000,#fff 72%) 0 0/max(4px,.24em) max(4px,.24em);transform:rotate(45deg)}
.fc-b.print .fc-tint{display:block;background:linear-gradient(172deg,#ece1ca 38%,var(--c) 38.5%);mix-blend-mode:multiply}.fc-b.print .fc-dots{display:none}.fc-face{isolation:isolate}
.fc-b .fc-dots{position:absolute;inset:70% 0 0;background:var(--c);opacity:.9;-webkit-mask:var(--dots-up) 0 100%/auto 100% repeat-x;mask:var(--dots-up) 0 100%/auto 100% repeat-x}
.fc-b.pic .fc-dots{inset:78% 0 0;opacity:.55}.fc-b:not(.pic) .fc-vid,.fc-b:not(.pic) .fc-tint,.fc-b:not(.pic) .fc-tash{visibility:hidden}
.fc-none{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ece1ca;text-align:center;padding-bottom:12%;z-index:1}.fc-none b{font:400 4.2em/.9 var(--disp);text-transform:uppercase}.fc-none span{font:700 1.25em/1 var(--body)}.fc-b.pic .fc-none{display:none}
.fc-name{position:absolute;left:50%;bottom:-5%;max-width:104%;transform:translateX(-50%) rotate(-1.5deg);padding:.16em .8em .1em;background:rgba(236,206,128,.95);font:800 1.45em/1.15 var(--sten);text-transform:uppercase;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;clip-path:polygon(0 0,100% 0,98% 25%,100% 50%,98% 75%,100% 100%,0 100%,2% 75%,0 50%,2% 25%)}
.fc-mute{position:absolute;right:2%;top:2%;padding:.1em .5em;background:#ff4b1f;font:800 1.1em/1.3 var(--sten);text-transform:uppercase}
.fc-tash{position:absolute;left:24%;top:46%;width:52%;transform-origin:50% 0;animation:fc-wob 1.7s ease-in-out infinite alternate}.fc-tash svg{display:block;width:100%}.fc-pup{animation:fc-pup .9s steps(3,jump-none) infinite alternate}
@keyframes fc-blink{50%{opacity:.2}}@keyframes fc-wob{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}@keyframes fc-pup{from{transform:translate(-3px,1px)}to{transform:translate(3px,-4px)}}
@keyframes fc-slam{from{opacity:0;transform:scale(1.5) rotate(-9deg)}}
.fc-scr{color:var(--pap)}.fc-scr .sheet{color:var(--ink)}.fc-scr .fc-cols{display:grid;grid-template-columns:44rem 1fr;gap:3rem;margin-top:1.6rem;align-items:start}.fc-scr .sheet>.in{padding:1.8rem 2.2rem}
.fc-scr .fc-me{display:grid;grid-template-columns:1fr 10rem;gap:1.6rem;align-items:center;margin-bottom:1.2rem}.fc-scr .fc-say{font-size:calc(1.7rem*var(--tz));margin:0}.fc-scr .fc-go{display:flex;gap:1.2rem;margin-top:1.4rem;flex-wrap:wrap}
.fc-scr .fc-list{max-height:43rem;padding:.8rem 1rem 1rem .8rem;display:grid;gap:1.3rem}.fc-p{display:grid;grid-template-columns:10rem 1fr;gap:1.6rem;align-items:center;min-height:8.4rem}
.fc-hole{width:10rem;height:8rem;position:relative}.fc-hole:empty{background:var(--c);opacity:.35}.fc-p .fc-nm{font:400 2.8rem/1 var(--disp);text-transform:uppercase}.fc-p .fc-st{font-weight:700;margin-left:1rem;font-size:calc(1.6rem*var(--tz))}
.fc-act{display:flex;gap:.7rem;flex-wrap:wrap;margin-top:.5rem}.fc-act .btn{font-size:2.1rem;padding:.55rem 1.1rem .4rem}
.fc-note{max-width:78rem;margin-top:2rem}.fc-note p{font-size:calc(2.1rem*var(--tz));line-height:1.25;margin:0 0 1.1rem}
`;
export function addStyles() {
  try { const s = new CSSStyleSheet(); s.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; return () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x => x !== s); }; }
  catch { const e = document.createElement('style'); e.textContent = CSS; document.head.append(e); return () => e.remove(); } // Safari before 16.4; needs a CSP that allows it
}
