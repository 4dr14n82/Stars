---
name: stars-android
description: Build the Stars APK, install it on the phone, and back up, unlock or restore the game save on the phone (tools/phone-save.py).
---

# Android: APK and the phone save

Use this workflow to build the debug APK, install it on the connected phone, or change the game save on the phone.
Read `AGENTS.md`. The APK wraps the same `www/` directory through Capacitor 9.

## Phase 1: Prepare

1. Check the phone with `adb devices`. After reconnecting it is often `unauthorized`; ask the user to accept the USB debugging
   prompt, then wait with `adb wait-for-device`.
2. `tools/phone-save.py` uses `ANDROID_SERIAL` (defaults to the user's phone) and the package `app.stars.game`.
   Another device in `adb devices` is not necessarily a phone; do not install anything on it.
3. Do not edit `android/app/src/main/assets/public/`: it is a copy generated from `www/`.

## Phase 2: Build and install

1. After a change in `www/`, bump `VERSION` in `www/sw.js`.
2. Build with `npm run apk` (runs `cap sync android`, builds with Gradle and JDK 21, copies `stars-debug.apk` to the repository root).
   When only the copied web files are needed, `npm run sync` is enough.
3. Back up the phone save before installing (Phase 3). Then run `npm run install-phone` (`adb install -r`, the save is kept).
4. After installing, start the game and check the change on the phone, or say what was not checked.

## Phase 3: The game save on the phone

The script connects to the WebView DevTools of the debug APK and reads or replaces `localStorage` `stars-progress-v1`.
After a write the page reloads, because the game keeps progress in memory.

```sh
python3 tools/phone-save.py backup backups/phone-save-<what>-<date>.json   # back up
python3 tools/phone-save.py unlock                                         # unlock every level
python3 tools/phone-save.py restore backups/<file>.json                     # restore
```

1. Always `backup` the current save before `unlock` and before `restore`. `backups/` is in `.gitignore`.
2. `restore` loses stars won since the backup; ask the user before overwriting them.
3. Investigating a bug needs only `backup` and reading the file; do not change the save unless asked.

## Completion checklist

- [ ] Changes are in `www/`, not in the generated Android assets; `VERSION` is bumped.
- [ ] The phone save was backed up before install, `unlock` and `restore`.
- [ ] The install went to the phone, not to another device in `adb devices`.
- [ ] No `*.apk` or build directories were committed.
