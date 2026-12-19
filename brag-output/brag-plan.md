# Brag Plan: The Archivist

## What is this app?
An offline-first PWA that turns the public-domain library of sacred-texts.com into a candlelit "Citadel" you can browse, search and read with the network unplugged, plus an optional local-AI Archivist (Maeve or Cassian) who answers only from the mirrored corpus and shows her sources.

## The angle
A quiet, candlelit library film. The app is not a joke, and its own copy is already lovely ("A hush-lit archive of the world's sacred writings", "Every tradition has its room. Step inside."). So the video lets the Citadel speak in its own voice: gold on dark walnut, MedievalSharp titles, a hush. The surprise lands at the end: all of this, including the AI, runs on your own machine. No server. No cloud. No telemetry.

## Hook (first 2-3 seconds)
Near-black walnut ground with a single warm glow. "The Archivist" writes itself in letter by letter in MedievalSharp gold, then the welcome line settles under it: *A hush-lit archive of the world's sacred writings.*

## Key moments (the middle)
- The Citadel Floorplan: the real room cards (The Hall of the Vedas · 139, The Lotus Hall · 195, The Hermetic Chamber · 175, The Riverhouse, The Synaxis, The House of Wisdom…) arrive one by one, and the header counter reads "509 texts in residence".
- The Citadel Atrium: a question gets typed into "Ask the archive...", Maeve answers, and the "Books in these passages" source chip appears under her reply with "✦ Save to Archive".
- The offline promise as the payoff: "No server. No cloud. No telemetry."

## Outro / punchline
"The Archivist" holds center with the app's own subtitle, *Offline AI Companion for Sacred Literature*. The tiny bell-jar Familiar glimmers in a corner for anyone who lingers (the app's own hidden easter egg), then the frame holds in silence.

## User flow worth showing
1. Enter the Citadel: the floorplan of rooms (browse).
2. Ask the Archivist a question in the Atrium chat (key action).
3. Get an answer grounded in the corpus, with the source books listed underneath (result).

## Tone
- Preset: polished
- Creative direction: hush-lit candlelit library film
- Interpretation: few scenes, long settled holds, slow crossfades and blur swaps, nothing bouncy; the gold glow and the product's own copy do the work.

## Format: landscape — 1920x1080
## Duration: 22.5 seconds

## Visual identity (from the project)
- Background: #2d1b0e (parchment-900), with #1a0f06 (parchment-950) for deep shadows and #3d2b1f for cards
- Accent: #c9a959 (gold), #e0c878 (gold light)
- Text: #f4e4c1 (parchment-100)
- Display font: MedievalSharp (bundled in the app via @fontsource; ship the woff2)
- Body font: Georgia in the app; use EB Garamond (bundled with Hyperframes) as the nearest serif
- Strongest visual element: gold-bordered parchment cards on dark walnut (`.parchment-card`, `.category-card`), the ✸ ✸ ✸ ornament divider, and the gold glow on titles

## Share copy (draft)
Introducing The Archivist: a hush-lit archive of the world's sacred writings that runs entirely offline, with a local AI librarian who answers only from the books. No server. No cloud. No telemetry.

## Audio direction
- Role: warm bed with sparse professional accents
- Music: happy-beats-business-moves-vol-12-by-ende-dot-app.mp3 (steady and clean)
- Music treatment: enter at 0, volume ~0.30, 0.8s fade-in, ~1.5s fade-out under the final hold
- Music cue guidance: bundled preset read (`assets/music/cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.json`, ~110 BPM, beats ~0.545s apart). Strong cues to target: 8.74s (the "509 texts in residence" counter settles), 13.11s (the source chip lands under Maeve's reply), 19.66s (the outro title lands; moved from 17.47s when the chat scene grew to 8.1s so the reply is readable). Beat-grid window for the room cards: 5.34–8.19s. Cards are non-reading accents, so one card per beat is fine; the room names stay readable because the full grid holds afterward.
- Audio-reactive treatment: subtle; music RMS breathes the warm candle glow behind the title and the card grid. No waveform or visualizer graphics.
- SFX posture: sparse; motion-matched; polished restraint
- Audio-coupled moments: per-character key ticks while the question types; soft card accents on the first and last room card; a soft impact when the answer's source chip lands; one bell on the outro title
- Restraint rule: no stacked hits, no bright or glassy repeats; SFX never louder than the bed's character calls for

## Storyboard

### Scene 1 — Hook: the title — 4.4s
Dark walnut ground (#1a0f06 → #2d1b0e radial), soft gold glow center. "The Archivist" in MedievalSharp gold, letter by letter (~0.07s apart, slight blur), then holds. Under it, the ✸ ✸ ✸ ornament, then the line *A hush-lit archive of the world's sacred writings.* fades in whole and holds ≥2.2s (8 words).
Sequential/interaction: title letters arrive one by one
Audio intent: the hush before the doors open; music swells in gently
Audio-coupled idea: one soft warm accent as the subtitle settles
Music: bed fades in
Transition mood: soft → Scene 2 (blur swap; the glow stays)

### Scene 2 — The Citadel Floorplan — 4.9s
The app's real browse screen, recreated: header "The Archivist" / "Offline AI Companion for Sacred Literature" with "509 texts in residence" at the right, title "The Citadel Floorplan", the line *Every tradition has its room. Step inside.*, and a 4×3 grid of room cards with glyphs and tradition labels. The twelve cards arrive one by one on the beat grid, then the full grid holds ~1s. The counter settles last, on the strong cue.
Sequential/interaction: yes; 12 room cards arrive one by one (beat-grid 5.34→8.19s), counter settles at 8.74s
Audio intent: the library opening up around you
Audio-coupled idea: soft card accent on the first and last card
Transition mood: soft crossfade → Scene 3

### Scene 3 — The Citadel Atrium — 8.1s
The real chat view: header "🕯️ The Citadel Atrium", Maeve / Cassian persona toggle with Maeve active, the parchment message panel, and the "Ask the archive..." input with a Send button. The question *"Read me something curious about the dawn."* (one of the app's own suggested prompts) types into the input; Send is clicked; the user bubble appears; "Maeve is thinking..." flickers briefly; Maeve's reply arrives, short and in her voice, about the Vedic Dawn, Ushas. Then the "📖 Books in these passages:" chip appears (Hinduism · A Vedic Reader (Excerpts)) beside "✦ Save to Archive". A caption over the bottom third: *Answers only from the archive.*
Sequential/interaction: yes; typed question, simulated click on Send, reply, source chip
Audio intent: intimate, a conversation at the central desk
Audio-coupled idea: key ticks on typing, a click on Send, a soft impact when the source chip lands (13.11s)
Transition mood: soft crossfade → Scene 4

### Scene 4 — Outro: the offline promise — 5.1s
Back to the dark ground and glow. Three short lines land one after another and hold together: *No server.* / *No cloud.* / *No telemetry.* They give way to "The Archivist" (MedievalSharp, gold glow) landing on the strong cue at 19.66s, with *Offline AI Companion for Sacred Literature* under it, held ≥2s. A tiny bell jar with a single gold spark glows faintly in the lower right corner.
Sequential/interaction: three promise lines one by one (held together ≥1.2s)
Audio intent: confidence and quiet; the bell rings over the bed, then the music fades out under the hold
Audio-coupled idea: one bell on the title landing
Transition mood: end on a hold

**Music mood for this video:** steady, warm, understated
**Audio summary:** a clean bed fades in under the title, picks up a gentle pulse under the card grid and the chat, then a single bell lands the outro title and the bed fades out under the final hold.

## Notes on grounding and privacy
- All on-screen product copy is quoted from the project: README, WelcomeOverlay, CategoryBrowser/floorplan.js, ArchivistChat and the screenshots in docs/.
- Maeve's reply is a fictional stand-in for a live model answer (no model runs during the video). It stays inside what the bundled Hindu corpus covers (the Vedic dawn goddess, Ushas) and claims nothing about the product.
- No personal data appears; the only "user" content is one of the app's own suggested prompts.
