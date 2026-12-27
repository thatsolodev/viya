---
name: Liner Notes
colors:
  primary: "#B4E86A"
  on-primary: "#12100E"
  amoled-background: "#000000"
  amoled-surface: "#121212"
  amoled-text: "#F3EEE6"
  amoled-muted: "#A39B90"
  amoled-accent: "#B4E86A"
  amoled-divider: "#222222"
  light-background: "#FAF8F4"
  light-surface: "#EFEBE3"
  light-text: "#17140F"
  light-muted: "#66615A"
  light-accent: "#3F6B12"
  light-divider: "#E0DBD1"
typography:
  display: { fontFamily: Bricolage Grotesque, fontSize: 2rem, fontWeight: 700, lineHeight: 1.05, letterSpacing: -0.02em }
  title: { fontFamily: Bricolage Grotesque, fontSize: 1.25rem, fontWeight: 600 }
  body: { fontFamily: Instrument Sans, fontSize: 0.9375rem }
  meta: { fontFamily: Instrument Sans, fontSize: 0.75rem }
rounded: { sm: 4px, md: 10px, full: 999px }
spacing: { xs: 4px, sm: 8px, md: 16px, lg: 24px, xl: 40px }
components:
  play-button: { backgroundColor: "{colors.primary}", textColor: "{colors.on-primary}", rounded: "{rounded.full}", size: 44px }
  quick-tile-amoled: { backgroundColor: "{colors.amoled-surface}", textColor: "{colors.amoled-text}", rounded: "{rounded.sm}", height: 56px }
  quick-tile-light: { backgroundColor: "{colors.light-surface}", textColor: "{colors.light-text}", rounded: "{rounded.sm}", height: 56px }
  song-row-amoled: { backgroundColor: "{colors.amoled-background}", textColor: "{colors.amoled-text}", height: 64px }
  song-row-light: { backgroundColor: "{colors.light-background}", textColor: "{colors.light-text}", height: 64px }
  song-meta-amoled: { backgroundColor: "{colors.amoled-background}", textColor: "{colors.amoled-muted}" }
  song-meta-light: { backgroundColor: "{colors.light-background}", textColor: "{colors.light-muted}" }
---

## Overview
A record store: warm, editorial, hand-arranged. Album art is the main source of color.

## Colors
AMOLED uses true black (#000000) for the page. Light uses warm off-white. Green is only for play and active states. On light, use light-accent for green icons and text; primary is only a button fill.

## Typography
Tight, confident headings. Quiet metadata. Sentence case everywhere.

## Layout
Mobile-first, 16px side margins, 40px between sections. Neighboring sections differ in shape.

## Elevation & Depth
AMOLED: flat, no shadows or glows. Light: a soft shadow only under the mini player and featured card.

## Shapes
Covers 4px, large cards 10px. Circles only for artists and play buttons.

## Components
Every tappable item has default, pressed, focus, playing and loading states in both themes.

## Do's and Don'ts
Do use real artwork and clear hierarchy.
Don't use purple-blue gradients, glassmorphism, emoji icons or a card box around every cover.
