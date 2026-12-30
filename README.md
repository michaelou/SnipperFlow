# Sniper Flow 2.0

Open **SniperFlow.html** directly in desktop Chrome or Edge with WebGL 2 enabled. The portable build includes the game, character model, artwork, audio, and fonts. It works offline. A mouse and keyboard are recommended.

## Version 2

The wide view shows the rifle, scope and supporting hand. Aim near a mark and right-click to raise the rifle. Hold the reticle over a person briefly for a name, role, range, payout and movement status. A red panel warns you about civilians.

The tracking camera follows the projectile and the resulting fall. Ragdolls and dropped radios stay on the dock until the next round. The freighter, cranes, forklift, water, gulls and smoke move during play. Turn off **Harbor radio** in Settings if you prefer the dock ambience alone.

## The Harbor

Pick any six of the ten marked targets. Watch for moving patrols, containers that block shots, and dockworkers in yellow helmets. Each civilian hit deducts $2,000 from the round, with the final payout floored at zero. Free Hunt has no time limit. Missions also offers a three-minute contract with a 25% completion bonus. Both modes give you 30 rounds.

| Input | Action |
| --- | --- |
| Mouse | Aim in the wide view or pan the scope |
| Right click or Q | Toggle the scope at the current aim point |
| Wheel | Adjust magnification |
| Left click | Fire |
| Hold Shift | Steady the scope |
| Hold Tab | Reveal bounties, even when markers are disabled |
| R | Reload |
| Space | Skip the bullet camera |
| Esc | Exit the scope first, then press again to pause |
| P | Pause from either view and access settings |

The camera defaults to hits worth at least $1,500. Settings also lets you play it on every successful mark or disable it. The timer stops during cinematics. A shot locks in the hit before the camera starts, so skipping has no effect on rewards.

### Payouts

| Mark | Base bounty |
| --- | ---: |
| Guard | $250 |
| Patrol leader | $500 |
| Arms dealer | $1,500 |
| High value | $3,000 |
| Elite | $5,000 |

Moving marks add 30% and shots beyond 105 m add 25%. A streak multiplies the third and fourth rewards by 1.5 and subsequent rewards by 2. A miss or civilian hit breaks the streak. Finish in exactly six shots to multiply the payout by 1.5.

Completed or expired rounds save automatically in browser local storage. Abandoning a mission discards the current round. Use earnings in Armory for permanent upgrades. Keep using the same browser profile and file location to retain progress. Clearing site data or using a private window can remove progress.

## Development

Use Node.js and npm. The Windows build was tested with Node 26 and Chrome.

- `npm ci` installs the locked dependencies.
- `npm run dev` starts the Vite development server.
- `npm run build` checks types, builds the site into `dist/`, and writes the portable `SniperFlow.html` at the project root.
- `npm test` exercises the portable file in a temporary browser profile with Playwright and installed Chrome. Set `CHROME_CHANNEL=msedge` to test with Edge.

The main menu and distant skyline use the two original plates described in [ART.md](ART.md). The dock, actors, vehicles, bullet, moving camera, scope, and hit detection are rendered and simulated locally. [Tevy's Casual Walker](https://tevy.dev/models/casual-walker) supplies the [CC0](https://creativecommons.org/publicdomain/zero/1.0/) rig, mesh, textures, and animation clips. The local GLB uses JPEG textures and Meshopt geometry. Role colors and equipment are applied at runtime. The game combines synthesized Web Audio effects with harbor ambience and fictional dispatch announcements generated with OpenAI Sound.
