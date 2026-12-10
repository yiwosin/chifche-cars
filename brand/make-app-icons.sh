#!/bin/sh
# Builds the installable-app icons from public/icon.svg. Run from the repo root: sh brand/make-app-icons.sh
set -e
TAG='<g transform="translate(4 14) scale(0.875)">'"$(sed -e 's/.*<g transform="translate(4 14) scale(0.875)">//' -e 's/<\/svg>$//' public/icon.svg)"
# Full-bleed square (Android "maskable" and iPhone home screen): the logo sits inside the safe zone.
printf '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#dd6652"/><g transform="translate(9.6 9.6) scale(0.7)">%s</g></svg>' "$TAG" > /tmp/chifche-full.svg
rsvg-convert -w 192 -h 192 public/icon.svg -o public/icons/icon-192.png
rsvg-convert -w 512 -h 512 public/icon.svg -o public/icons/icon-512.png
rsvg-convert -w 512 -h 512 /tmp/chifche-full.svg -o public/icons/maskable-512.png
rsvg-convert -w 180 -h 180 /tmp/chifche-full.svg -o public/icons/apple-touch-icon.png
rsvg-convert -w 32 -h 32 public/icon.svg -o public/icons/favicon-32.png
cp /tmp/chifche-full.svg brand/app-icon-square.svg
