# Navel Orange Juiciness Classifier

> Fundamentals Pipeline assignment — Technology-Driven Design, University of Antwerp

## 1. Component / Challenge Chosen

This tool supports sorting-line operators and quality-control staff who need to estimate the internal juice yield of navel oranges from external camera images — complementary to existing optical defect sorting. General image tools can recognize an orange, but cannot judge how much juice is inside.

The user uploads one or more photos of the same orange turned in different positions (with the navel visible) and can optionally enter its weight in grams. The interface classifies the fruit as `High yield` (≥ 50%) or `Low yield` (< 50%), ignores `No orange` photos automatically, and gives a rough juice volume estimate in mL.

For each whole orange, the tool averages the predictions across all uploaded orientations to produce one overall result. On a real sorting belt, each orange is also rotated in front of the cameras so multiple sides are captured. Industrial lines usually evaluate those frames individually, which works well when looking for local peel defects. Because juice yield is a property of the whole fruit, combining all angles here gives a fairer and more reliable prediction than relying on a single view.

## 2. Model Type: Teachable Machine or Roboflow

- [x] Teachable Machine

Standard Image Model trained on three classes (`High yield`, `Low yield`, and `No orange`). Juice yield is defined as `(juice volume in mL ÷ orange weight in g) × 100`.

## 3. Model Files / API Details

All model files are stored locally in `./model/` and run entirely in the browser (no images or data leave the device):
- `./model/model.json`
- `./model/metadata.json`
- `./model/weights.bin`

Resized training images (`224×224`) are stored per class in `./images/`. Held-out test images are kept separate from training and are not published in this repository.

## 4. Known Limitations

- **Small group of oranges:** The model was built with only 30 navel oranges in total (26 for training and 4 kept aside for separate testing).
- **Accuracy:** In 200 test checks, it got 90% right overall (`High yield`: 91% out of 87; `Low yield`: 86% out of 86; `No orange`: 100% out of 27).
- **Borderline oranges:** Non-oranges were never mistaken for oranges. All 20 mistakes were between `High yield` and `Low yield` (12 low-yield oranges were predicted as high yield, and 8 high-yield oranges as low yield), so the model leans slightly toward `High yield`.
- **Outside look isn't everything:** Oranges with smoother peels had more juice on average (53.1%) than rougher ones (46.9%), but there are exceptions — one rough-peel orange still gave 57.5% juice (130 mL).
- **Required photo angle:** All orange training photos showed the navel side. Photos showing only the stem side are not supported yet.
- **Check on separate test photos:**
  - `High yield` orange (52.74%): scored 79%–100% on both dark and light backgrounds
  - `Low yield` orange (43.75%): scored 92%–100% on both dark and light backgrounds
  - `No orange` items (apple, tomato, empty backgrounds, creased green cloth): scored 99%–100%
- **Prototype limits:** The counted line totals reset whenever you reload the page, and nothing is saved to a database or exported as a file.

## 5. Screenshot / GIF


![demo](./demo.gif)

## 6. Live Demo (GitHub Pages)

**Live link:** https://ag0413.github.io/Juiciness-of-navel-oranges/

## 7. Feedback & Iteration

**Who I tested with:** My father, who works at a company that sorts oranges by machine.

**What I was checking (hypothesis):** Whether a model that classifies oranges by juiciness would actually be useful inside a sorting company and easy to integrate into existing sorting machines.

**What I learned:** Assessing juiciness can indeed be useful for a sorting company. The webpage test itself went well, except that he found the manual `Add to Batch` button pointless because real sorting machines count each orange automatically as it goes through. He also asked what `High yield` and `Low yield` actually mean and how yield is calculated.

**What I changed as a result:** Replaced the manual `Add to Batch` step with automatic counting in **Line totals**, added an **Undo last orange** button in case a wrong photo gets uploaded, and placed the yield formula (`(juice volume in mL ÷ orange weight in g) × 100`) and clear `High yield` / `Low yield` definitions directly below the yield boxes on the page. I also toned down the visual styling so the interface feels calm and straightforward rather than overly technical.

## 8. Development Notes (optional)

Built with **Gemini**, which generated the HTML, CSS, and JavaScript code based on my feedback and iterations. Overall the process went smoothly and quickly. The layout of the webpage was not right on the first try, and the initial styling looked too soft and "AI-like". Over a few iterations we adjusted it to a cleaner dark layout, removed overly technical and sci-fi styling elements, switched to automatic line totals with an undo button, and added the yield formula in a clearer place.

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
├── model/               # Teachable Machine export (model.json, metadata.json, weights.bin)
├── images/              # one subfolder per class — see note below
│   ├── High_yield/
│   ├── Low_yield/
│   └── No_orange/
├── demo.gif             # screenshot or short screen recording
└── README.md
```

**Storing and reloading your dataset:** at 224×224 (Teachable Machine's
working resolution), a typical photo compresses to roughly 15–30 KB, so
even a full set — 500 images × several classes — comes to well under
100 MB, comfortably inside GitHub's limits. Commit the real thing, one
subfolder per class (`images/High_yield/`, `images/Low_yield/`, `images/No_orange/`), not a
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
