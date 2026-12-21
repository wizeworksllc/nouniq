# Guide videos

Each guide on `/docs` has a short video. ItsaDemo records it in the local test stack, with a made-up company.

## Make the videos again

1. Start the test stack: `node scripts/acceptance.mjs --tests-only` starts it on http://localhost:4321.
2. Put ItsaDemo next to this project (`../itsademo`), or set `ITSADEMO` to its folder. FFmpeg must be on PATH.
3. Run `node scripts/guide-videos.mjs` for all of them, or `node scripts/guide-videos.mjs intake loans` for some.

The videos go to `recordings/guides/`. Git does not keep them. Check each one before it goes to YouTube.

## Write a video

A file in `guides/` has the id of its guide in `src/ui/site-guides.ts`. It exports a function. The function gets the company from `scripts/demo-company.mjs` and can change it first, through `demo.people.Nadia.call(path, body)`.

It returns:

- `who`, `role` and `view`: the person and the page. The person signs in first, and the sign-in is cut from the video.
- or `path`: a page that needs no sign-in, such as `/signup` or a support page.
- `scenes`: the steps. Use the words in `steps.mjs`.

Rules for the spoken words:

- Use the words of the guide and of the screen. One idea in each line.
- No sales words. The word test in `test/site-words.test.ts` reads these files too.
- Show the result, not only the button. End on the screen that proves it worked.
