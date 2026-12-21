# ADR-030: A video for each guide

**Status:** Accepted · 2026-12-20

## Context

The owner asked for a walkthrough video for each guide on `/docs`, made with ItsaDemo, and shown on the WizeWorks YouTube channel. The website promised that no other company puts a script on its pages.

## Decision

- ItsaDemo records each video in the local test stack, with the made-up company of the website pictures. One script for each guide is in `demos/guides`. `scripts/guide-videos.mjs` makes a new company for each video, signs the person in, and cuts the sign-in from the video.
- A local voice speaks the steps, and the same words are captions in the picture. The word test reads these words too.
- The videos go to YouTube through RocketEase, after a person checks them. They are public, but subscribers get no message for each one.
- The guide page shows a picture from the video first. The YouTube frame loads only when the person presses play. It uses `youtube-nocookie.com` and sends only the address of the site. The content policy allows frames from that one address.
- `/privacy` and `/cookies` say that YouTube gets data after a person presses play.

## Consequences

A change of a screen in a guide needs a new video. Run the script for that guide, check it, and upload it again. The id on YouTube goes in `src/ui/site-guides.ts`. Each video has the small ItsaDemo mark in a corner, because ItsaDemo puts it on every export.

Each video opens on the ItsaDemo title card with the guide title and a short line from `demos/intros.mjs` that says what the video is for. The script cuts the sign-in after that card. The cut starts after the first page load, because ItsaDemo starts to record only then, and it stops 0.6 s early, so the first words are never cut.
