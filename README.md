# [Navel Orange Juiciness Classifier]

> Fundamentals Pipeline assignment — Technology-Driven Design, University of Antwerp

## 1. Component / Challenge Chosen

This tool supports sorting-line operators and quality-control staff who need to estimate the internal juice yield of navel oranges from external camera images — complementary to existing optical defect sorting. General image tools can recognize an orange, but cannot judge how much juice is inside.

The user uploads one or more angles of the same orange (navel visible) and optionally enters its weight in grams. The interface classifies the fruit as `High yield` (≥ 50%) or `Low yield` (< 50%), ignores `No orange` frames automatically, and provides a rough juice volume estimate in mL.

## 2. Model Type: Teachable Machine or Roboflow

- [ ] Teachable Machine

## 3. Model Files / API Details

All model files are stored locally in `./model/` and run entirely in the browser (no images or data leave the device):
- `./model/model.json`
- `./model/metadata.json`
- `./model/weights.bin`

Resized training images (`224×224`) are stored per class in `./images/`. Held-out test images are kept separate from training and are not published in this repository.

## 4. Known Limitations

**Small dataset:** Trained and validated on 30 navel oranges in total (26 training, 4 held-out for separate testing).
- **Overall validation accuracy:** 90.0% across 200 validation samples (`High yield`: 0.91, `n = 87`; `Low yield`: 0.86, `n = 86`; `No orange`: 1.00, `n = 27`).
- **Class confusion near 50%:** `No orange` is never confused with oranges. All 20 validation errors occur between `High yield` and `Low yield` (12 `Low yield` predicted as `High yield`, 8 `High yield` predicted as `Low yield`), showing a slight bias toward `High yield`.
- **External vs. internal variation:** Smoother peels averaged higher yield (53.1% vs. 46.9% for rough peels), yet one rough-peel orange still yielded 57.5% (130 mL). External appearance alone cannot capture every outlier.
- **Orientation constraint:** All orange training photos kept the navel visible; stem-side views are not yet supported.
- **Held-out preview check (Table 1):**
  - `High yield` sample (52.74%): 79%–100% across dark and light backgrounds
  - `Low yield` sample (43.75%): 92%–100% across dark and light backgrounds
  - `No orange` samples (apple, tomato, empty backgrounds, creased green cloth): 99%–100%
- **Prototype scope:** Line totals are stored in session memory only (reset on reload) with no database or CSV export.

## 5. Screenshot / GIF
<!-- Add an image or GIF of the app running and reference it here. -->

![demo](./demo.gif)

## 6. Live Demo (GitHub Pages)

**Live link:** https://<username>.github.io/<repo-name>/

## 7. Feedback & Iteration
<!--
This is the core of the exercise: the interface exists so you can put your
model in front of someone and see if it actually works for them.
- Who did you show the working interface to, and what were you trying to find out (your hypothesis)?
- What did they do / say that surprised you?
- What did you change in the model, the interface, or your framing of the challenge as a result?
- Link or reference the commits where that change happened.
-->

**Who I tested with:**
**What I was checking (hypothesis):**
**What I learned:**
**What I changed as a result:**

## 8. Development Notes (optional)
<!-- If you vibe-coded this with an LLM (e.g. Claude Code), briefly note what worked, what it got wrong, and how you fixed it. -->

## 9. Add yourself to the class gallery

Once this repo is live, submit a pull request to the class gallery repo
adding your entry — see its `CONTRIBUTING.md` for the (browser-only,
no local git needed) steps. This is how the instructor and the rest of
the class find your project.

## Repository Structure

```
├── index.html
├── style.css
├── script.js
├── images/              # one subfolder per class — see note below
│   ├── part-7/
│   ├── part-2/
│   └── ...
├── demo.gif             # screenshot or short screen recording
└── README.md
```

**Storing and reloading your dataset:** at 224×224 (Teachable Machine's
working resolution), a typical photo compresses to roughly 15–30 KB, so
even a full set — 500 images × several classes — comes to well under
100 MB, comfortably inside GitHub's limits. Commit the real thing, one
subfolder per class (`images/part-7/`, `images/part-2/`, ...), not a
token sample.

This is for *reloading*, not browsing — Teachable Machine sessions
don't persist once you close the tab, so this folder is how you get
your curated classes back into TM later to retrain:

1. On the repo's GitHub page, **Code → Download ZIP** (downloads
   everything at once — GitHub has no way to grab a single subfolder,
   but the whole repo is small enough that this doesn't matter).
2. Unzip locally.
3. In Teachable Machine, per class: click **Upload**, then select all
   files in that class's subfolder at once (multi-select or drag the
   whole folder's contents in) — not one at a time.

If you'll be reloading repeatedly (adding images over the semester,
retraining more than once), clone the repo instead of re-downloading
each time — **GitHub Desktop → Clone repository**, no command line
needed. Add new photos to the right subfolder, commit, and the same
local folder is always current for the next TM upload.

If a single class folder grows past ~1,000 files, GitHub's own folder
view in the browser gets sluggish (not a size limit, just a UI one) —
worth knowing, not worth avoiding.
