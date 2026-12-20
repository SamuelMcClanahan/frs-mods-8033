# Team 8033 "John Dumper" in FRS Mods

This branch adds Highlander Robotics' robot (8033) to the mod as a fourth custom robot. It uses the in-game robot 7558 as its base (same layout), with 8033's own numbers and its CAD model drawn on top.

## Where things are

| What | File |
|---|---|
| Specs (capacity, fire rate, intake rate, speed, shoot-on-move, colours, bumper numeral) | `mods/robot-overrides-8033.json` |
| Renderer (draws the CAD model, nets, hides the base robot) | `mods/dumper-render.js` |
| Model the game loads | `mods/preview-8033/robot-8033.json` and `.bin` |
| Model builder (from an Onshape glTF export) | `tools/robot-build-8033.js` |
| Bumper numeral tracers | `tools/numeral-from-font.js`, `tools/numeral-from-image.js` |
| Flywheel spin-up simulation | `tools/spinup-sim-8033.js` |
| Scripts in this folder | game-file download, headless Firefox test, local preview server |

Physics still uses 7558's geometry; only the listed numbers differ.

## Rebuild after a game update

The game's script files change with every update, so the patches have to be rebuilt. Needs Node and Python 3. Run from the repo root.

```
mv site-js-live site-js-old-$(date +%s)        # stale files would match the same anchors
python3 -I team-8033/crawl.py "$PWD/site-js-live" "$PWD/cache"
node tools/mod-build.js
RELEASE=1 EXT_VERSION=0.8.8 EXT_SHELL=8033 node tools/build-diff-extension.js
```

Since mid-December 2026 the game's site answers plain HTTP clients with a bot check (HTTP 403), so `crawl.py` saves nothing. Do not work around the check; the game files then have to come from a browser session of your own, or wait for the upstream project to publish rules for the new build.

`EXT_SHELL=8033` keeps the upstream project's published rules from replacing these. If `mod-build.js` stops with "expected 1 match", the game changed that piece of code and the anchor in `tools/mod-build.js` needs updating.

The built extension is in `mods/extension` (not committed). In Firefox: `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `mods/extension/manifest.json`.

Only when the CAD changes:

```
node --max-old-space-size=12000 tools/robot-build-8033.js "/path/to/Full Bot Assm.gltf"
```

## Test

```
mkdir -p shots
python3 -I team-8033/bidi.py "/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox" "$PWD/mods/extension" "https://rebuilt.frsim.com/" 8 team-8033/steps.json
```

It opens the game in headless Firefox with a throwaway profile, picks 8033, starts a match and checks each step. It ends with `RESULT: passed` and exit status 0 only when the mods status is ok, the 8033 card was found, the model loaded with no errors and the match started with 8033. Anything else, including the browser closing early, prints `FAIL:` lines and exits with status 1. The checks are the fourth item of each step in `steps.json`.

`node team-8033/preview-proxy.js 8033` serves the game on `http://localhost:8033` with the mod injected, for browsers that cannot load extensions. It is read-only (GET and HEAD) and guest play only.

## Rules kept from the upstream project

- Scores made with a mod robot are never submitted; the result guard stays on.
- Game files (`site-js-*`, `mods/patched`, `mods/extension`) are not committed.
