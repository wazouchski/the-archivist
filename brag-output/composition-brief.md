# Hyperframes Composition Brief: The Archivist

## Objective
Create a short launch-style brag video for The Archivist.

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080, 30fps
- Duration: 22.5s

## Source Material
- Project root: the-archivist/
- Primary files read: README.md, ARCHITECTURE.md, app/tailwind.config.js, app/src/styles/medieval-theme.css, app/src/components/{WelcomeOverlay,CategoryBrowser,ArchivistChat,Familiar}.jsx, app/src/lib/{floorplan,personas,pet}.js, docs/screenshots/01-03
- Product name: The Archivist
- Tagline / strongest claim: "A hush-lit archive of the world's sacred writings." / "There is no server, no cloud, and no telemetry."
- Key UI or visual moment to recreate: the Citadel Floorplan room grid and the Citadel Atrium chat with its source chip
- Copy that must appear verbatim:
  - The Archivist
  - A hush-lit archive of the world's sacred writings.
  - Offline AI Companion for Sacred Literature
  - The Citadel Floorplan / Every tradition has its room. Step inside.
  - 509 texts in residence
  - Room names and labels: The Hall of the Vedas (Hinduism · 139), The Lotus Hall (Buddhism · 195), The Riverhouse (Egyptian), The Hermetic Chamber (Esoteric · 175), The Synaxis (Bible), The Cathedral (Christianity), The House of Wisdom (Islam), The Scriptorium (Judaism), The Veiled Chamber (Gnosticism), The Pillared Court (Classics), The Crossroads (Legends & Sagas), The Council Lodge (Native American)
  - The Citadel Atrium / Ask the archive... / Send / Maeve / Cassian
  - "Read me something curious about the dawn."
  - Maeve is thinking...
  - 📖 Books in these passages: / ✦ Save to Archive
  - No server. No cloud. No telemetry.

## Creative Direction
- Tone preset: polished
- Creative direction: hush-lit candlelit library film
- Interpretation: few scenes, long settled holds, blur swaps and soft crossfades, nothing bouncy
- Angle: let the Citadel speak in its own copy; the reveal at the end is that all of it, AI included, runs offline on your machine.
- Hook: "The Archivist" writes in letter by letter, then "A hush-lit archive of the world's sacred writings."
- Outro / punchline: No server. No cloud. No telemetry. → The Archivist / Offline AI Companion for Sacred Literature
- Avoid:
  - Generic SaaS language
  - Abstract filler visuals
  - Unrelated visual redesign

## Visual Identity
- Background: #2d1b0e (deep shadow #1a0f06, cards #3d2b1f)
- Text: #f4e4c1
- Accent: #c9a959 (light #e0c878, dark #8b6914)
- Display font: MedievalSharp (woff2 from @fontsource/medievalsharp, shipped in assets/fonts)
- Body font: EB Garamond (bundled; nearest to the app's Georgia)
- Visual references from the project: gold 1px-bordered parchment cards with soft dark shadow, ✸ ✸ ✸ ornament, gold text glow (text-shadow 0 0 8px rgba(201,169,89,.4)), the bell-jar Familiar SVG

## Storyboard
Use the storyboard in `brag-output/brag-plan.md` as the creative contract.

Scene summary:
1. Hook — 4.4s — title letter by letter, hush-lit subtitle
2. Citadel Floorplan — 4.9s — 12 room cards one by one, "509 texts in residence"
3. Citadel Atrium — 8.1s — typed question, Send, Maeve's reply, source chip, "Answers only from the archive."
4. Outro — 5.1s — No server. No cloud. No telemetry. → title + subtitle, bell jar glimmer

## Audio
- Audio role: warm bed with sparse professional accents
- Audio arc: fade in under the title, steady pulse under the middle, bell on the outro title, fade out under the hold
- Music: happy-beats-business-moves-vol-12-by-ende-dot-app.mp3
- Music treatment: volume 0.30, fade-in 0.8s, fade-out 1.5s
- Music cue guidance: bundled preset JSON; strong cues 8.74 / 13.11 / 19.66; beat grid 5.34→8.19 for the cards
- Audio-reactive treatment: subtle; RMS drives the central glow's opacity
- Audio-coupled moments:
  - Scene 3 typing — keypress-*.wav randomized
  - Scene 3 Send click — ui/click2
  - Scene 3 source chip — impactSoft_medium
  - Scene 2 cards — card-slide-1 on first and last
  - Scene 4 title — impactBell_heavy_000
- SFX analysis guidance: skills/brag/assets/sfx/sfx-analysis.md; prefer low-HF-risk files
- Exact SFX choice: chosen against the implemented animation
- Audio files: copied into `composition/assets/`

## Hyperframes Instructions
Hyperframes skills loaded from heygen-com/hyperframes (skills/hyperframes, hyperframes-cli, hyperframes-registry, media-use). Storyline step, SPEC.md, usage, history, feedback and REVIEW.md skipped as /brag directs; `check` is the gate. Creation and rendering stay local.
