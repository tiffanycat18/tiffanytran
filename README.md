# Tiffany Tran — Portfolio

Static site (HTML + CSS + a little JS). There's no build step. Open `index.html` in a browser, or run:

```bash
python3 -m http.server
```

and visit http://localhost:8000.

## Files

| File | What it is |
|---|---|
| `index.html` | The page: 10 project screens, then the About section at the end |
| `styles.css` | All styles and breakpoints |
| `main.js` | INDEX menu toggle, the ABOUT highlight, and the project slideshows |
| `film.html` | The Film page (INDEX → Film) |
| `film.js` | The film's full-screen playback and the frame gallery |
| `assets/placeholders/film/` | Stand-in film and frames (replace with your own) |
| `assets/` | Put your images and videos here |
| `assets/placeholders/video.mp4` | Stand-in video used in the empty video slots |
| `images/` | Your photos and videos, web-sized |
| `originals/` | Your full-size originals, kept untouched (the page doesn't load them) |
| `tools/optimize-media.py` | Shrinks new photos and videos for the web (see below) |

## Swapping in real content

- **Signature:** save the handwritten signature as `assets/signature.png`, ideally a transparent PNG. Until that file exists, a cursive font shows "Tiffany Tran" in its place.
- **Project slideshows:** each project's `<div class="carousel__stage">` holds its slides, in order. Every project starts with 10 slots: the cover image (where there is one), grey `Photo 02`… placeholders, and the stand-in video in slots 03 and 07. Replace each one with your own:

  ```html
  <img src="assets/project-01/02.jpg" alt="Short description" loading="lazy">
  <video src="assets/project-01/03.mp4" muted playsinline preload="metadata"></video>
  ```

  Add or delete lines freely; the `1/10` counter counts them for you. Photos and videos keep their own shape and are never cropped (export photos with the long side around 2000px). Save video as `.mp4` (H.264); `.mov` doesn't play in every browser. Keep the `muted` attribute: browsers only autoplay video without sound.
- **Keeping the site fast:** after adding new photos or videos, run

  ```bash
  python3 tools/optimize-media.py
  ```

  from this folder (it needs Python with Pillow, and ffmpeg). For every file the page uses, it resizes photos to 2000px on the long side and saves them as high-quality JPGs. It re-encodes videos so they start playing straight away, at about a quarter of the size, and removes their audio track. It also writes each slide's width and height into `index.html`. The original files are moved to `originals/` (same folder structure), never deleted. Files it already optimised are skipped, so it's safe to run again.
- **Portrait:** inside `<figure class="about__portrait placeholder">`, replace the `<img>` `src`.
- **Text:** edit "Project Name", "2047" and the description in each `<section class="project">`.
- **Instagram:** change `href="https://www.instagram.com/"` in the About section to your profile URL.
- **INDEX links:** the Design / Film / Photography / Gallery links are `href="#"` for now. Point them at the real pages, e.g. `href="film.html"`, once those pages exist.
- **Add or remove projects:** copy or delete a whole `<section class="project">…</section>` block.

## Film page (`film.html`)

Works like the main page: each screen is one full screen, with the same ABOUT / INDEX, © line and signature. ABOUT goes to the About section on the main page.

1. **The film:** a silent, looping preview with rounded corners. Clicking it plays the film full screen from the start, with sound and the usual controls (play/pause, timeline, volume). Leaving full screen (Esc, or the button in the controls) returns to the silent loop. On iPhone it opens in the phone's own video player.
2. **The frames:** a grid of the film's stills, sized to fit one screen (4 columns on desktop, 2 on phones, scrolling there). Clicking a still shows it large in the same place, with a small CLOSE above its top-left corner to return to the grid. Every enlarged still is shown at the same size, in the shape of the first still (a still of a different shape is trimmed slightly at the edges, as in the grid). Esc, or a click beside the picture, also returns.
   - While a still is large, it works like the slideshows: on desktop the cursor becomes the small ← / → arrow, so click the left half for the previous still and the right half for the next. The arrow keys work too. On phones, tap the left or right half, or swipe. It loops round at either end, with the same soft crossfade (about 0.7s).

To use your own files:

- **Film:** change the `<video>` `src` (and `width` / `height` to the video's size). Keep `autoplay muted loop playsinline`.
- **Stills:** one `<img>` per frame inside `<div class="film-grid">`, in order. Add or delete lines freely. Every cell takes the shape of the first still.
- **Text:** edit the title, year and description on both screens.
- Then run `python3 tools/optimize-media.py` (see above) so the new files are web-sized.

For another film, copy both `<section>` blocks and give them new `id`s.

## Responsive behaviour

| Width | Layout |
|---|---|
| ≥ 1280px | Desktop, as in the Figma frame |
| 768–1279px (tablets, iPads) | Same desktop layout, scaled down |
| < 768px (phones) | Mobile layout: the signature, ABOUT / INDEX and footer stay fixed |
| ≥ 430px | Large phones: slightly larger type |
| < 380px | Small phones: tighter spacing, and the project text stacks into one column |

On every size, each project fills one screen. ABOUT, INDEX and the © line stay fixed in place. Clicking ABOUT scrolls to the About section at the end of the page.

## How the slideshows behave

- Each project plays as a slow, looping slideshow, but only while it's on screen. After the last slide it goes back to the first, until the visitor scrolls to the next project.
- **Desktop:** over the picture the cursor becomes a small hairline arrow, ← on the left half and → on the right half. Click to go back or forward. The arrow keys work too.
- **Phones:** tap the left half of the picture to go back, the right half for the next one. A tap anywhere else on that project's screen also shows the next one. Swiping left and right works too.
- **Videos** play silently with no controls, and fade into the next slide when they finish. Clicking or tapping a video changes the slide like a photo.
- **Fade:** a simple crossfade of about 1 second. The next picture fades in while the current one fades out a quarter-second behind it, so the white page doesn't flash through and the two pictures are never seen layered for long. After a click or tap it takes about 0.7s. A video only starts fading in once its first frame is ready, so it never appears as an empty box.
- **Timing** (set at the top of the slideshow code in `main.js`, `TIMING`):
  - Each photo stays fully visible for **4s**, about **5s per slide** including the fade. That's the rhythm people already know from Instagram Stories and most slideshows, quick enough that visitors notice it moves on by itself.
  - The picture showing when a project scrolls into view stays **5s**, a moment longer to start reading the title and description.
  - A video stays for as long as it runs.
- It stops when the browser tab is hidden.
- **Reduced motion:** if a visitor's device is set to reduce motion, the slideshow doesn't advance on its own; they click or tap through it instead.
- **Loading:** when the page opens, only the first project's first photo and the fonts download straight away. A project's first few slides start loading when it is about one screen away. After that, the next two slides load while the current one is showing, so photos and videos appear without waiting and visitors never download a whole slideshow they don't watch.
