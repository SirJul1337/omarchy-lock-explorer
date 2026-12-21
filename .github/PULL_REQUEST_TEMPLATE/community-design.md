<!-- community-design -->
<!--
Thanks for sending in a lock screen! The line above tells the bot to add the
`community-design` label, so keep it. The whole process is in COMMUNITY.md:
https://github.com/SirJul1337/omarchy-lock-explorer/blob/main/COMMUNITY.md
-->

## The design

**Name:**
**What it does, in a sentence:**

<!-- Drag a screenshot in here. For an animated design, a short GIF or video of it locked, typing, a wrong password and the unlock. -->

## Made with

- [ ] The designer
- [ ] By hand, starting from:
- [ ] Something else:

## What it reaches outside the lock screen

<!-- Tick what applies and say why it needs it. Leave all unticked if it only draws. -->

- [ ] Runs a program (`Process`, `execDetached`):
- [ ] Uses the network:
- [ ] Reads files:
- [ ] Opens links or other apps:
- [ ] Ships a shader (`.frag` and `.qsb`): <!-- The .frag goes in designs/shaders/ with a line in designs/shaders/build.sh; see designs/shaders/README.md. The maintainer rebuilds the .qsb with the pinned Qt, and the Shaders check fails until it matches that build. -->
- [ ] Plays video or audio:

## New text on screen

<!-- Any lock.tr("...") line that is not already in designs/Strings.js. The maintainer adds the translations. -->

## Checklist

- [ ] It is my own work, and I release it under the project's MIT license. Anything else in it (images, fonts, video) is listed here with its license:
- [ ] One design in this pull request: `designs/<Name>.qml`, an entry in `COMMUNITY` in `Designs.js` with my GitHub login as `author`, and `media/designs/<id>.jpg` at 640×360.
- [ ] The `import "../plugins/…"` line from `~/.config/omarchy/lock-designs` is removed.
- [ ] It follows the Omarchy theme's colors and font (or is seasonal).
- [ ] I have used it as my lock screen: correct and wrong password, Caps Lock, suspend and wake.
- [ ] Tried with a second monitor, or a portrait or ultrawide one: <!-- yes / no / which -->
- [ ] Tried with fingerprint, face or a security key: <!-- which, or none set up -->
- [ ] It only animates while `lock.animating` is true. CPU while locked, roughly: <!-- e.g. 2% on a ThinkPad T14 -->
- [ ] `node --test tests/*.test.cjs` and `bash extras/qml-syntax-check.sh` pass.

## Anything else

<!-- What you are unsure about, or would like feedback on. -->
