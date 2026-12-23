# Rail pulse

**Stop one station. Watch India run late.**

Play it: https://amogh-code.github.io/rail-pulse/

![Howrah stopped for two hours](shots/howrah.jpg)

A playground for understanding how one delay becomes hundreds. It runs India's real passenger timetable in your browser, train by train, and lets you break it.

- **Play.** Tap a station to stop it, or drop fog on the north. Tap a late train to see who made it late, handover by handover.
- **Learn.** Six small railways, one idea each. Turn the signal green.
- **Hunt.** Five tries to find the station whose two-hour stop hurts the most trains.
- **Real days.** Four recorded days beside what the model said from 06:00.

No server, no account, no machine learning. Plain JavaScript and Canvas.

## How it works

Every train follows its timetable. It loses time only when something is in the way: a stopped station, a train ahead, an oncoming train on a single track, coaches that have not arrived, a full platform, or a faster train with right of way. With nothing stopped, 17,717 runs finish exactly on time, so all lateness on the map comes from what you did.

Single and double track, following distance and which train's coaches become the next train are not in any open file. They were worked out from recorded running up to 30 November 2026, for example by checking whether trains ever overtake or cross between two stations.

## Does it match reality?

December 2026 was kept aside. Starting from each train's last report at 06:00, 10:00 and 14:00 on 1 to 20 December, the model forecast every arrival in the next ten hours (2.77 million comparisons).

| Forecast | Average miss |
|---|---|
| This model | 21.0 min |
| "It stays as late as it is" | 27.5 min |
| "The timetable is right" | 40.1 min |

It beat both on all 20 days. Honest reading: most of that gain comes from knowing how fast late trains recover. Switching off all contact between trains gives 21.7 min, so knock-on effects add about 3%.

## Limits

- Goods trains share these tracks and are missing from the open data.
- Controllers cancel, divert and reorder trains. This model never does, so a big stop shows pressure, not a prediction.
- Track and coach links are inferred. Some will be wrong. 78 minor stations sit at an estimated point.
- It does not know that fog is coming.

## Run it

```
python3 -m http.server      # then open http://localhost:8000
node tests/run.mjs          # about 20 seconds
```

`js/engine.js` is the railway. `js/toy.js` and `js/lessons.js` are the lessons, on the same engine. `tools/` holds the scripts that turned the raw records into `data/`; they expect the downloads in a `work/` folder.

## Data and credits

- Running records and timetable: [indian-railways-delays](https://huggingface.co/datasets/pjay-in/indian-railways-delays) by pjay-in, CC BY 4.0. Cleaned, joined and repacked here.
- Stations: [DataMeet railways](https://github.com/datameet/railways), CC0. Gaps filled from Wikidata, CC0.
- Outline of India: [DataMeet maps](https://github.com/datameet/maps), CC BY 4.0, simplified.
- Tipping point: Moran and others, [Timeliness criticality in complex systems](https://arxiv.org/abs/2309.15070).
- Letters: [Anek](https://github.com/EkType/Anek) by Ek Type, SIL Open Font License.

Code: MIT. Built by Amogh Sai Krishnan. More at [All my cool projects](https://amogh-code.github.io/).

## The start page

`index.html` is the start page: what this is, how to use it, then Start. The project itself is `play.html` beside it. The start page is written by [`start/make.mjs`](https://github.com/amogh-code/amogh-code.github.io/tree/main/start) in the home page repo, so change it there. Links with a `?` or `#` skip straight to `play.html`.
