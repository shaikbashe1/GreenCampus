# Photo credits

The demo issues use these real photographs. Every one is public domain or CC0, so it can be used
freely, including commercially, with no attribution required. The credits are kept anyway, so anyone
can check where a picture came from.

Download or refresh them with `node scripts/fetch-photos.js`. That script holds the source URLs.
Each photo is resized to 1200px wide, re-encoded as JPEG, and stripped of all metadata.

None of these photos shows a recognisable face, a logo, a number plate, or a place that could be
identified as a real campus.

| File | What it shows | Title | Source | Licence |
| --- | --- | --- | --- | --- |
| `water-before-1.jpg` | A tap left running, water streaming from it | leaky faucet dripping water Bessengue | rawpixel, from Wikimedia Commons | CC0 1.0 |
| `water-before-2.jpg` | An old outdoor tap gushing water down a wall | Free dripping water faucet image | rawpixel | CC0 1.0 |
| `water-before-3.jpg` | A garden tap dripping, green garden behind it | Outdoor tap faucet drips water | rawpixel, from Wikimedia Commons | CC0 1.0 |
| `water-after-1.jpg` | A clean chrome tap over a dry white basin | Water tap bathroom sink | rawpixel | CC0 1.0 |
| `water-after-2.jpg` | A clean washroom with a dry basin and tidy tiling | Modern Bathroom | StockSnap.io, F4CZ0LN5OO | CC0 1.0 |
| `water-after-3.jpg` | A clean wall-mounted wash basin, no leak | Lavabo | Flickr, photo 95565646 | CC0 1.0 |
| `electricity-before-1.jpg` | A fluorescent tube left switched on | Fluorescent light strip 2 tube | Wikimedia Commons | CC0 1.0 |
| `electricity-before-2.jpg` | A corridor with every ceiling light burning and nobody there | SSPX0157 | Flickr, photo 5382706744 | CC0 1.0 |
| `electricity-after-1.jpg` | A wall switch turned off | Light Switch | StockSnap.io, GCFFRMA9VR | CC0 1.0 |
| `electricity-after-2.jpg` | An empty classroom with the lights off, lit only by daylight | 2008_07_18 | Flickr, photo 2681251258 | CC0 1.0 |

All ten were found through the [Openverse](https://openverse.org) search API, filtered to CC0 and
public domain only, and each was looked at before being kept.

## Still drawn, not photographed

Waste management, green space and other environmental issues still use the illustrations in
`../sampleImages.js`. No freely licensed photograph good enough was found for those scenes in the
time available. To replace them, add a matching before-and-after pair to `PHOTOS` in
`scripts/fetch-photos.js` and to `PHOTO_PAIRS` in `../sampleImages.js`.

A category only uses photographs when both halves of a pair are on disk, so a before-and-after
slider never compares a photograph with a drawing.

## Never photographs

Staff portraits and college ID cards are always drawn, in `../sampleImages.js`. No real person and no
real ID card appears anywhere in this project, and sample ID cards are stamped SAMPLE across them.
