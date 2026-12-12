#!/bin/sh
# Draws the pictures and puts them in the app. ./pack.sh [names…]
cd "$(dirname "$0")" || exit 1
tmp=$(mktemp -d)
swiftc -O -swift-version 5 main.swift shots.swift -o "$tmp/art" 2>/dev/null || exit 1
ART_SRC=. "$tmp/art" "$tmp/pics" "$@" || exit 1
for f in "$tmp"/pics/*.png; do
  n=$(basename "$f" .png); d="../Feel/Assets.xcassets/Shop/$n.imageset"; mkdir -p "$d"; cp "$f" "$d/"
  printf '{"images":[{"filename":"%s.png","idiom":"universal"}],"info":{"author":"xcode","version":1}}\n' "$n" > "$d/Contents.json"
done
rm -rf "$tmp"
