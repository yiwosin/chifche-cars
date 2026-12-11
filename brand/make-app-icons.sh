#!/bin/sh
# Builds the installable-app icons from public/icon.svg. Run from the repo root: sh brand/make-app-icons.sh  (needs rsvg-convert)
set -e
# Full-bleed square for Android "maskable" icons and the iPhone home screen: the gauge sits inside the safe zone.
cat > brand/app-icon-square.svg <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/>
<g transform="translate(9.6 9.6) scale(0.7) translate(1.5 0)"><path d="M45.2 20.4A17 17 0 1 0 45.2 43.6" fill="none" stroke="#dc2626" stroke-width="8.5" stroke-linecap="round"/>
<path d="M30.2 33.6 47 27" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round"/><circle cx="30.5" cy="33.5" r="4.6" fill="#ffffff"/></g></svg>
SVG
rsvg-convert -w 192 -h 192 public/icon.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 public/icon.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 brand/app-icon-square.svg -o public/icons/maskable-512.png
rsvg-convert -w 180 -h 180 brand/app-icon-square.svg -o public/icons/apple-touch-icon.png
rsvg-convert -w 32 -h 32 public/icon.svg -o public/icons/favicon-32.png
