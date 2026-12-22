# Facecam

Optional webcam and voice between the people in a room. Off until somebody turns it on, and the game plays the same without it.

## What goes where
- Picture and sound go straight from browser to browser (WebRTC, encrypted). They never pass through the game server, unless you run a TURN relay, which forwards them still encrypted.
- The game server only passes on the setup messages, and only between two people in the same room who have both said yes to each other. Before that, all it tells anyone is "this person would like to". It logs and stores none of it.
- Nothing is recorded. Of course, nobody can stop a person filming their own screen.

## What players agree to
- Before anything happens in a room, a notice says that this connects players directly, that they may see each other's IP address, that nothing is recorded, and that it is optional.
- **Private room:** one yes covers the people who are there at that moment. They must say yes too. Anybody who turns up later has to be accepted, since a room code can be passed on or guessed.
- **Quick match:** nobody is connected until each has accepted the other.
- Camera and microphone are separate and both start off. You can say yes and only watch.
- "All off" releases the camera and microphone and closes every connection. Leaving the room does the same and forgets the yes. A block lasts for the visit to that room; nobody has an account, so it cannot follow a person to another room.

## Hosting
Browsers only offer a camera on `https://` or `localhost`. The game server sends this header; a proxy in front must not replace it with a stricter one, or the browser refuses without asking anyone:

    Permissions-Policy: camera=(self), microphone=(self), geolocation=()

The Content-Security-Policy needs no change: WebRTC is not covered by `connect-src`, live streams are not covered by `media-src`, and facecam's styles are a constructed stylesheet, which `style-src 'self'` allows. (Safari before 16.4 lacks those, so facecam would be unstyled there.) If the game sits in an iframe, the frame needs `allow="camera; microphone"`.

| Variable | Meaning |
|---|---|
| `RTC_STUN` | Comma-separated `stun:host:port` list. Default: `stun:stun.l.google.com:19302`. `none` = no STUN |
| `RTC_TURN` | Comma-separated `turn:` or `turns:` list, for example `turn:turn.example.org:3478?transport=udp,turns:turn.example.org:5349?transport=tcp` |
| `RTC_TURN_SECRET` | Shared secret (coturn `use-auth-secret`). Each player gets a password that lasts six hours. Preferred |
| `RTC_TURN_USER`, `RTC_TURN_PASS` | A fixed login instead. Every player who connects can read it |
| `RTC_RELAY_ONLY` | `1` = only ever connect through TURN |

Players receive this list over the game connection just before their first connection, not from a public address.

### Choosing
- **Nothing set (default):** Google's free public STUN server helps most home connections find each other. This is the one exception to the game's rule of no outside requests: a browser contacts it only once two players have said yes to each other, and Google then sees their IP addresses. Nobody who leaves facecam alone ever contacts it.
- **Your own STUN:** the same, without the third party. It costs next to nothing to run, and coturn does both jobs.
- **`RTC_STUN=none`:** no third party at all. Works on the same network, and sometimes between homes with IPv6. **Most players in different homes will not connect.** They are told so and the game carries on.
- **STUN and TURN:** you need TURN when either player is on a strict network: offices, schools, many mobile carriers, some home routers. Without it those pairs do not connect, and no other setting helps; the game itself is unaffected. TURN carries the traffic, so budget for it: about 150 kbit/s each way for each pair, or about 3 Mbit/s in and out for a full room of six.
- **TURN only:** players never see each other's IP address, only the relay's. All traffic goes through you, it adds some delay, and without a working TURN server nobody connects.

## Cost to the game
Up to 240x180 at 15 fps and 120 kbit/s for each of one or two connections; 160x120 at 12 fps and 80 kbit/s each from three up. Voice is at most 24 kbit/s and close to nothing in silence. A full room sends about 0.5 Mbit/s from each player. When a line is poor or the game drops frames, video shrinks, then stops; voice stays. A hidden tab sends no picture. Setup messages are paced well inside the game server's flood limits.

## Checking
`node tools/test.mjs rtc` runs the unit tests. `node client/rtc/dev/check.mjs [section]` runs real connections with pretend cameras in headless Chrome and leaves screenshots in `shots/rtc/`. `node test/net-browser.mjs duel` does it in a real match, against a stand-in STUN server on this machine.
