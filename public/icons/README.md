# App icons

Made 2026-12-05 from the new "FB" mark Carl sent (white F/B with cyan
bars on black, 2000x2000 PNG). Replaces the 2026-10-05 FITNESS BLUEPRINT
wordmark icons. Cropped around the logo's bounding box with Pillow:

- `icon-192.png`, `icon-512.png` — logo fills ~80% of the width, so it
  reads at home-screen size.
- `icon-maskable-512.png` — logo at ~55% so the whole mark sits inside
  Android's 80% safe circle for round/squircle masks.
- `src/app/apple-icon.png` (180, iPhone home screen) and
  `src/app/icon.png` (browser tab) — same framing as icon-512; Next.js
  links them automatically from the app folder.

Black background to match the app (theme_color #000000). To redo them,
centre a square on the new logo's non-black area at those fill ratios.
