# Community lock screens

Lock Screen Explorer has a **Community** tab: lock screens made by Omarchy users, sent in as pull
requests, read and tried by a maintainer, and shipped with the plugin to everyone who installs it.
Your name is on the card in the explorer and next to the thumbnail in the README.

Made something you like in the designer or by hand? This page is how it gets in.

- [What gets in](#what-gets-in)
- [Not ready for a pull request?](#not-ready-for-a-pull-request)
- [Send in a design, step by step](#send-in-a-design-step-by-step)
- [What the review looks at](#what-the-review-looks-at)
- [After it is merged](#after-it-is-merged)
- [For maintainers](#for-maintainers)

## What gets in

A community design is one `.qml` file, a thumbnail and one entry in `Designs.js`. To be merged it
has to:

- **Be yours to give.** Your own work, released under the project's [MIT license](LICENSE). Images,
  fonts or video you did not make need a license that allows it, named in the pull request. No
  logos, characters or artwork from games, films or brands. The Omarchy logo is fine.
- **Follow the theme** unless it is seasonal: use `Commons.Color.lock.*` and the theme's font,
  so it looks right on every Omarchy theme, not only yours.
- **Keep the lock screen a lock screen.** Typing reaches the password field, a wrong password is
  shown, and fingerprint, face and security key hints still have somewhere to appear (see
  `PasswordField` and `LockInput` in [Your own designs](README.md#your-own-designs)).
- **Stay light.** It sits on screen for hours. Animate only while `lock.animating` is true, prefer
  `Animation`s and retained items over a `Canvas` repainted every frame, and keep shaders at
  reduced size. A design that keeps a laptop's fan going will be asked to slow down.
- **Work on any monitor.** No fixed pixel positions: anchor to the edges or the middle, size from
  `width` and `height`, and check a portrait and an ultrawide screen if you can (the explorer's
  preview fits the design to each monitor).
- **Ask for nothing it does not need.** Running programs, the network, reading files and opening
  links are allowed when the design needs them (Weather and System do), but they are read with
  extra care, and the reason goes in the pull request.

Designs that are close to a built-in one are welcome if they do something the built-in does not.
One idea per pull request: three designs are three pull requests, so one can be merged while
another is still being worked on.

## Not ready for a pull request?

- **Just want to show it off?** Post a screenshot in
  [Show your lock screen](https://github.com/SirJul1337/omarchy-lock-explorer/discussions/32).
  A link to the `.qml` file lets others drop it into `~/.config/omarchy/lock-designs/`.
- **Have an idea but not the code?** Open a
  [design idea](https://github.com/SirJul1337/omarchy-lock-explorer/issues/new?template=design-idea.yml)
  with a sketch or a description. Someone may build it, or you can come back with a pull request.
- **Stuck halfway?** Open the pull request as a **draft** and say where you are stuck. Drafts get
  feedback too.

## Send in a design, step by step

You need a GitHub account, git, and Omarchy with Lock Screen Explorer installed.

### 1. Build it

Either way works:

- **The designer.** `D` in the explorer, arrange the pieces, Ctrl+S. It lands in
  `~/.config/omarchy/lock-designs/` and under the explorer's Custom nav.
- **By hand.** `C` on a built-in design copies it there and opens the editor; `N` starts from a
  blank one. See [Your own designs](README.md#your-own-designs) for what a design gets to work
  with (`passwordText`, `failedAttempts`, `now`, `displayName`, `Avatar` and the rest).

Use it as your own lock screen for a few days. Lock, unlock, get the password wrong, suspend and
wake, plug in a second monitor. That is the best review it will get.

### 2. Fork and add the file

Fork [SirJul1337/omarchy-lock-explorer](https://github.com/SirJul1337/omarchy-lock-explorer), clone
your fork, and make a branch:

```bash
git clone https://github.com/YOUR-LOGIN/omarchy-lock-explorer.git
```

```bash
cd omarchy-lock-explorer && git switch -c community/word-clock
```

Copy your design into `designs/`, named in PascalCase after the design:

```bash
cp ~/.config/omarchy/lock-designs/WordClock.qml designs/WordClock.qml
```

Then, in the copied file:

- **Remove the import line** `import "../plugins/io.github.sirjul1337.lock-explorer/designs"`.
  Files in `designs/` already see `DesignBase`, `PasswordField`, `Wallpaper` and the rest.
- Remove the `// Customized copy of …` or `// New design …` comment at the top, and put a line or
  two there instead saying what the design is and that it is yours.
- A designer-made file keeps its `// designer:1:` line; that is fine.
- **Text on screen:** `lock.tr("...")` translates through `designs/Strings.js`, and the tests fail
  on a line that is not in it yet. Use the lines that are already there where you can (`Locked`,
  `Enter password`, the dates), and list any new ones in the pull request; the maintainer adds
  the translations.

### 3. Add it to the catalog

Open `Designs.js` and add your design to the `COMMUNITY` list:

```js
var COMMUNITY = [
  { id: "wordclock", file: "WordClock.qml", name: "Word Clock",
    description: "The time spelled out in words", tags: ["community", "clock", "type"],
    author: "your-github-login", pr: 0 },
]
```

| Field | What goes in it |
|---|---|
| `id` | Lowercase letters, digits and dashes. Not starting with `my-` (those are people's own designs). |
| `file` | The file you added to `designs/`. |
| `name` | What the explorer shows, up to 24 characters. |
| `description` | One line, up to 100 characters, saying what it does rather than how. |
| `tags` | `"community"`, plus any of `minimal`, `cards`, `clock`, `type`, `dark`, `fun`, `motion`, `reactive`, `seasonal`. People search by these. |
| `author` | Your GitHub login, without the `@`. Shown on the card as "by @you" and searchable. |
| `pr` | Leave `0` until you open the pull request, then put its number in (or leave it to the maintainer). |
| `anim` | `true` if it moves. |

The maintainer adds a `reviewed` list during review if the design runs programs, uses the
network or reads files; leave that out.

### 4. Add a thumbnail

The README shows every design at 640×360. Make yours from the real thing: set your Omarchy theme
to something common (the default Tokyo Night is a good choice), then

```bash
omarchy-shell lock rescanDesigns && omarchy-shell lock previewDesign my-wordclock
```

wait for it to settle, take a screenshot of that monitor with `grim`, close the preview with Esc,
and scale it down:

```bash
magick shot.png -resize 640x360^ -gravity center -extent 640x360 -quality 85 media/designs/wordclock.jpg
```

The file is `media/designs/<id>.jpg`, under 200 KB. A short video of it in motion (a GIF or MP4
attached to the pull request, not committed) helps a lot for animated designs.

### 5. Check it

```bash
node --test tests/community.test.cjs
```

```bash
node --test tests/*.test.cjs
```

```bash
bash extras/qml-syntax-check.sh
```

`community.test.cjs` checks the entry, the file and the thumbnail, and tells you what to change.
Then install your fork's branch over the plugin and try it the way everyone else will get it:

```bash
cp designs/WordClock.qml Designs.js ~/.config/omarchy/plugins/io.github.sirjul1337.lock-explorer/ --parents && omarchy restart shell
```

Your design should now be under **Community** in the explorer.

### 6. Open the pull request

Push the branch and open a pull request against `main` using the community design template:

```bash
git push -u origin community/word-clock
```

Then open
`https://github.com/SirJul1337/omarchy-lock-explorer/compare/main...YOUR-LOGIN:community/word-clock?expand=1&template=community-design.md`
(or pick **Compare & pull request** on GitHub and add `&template=community-design.md` to the
address). Fill in the template, attach the screenshot or video, and put the pull request's number
into `pr` in `Designs.js` with one more commit.

The pull request gets the **`community-design`** label automatically, which is how maintainers
find and sort submissions.

## What the review looks at

Every community design is read line by line before it is merged, because a lock screen design runs
inside the shell and sees what is typed into the password field. The review covers:

1. **Safety.** What the code can reach: programs it runs, network requests, files it reads. Each of
   these must have a reason and be named in the entry's `reviewed` list by the maintainer, and the
   tests fail until it is. Typed text is never logged, sent anywhere or written to disk.
2. **The lock screen still works.** Password, wrong password, Caps Lock, keyboard layout,
   fingerprint, face and security-key hints, the eye button, a second monitor, suspend and wake.
3. **Cost.** CPU and GPU while locked and while the screen is blanked.
4. **Themes and screens.** A light and a dark Omarchy theme, a portrait or ultrawide monitor, the
   larger size and reduce motion settings.
5. **Licensing and credit.** Everything in it can be shipped under MIT, and anyone whose work it
   uses is credited.

Expect a first reply within about a week. Changes are asked for in the review, not made silently;
if the maintainer fixes something small themselves, they say what. A design that is not a fit is
closed with the reason, and is still welcome in
[Show your lock screen](https://github.com/SirJul1337/omarchy-lock-explorer/discussions/32).

## After it is merged

It ships in the next release. `omarchy plugin update` brings it to everyone, it appears under
**Community** in the explorer and the side panel, `/` finds it by name, tag or `@your-login`, and
it is listed with your name in the README and the release notes.

Bugs in a community design are reported like any other, and you are asked first if you want to fix
them. If you stop maintaining it, it stays as long as it keeps working.

## For maintainers

Labels:

| Label | Use |
|---|---|
| `community-design` | Added automatically to pull requests from the community design template (`.github/workflows/community-label.yml`) |
| `design-idea` | Ideas filed through the issue form, open for anyone to build |

Before merging:

- [ ] Read the whole file. Add `reviewed: ["process", "network", "files", "browser", "shaders", "video"]` (only the ones that apply) to the entry once each part is read.
- [ ] Run it as the lock screen for a while, with the checks in [What the review looks at](#what-the-review-looks-at).
- [ ] Translations for any new `lock.tr()` lines in `designs/Strings.js`.
- [ ] `pr` holds the pull request's number; thumbnail added to the README table under Community designs.
- [ ] Mention it, with the author, in the release notes.
