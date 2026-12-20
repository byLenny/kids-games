# Små spel / Mini Games

Mini games for a 4-year-old, published as a single multi-file Claude artifact
(`index.html` plus scripts and pre-recorded mp3 voice lines). No reading is
needed: everything is spoken aloud in Swedish or English, with a small
caption for the adult. There are no scores or failure states.

Games: color mixing, tower stacking (Matter.js physics), count the animals and
shadow match. Live artifact: https://claude.ai/artifact/UA5RWknmeX4itD1SdhgSfP

## Layout

- `site/` - the artifact source: `index.html`, `style.css`, `app.js` (core:
  voice, sound effects, router, parent panel), `games/<game>.js`, and
  `lines.json` (generated, see below).
- `build_audio.py` - single source of truth for every spoken line. It writes
  `site/lines.json` and generates any missing `site/audio/<id>-<lang>.mp3`.
  Existing files are skipped, so delete a file to regenerate it, or drop your
  own recording in with the same name.
- `requirements.txt` - Python deps for `build_audio.py`.

`site/audio/` is committed (about 150 small mp3s) so the exact voices are
preserved and `site/` can be published as-is. `build_audio.py` only generates
missing files, so it never overwrites them.

## Voices

Microsoft Edge neural TTS through `edge-tts`, the same voices as the word
translation artifact:

| Language | Voice | Rate |
| --- | --- | --- |
| Swedish (`sv-SE`) | `sv-SE-SofieNeural` | -10% |
| English (`en-US`) | `en-US-JennyNeural` | -10% |

`edge-tts` needs outbound access to `speech.platform.bing.com`. In a cloud
session that host must be on the environment's network allowlist, and the
request must go through the session proxy (`build_audio.py` reads
`HTTPS_PROXY` and passes it as `--proxy`).

Earlier attempts that were dropped: Piper `sv_SE-nst-medium` (poor Swedish)
and Meta MMS-TTS-swe (flat). The page falls back to browser speech synthesis
if an mp3 is missing.

## Levels and URL options

Every game has three levels (the dots at the top left inside a game; the choice is remembered per game).
The page also reads options from the URL, so a bookmark or home-screen shortcut can start the way you want:

- `?lang=sv` or `?lang=en` sets the language.
- `?fs=1` goes fullscreen on the first touch (browsers only allow fullscreen after a tap).

Example: `https://bylenny.github.io/kids-games/?lang=en&fs=1`. The URL is updated when you change language or fullscreen.

## Scripts

- `scripts/setup.sh` - one-time: creates `venv/` and installs `edge-tts` (needs
  `python3` and `ffmpeg`).
- `scripts/build-audio.sh` - writes `site/lines.json` and generates the missing
  voice mp3s. `scripts/build-audio.sh --force tower_win mix_pick` regenerates
  those lines in both languages.
- `scripts/serve.sh` - serves `site/` at http://localhost:8000 for testing.

## Build and publish

```sh
scripts/setup.sh
scripts/build-audio.sh
```

Then publish `site/` (including `audio/`) as a multi-file artifact with the
`publish_files` tool, one `as`/`path` entry per file. Preview locally with
`python3 -m http.server -d site`.

## GitHub Pages

`.github/workflows/pages.yml` deploys `site/` to
`https://bylenny.github.io/kids-games/` on every push to `main` that touches
`site/`. The site only uses relative URLs, so it works under that sub-path.
One-time setup: Settings > Pages > Source: **GitHub Actions**. Pages sites are
public, and on a free plan Pages needs a public repository.

## Adding a game

1. Add its spoken lines in `build_audio.py` (or in a `lines_more.py` next to
   it that defines `add_more(add, cap)`), then rerun the script.
2. Create `site/games/<id>.js` that registers `KG.games.<id>` with `id`,
   `nameLine`, `color`, `dark`, `icon` (SVG string), `howto: {sv, en}`,
   `start(el)` and `stop()`.
3. Add a `<script>` tag for it in `site/index.html`.

Say lines with `KG.say(id)` (resolves `true` when finished, `false` if it was
interrupted) and use `KG.sfx.*` for synthesized sounds.

## License

The code is licensed under the GNU Affero General Public License v3.0 or
later (`AGPL-3.0-or-later`, see `LICENSE`). If you run a modified version as a
web service you must offer its source to its users; the parent panel links
here for that reason.

- `site/lib/matter.min.js` is [Matter.js](https://brm.io/matter-js/) 0.20.0
  (MIT license, see the banner in the file).
- The spoken lines in `site/audio/` were generated with Microsoft Edge neural
  voices through `edge-tts`. The AGPL covers the code; check Microsoft's terms
  before reusing those audio files outside this project.
