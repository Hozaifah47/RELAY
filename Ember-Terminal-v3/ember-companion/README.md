# Ember 3 · Terminal phoenix

Ember is a pixel phoenix for Relay's minimized window. It perches in a corner or flies along the lower edge of your desktop, glides between wingbeats and sheds fading sparks. Restoring the window removes the overlay. The GIF uses a charcoal grid and sample status messages for the preview. The actual overlay is transparent.

## Try it without modifying Relay

Extract the ZIP into a fresh folder and open `preview.html` in a browser. Use the buttons to switch modes, toggle the trail, swap sides or see a sample update. This offline preview runs on a canvas and cannot draw on other windows.

For a real desktop test, place the extracted `ember-companion` directory at the Electron project root. Run these commands from that root using the project's Node and Electron installations.

```sh
node --test ember-companion/tests/*.test.cjs
./node_modules/.bin/electron ember-companion/demo.cjs
```

Minimize the demo to see Roam. Restore it to change settings in the Ember menu. The demo uses simulated events. No agents run. The tests use a simulated Electron host. For integration give Codex the instructions in CODEX.md.

## Main process

Call this once after Electron is ready and you have a main window. Adjust the import to the module's actual path.

```js
const { attachPhoenix } = require('./ember-companion/index.cjs')
const ember = attachPhoenix(mainWindow, {
  mode: 'perch',
  corner: 'right',
  updates: true,
  trail: true,
  reduced: false,
  onError: error => console.error('Ember overlay failed', error)
})
```

- Call `ember.configure({ mode: 'roam' })` for flight, `{ mode: 'off' }` to disable, or `{ mode: 'perch', corner: 'left' }` to change corners. Settings are held in memory. Save preferences in the host.
- Call `ember.update('testing')` when actual tests start. Other valid codes are `idle`, `working`, `passed`, `review`, `done`, `paused`, `failed`, `blocked`, and `offline`. Unknown values return false. Only fixed short messages are shown. Review and blocked messages last nine seconds. Others last 4.5 seconds.
- Set `updates: false` to mute bubbles or `trail: false` to remove particles. Reduced motion keeps Ember still. The overlay also honors the system reduced motion preference.
- The controller disposes itself on window close. Call `ember.dispose()` for early teardown and remove any host event subscriptions.
- Target desktop is Ubuntu on Xorg with compositing. On detected Wayland sessions the overlay is disabled and `ember.available` is false. An optional `onFallback(text)` callback can route new statuses to the host while minimized. Hide-to-tray alone does not fire a minimize event.

## Packaging

Keep these files together with their relative paths intact.

- `index.cjs`, `preload.cjs`, `overlay.html`, `overlay.css`, `overlay.js`, `phoenix.js`
- `art/ember.png` containing 72 flight, 16 perch, 32 glide and 12 wing-opening frames per direction. The two sets keep the terminal prompt readable in both directions.

The TypeScript declaration is in index.d.cts. Rebuild the pre-rendered sprites with `node ember-companion/art/build.cjs` using only built-in Node modules. Exclude the generator, tests, browser preview, Electron demo and documentation from the app bundle. The companion ships no app icons or branding assets.
