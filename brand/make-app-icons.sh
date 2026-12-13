#!/bin/sh
# Builds the installable-app icons from public/icon.svg. Run from the repo root: sh brand/make-app-icons.sh  (needs rsvg-convert)
set -e
# Full-bleed square for Android "maskable" icons and the iPhone home screen: the mark sits inside the safe zone.
cat > brand/app-icon-square.svg <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1e293b"/>
<g transform="translate(9.6 9.6) scale(0.7)"><g transform="translate(32 33.5) scale(0.88) translate(-32 -32)"><path d="M48.1 18.5A21 21 0 1 1 33.5 11.05" fill="none" stroke="#dc2626" stroke-width="6" stroke-linecap="round"/><path d="M38.4 4.9 46.2 11.6 37.6 16.9Z" fill="#dc2626" stroke="#dc2626" stroke-width="1.8" stroke-linejoin="round"/><path d="M22.5 40.5V24.5L32 34l9.5-9.5v16" fill="none" stroke="#ffffff" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/></g></g></svg>
SVG
rsvg-convert -w 192 -h 192 public/icon.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 public/icon.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 brand/app-icon-square.svg -o public/icons/maskable-512.png
rsvg-convert -w 180 -h 180 brand/app-icon-square.svg -o public/icons/apple-touch-icon.png
rsvg-convert -w 32 -h 32 public/icon.svg -o public/icons/favicon-32.png
