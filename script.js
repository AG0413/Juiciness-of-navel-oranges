// Navel Orange Yield Inspector
// Loads Teachable Machine model lazily from ./model/ and runs entirely client-side.

const MODEL_URL = "./model/";

const CLASS_HIGH = "High yield";
const CLASS_LOW = "Low yield";
const CLASS_NO_ORANGE = "No orange";

// Empirical sample means from n = 30 measured navel oranges
const HIGH_YIELD_MEAN_FACTOR = 0.545; // 54.5%
const LOW_YIELD_MEAN_FACTOR = 0.450;  // 45.0%

// DOM references
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");
const photoCountEl = document.getElementById("photo-count");
const photoWarningEl = document.getElementById("photo-warning");
const modelErrorEl = document.getElementById("model-error");

const previewWrapper = document.getElementById("preview-wrapper");
const thumbnailGrid = document.getElementById("thumbnail-grid");

const weightInput = document.getElementById("weight-input");
const weightErrorEl = document.getElementById("weight-error");

const analyzeBtn = document.getElementById("analyze-btn");
const clearBtn = document.getElementById("clear-btn");

const resultSection = document.getElementById("result-section");
const noOrangeBanner = document.getElementById("no-orange-banner");
const validResultContent = document.getElementById("valid-result-content");

const verdictCard = document.getElementById("verdict-card");
const verdictTitle = document.getElementById("verdict-title");
const verdictSub = document.getElementById("verdict-sub");

const highPctEl = document.getElementById("high-pct");
const highBarEl = document.getElementById("high-bar");
const lowPctEl = document.getElementById("low-pct");
const lowBarEl = document.getElementById("low-bar");
const agreementTextEl = document.getElementById("agreement-text");
const rawAvgNoteEl = document.getElementById("raw-avg-note");

const volumeValueEl = document.getElementById("volume-value");
const volumeHintEl = document.getElementById("volume-hint");
const volumeNoteEl = document.getElementById("volume-note");

const addBatchBtn = document.getElementById("add-batch-btn");
const resetBatchBtn = document.getElementById("reset-batch-btn");

const batchTotalEl = document.getElementById("batch-total");
const batchHighEl = document.getElementById("batch-high");
const batchLowEl = document.getElementById("batch-low");
const batchLitersEl = document.getElementById("batch-liters");
const batchWeighedNoteEl = document.getElementById("batch-weighed-note");
const batchSplitWrapper = document.getElementById("batch-split-wrapper");
const batchSplitHighEl = document.getElementById("batch-split-high");
const batchSplitLowEl = document.getElementById("batch-split-low");

// In-memory state (no localStorage, sessionStorage, or cookies)
let model = null;
let modelLoadPromise = null;
let isAnalyzing = false;

let nextPhotoId = 1;
let photos = []; // Array of { id, file, url, name, status, tagText, cardClass, tagClass }
let currentAnalysis = null; // { decision, avgHighRaw, avgLowRaw, avgNoRaw, highPct, lowPct, validCount, skippedCount, highVotes, lowVotes, added }
let batchEntries = []; // Array of { decision, volumeMl (number | null) }

// ---------- Model loading (lazy, loaded once) ----------
async function ensureModelLoaded() {
  if (model) return model;
  if (modelLoadPromise) return modelLoadPromise;

  if (typeof tmImage === "undefined" || typeof tmImage.load !== "function") {
    throw new Error("Teachable Machine library not available.");
  }

  const modelURL = MODEL_URL + "model.json";
  const metadataURL = MODEL_URL + "metadata.json";

  modelLoadPromise = tmImage
    .load(modelURL, metadataURL)
    .then((loaded) => {
      model = loaded;
      return loaded;
    })
    .catch((err) => {
      modelLoadPromise = null;
      throw err;
    });

  return modelLoadPromise;
}

// ---------- Helpers ----------
function showModelError(message) {
  modelErrorEl.textContent = message;
  modelErrorEl.hidden = false;
}

function hideModelError() {
  modelErrorEl.textContent = "";
  modelErrorEl.hidden = true;
}

function showPhotoWarning(messages) {
  if (!messages.length) {
    photoWarningEl.textContent = "";
    photoWarningEl.hidden = true;
    return;
  }
  photoWarningEl.textContent = messages.join(" ");
  photoWarningEl.hidden = false;
}

function getProbability(predictions, label) {
  const match = predictions.find((p) => p.className === label);
  return match ? match.probability : 0;
}

function loadDecodedImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        reject(new Error("Image has zero dimensions."));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error("Image could not be decoded."));
    img.src = url;
  });
}

function parseWeight() {
  const raw = weightInput.value.trim();
  if (raw === "") {
    return { status: "empty", value: null };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) {
    return { status: "invalid", value: null };
  }
  return { status: "valid", value: num };
}

function computeVolumeMl(decision, weightGrams) {
  const factor = decision === CLASS_HIGH ? HIGH_YIELD_MEAN_FACTOR : LOW_YIELD_MEAN_FACTOR;
  return Math.round(weightGrams * factor);
}

// ---------- Rendering ----------
function updatePhotoCountAndControls() {
  const count = photos.length;
  photoCountEl.textContent = count === 1 ? "1 photo loaded" : `${count} photos loaded`;
  previewWrapper.hidden = count === 0;
  analyzeBtn.disabled = count === 0 || isAnalyzing;
}

function renderThumbnails() {
  thumbnailGrid.innerHTML = "";

  photos.forEach((item) => {
    const card = document.createElement("div");
    card.className = "thumb-card" + (item.cardClass ? ` ${item.cardClass}` : "");

    const imgWrap = document.createElement("div");
    imgWrap.className = "thumb-img-wrap";

    const img = document.createElement("img");
    img.src = item.url;
    img.alt = item.name;
    imgWrap.appendChild(img);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "thumb-remove";
    removeBtn.setAttribute("aria-label", `Remove ${item.name}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => removePhoto(item.id));
    imgWrap.appendChild(removeBtn);

    const meta = document.createElement("div");
    meta.className = "thumb-meta";

    const nameEl = document.createElement("div");
    nameEl.className = "thumb-name";
    nameEl.textContent = item.name;
    nameEl.title = item.name;

    const tagEl = document.createElement("div");
    tagEl.className = `thumb-tag ${item.tagClass}`;
    tagEl.textContent = item.tagText;

    meta.appendChild(nameEl);
    meta.appendChild(tagEl);

    card.appendChild(imgWrap);
    card.appendChild(meta);
    thumbnailGrid.appendChild(card);
  });

  updatePhotoCountAndControls();
}

function clearResultDisplay() {
  currentAnalysis = null;
  resultSection.hidden = true;
  noOrangeBanner.hidden = true;
  validResultContent.hidden = true;
  addBatchBtn.disabled = true;
  addBatchBtn.textContent = "Add to Batch";
}

function updateVolumeDisplay() {
  const parsed = parseWeight();

  if (parsed.status === "invalid") {
    weightErrorEl.hidden = false;
  } else {
    weightErrorEl.hidden = true;
  }

  if (!currentAnalysis) {
    return;
  }

  if (parsed.status === "valid") {
    const ml = computeVolumeMl(currentAnalysis.decision, parsed.value);
    volumeValueEl.textContent = `${ml} mL`;
    volumeValueEl.hidden = false;
    volumeHintEl.hidden = true;
    volumeNoteEl.hidden = false;
  } else if (parsed.status === "invalid") {
    volumeValueEl.textContent = "";
    volumeValueEl.hidden = true;
    volumeHintEl.textContent = "Please enter a positive weight in grams to estimate juice volume.";
    volumeHintEl.hidden = false;
    volumeNoteEl.hidden = true;
  } else {
    volumeValueEl.textContent = "";
    volumeValueEl.hidden = true;
    volumeHintEl.textContent = "Enter weight (g) to estimate juice volume in mL.";
    volumeHintEl.hidden = false;
    volumeNoteEl.hidden = true;
  }
}

function renderBatchSummary() {
  const total = batchEntries.length;
  const highCount = batchEntries.filter((e) => e.decision === CLASS_HIGH).length;
  const lowCount = batchEntries.filter((e) => e.decision === CLASS_LOW).length;
  const weighed = batchEntries.filter((e) => e.volumeMl !== null);
  const totalMl = weighed.reduce((sum, e) => sum + e.volumeMl, 0);

  batchTotalEl.textContent = String(total);
  batchHighEl.textContent = String(highCount);
  batchLowEl.textContent = String(lowCount);
  batchLitersEl.textContent = `${(totalMl / 1000).toFixed(2)} L`;

  if (weighed.length === 0) {
    batchWeighedNoteEl.textContent = "No weighed oranges yet";
  } else if (weighed.length === 1) {
    batchWeighedNoteEl.textContent = "across 1 weighed orange";
  } else {
    batchWeighedNoteEl.textContent = `across ${weighed.length} weighed oranges`;
  }

  resetBatchBtn.disabled = total === 0;

  if (total > 0) {
    const highShare = (highCount / total) * 100;
    const lowShare = 100 - highShare;
    batchSplitHighEl.style.width = `${highShare.toFixed(1)}%`;
    batchSplitLowEl.style.width = `${lowShare.toFixed(1)}%`;
    batchSplitWrapper.hidden = false;
  } else {
    batchSplitHighEl.style.width = "0%";
    batchSplitLowEl.style.width = "0%";
    batchSplitWrapper.hidden = true;
  }
}

// ---------- File handling ----------
function resetPhotoTagsToPending() {
  photos.forEach((p) => {
    p.status = "pending";
    p.tagText = "Ready to analyze";
    p.cardClass = "";
    p.tagClass = "tag-pending";
  });
}

function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  const warnings = [];
  let addedAny = false;

  files.forEach((file) => {
    if (file.type && !file.type.startsWith("image/")) {
      warnings.push(`"${file.name}" is not an image file and was skipped.`);
      return;
    }
    const url = URL.createObjectURL(file);
    photos.push({
      id: nextPhotoId++,
      file,
      url,
      name: file.name || `photo-${nextPhotoId}.jpg`,
      status: "pending",
      tagText: "Ready to analyze",
      cardClass: "",
      tagClass: "tag-pending"
    });
    addedAny = true;
  });

  if (addedAny) {
    if (currentAnalysis) {
      resetPhotoTagsToPending();
      clearResultDisplay();
    }
    renderThumbnails();
  }

  showPhotoWarning(warnings);
}

function removePhoto(id) {
  const idx = photos.findIndex((p) => p.id === id);
  if (idx === -1) return;

  URL.revokeObjectURL(photos[idx].url);
  photos.splice(idx, 1);

  if (currentAnalysis) {
    resetPhotoTagsToPending();
    clearResultDisplay();
  }
  showPhotoWarning([]);
  renderThumbnails();
}

function clearCurrentOrange() {
  photos.forEach((p) => URL.revokeObjectURL(p.url));
  photos = [];
  fileInput.value = "";
  weightInput.value = "";
  weightErrorEl.hidden = true;
  showPhotoWarning([]);
  hideModelError();
  clearResultDisplay();
  renderThumbnails();
}

// ---------- Analysis ----------
async function runAnalysis() {
  if (!photos.length || isAnalyzing) return;

  isAnalyzing = true;
  hideModelError();
  showPhotoWarning([]);
  analyzeBtn.disabled = true;
  clearBtn.disabled = true;

  const hadModel = Boolean(model);
  analyzeBtn.textContent = hadModel ? "Analyzing..." : "Loading model...";

  try {
    const loadedModel = await ensureModelLoaded();
    analyzeBtn.textContent = "Analyzing...";

    let sumHigh = 0;
    let sumLow = 0;
    let sumNo = 0;
    let validCount = 0;
    let skippedNoOrange = 0;
    let highVotes = 0;
    let lowVotes = 0;
    const warnings = [];

    for (const item of photos) {
      let decodedImg;
      try {
        decodedImg = await loadDecodedImage(item.url);
      } catch (_err) {
        item.status = "error";
        item.tagText = "Could not decode — skipped";
        item.cardClass = "is-skipped";
        item.tagClass = "tag-error";
        warnings.push(`"${item.name}" could not be decoded as an image and was skipped.`);
        continue;
      }

      const predictions = await loadedModel.predict(decodedImg);
      const sorted = [...predictions].sort((a, b) => b.probability - a.probability);
      const top = sorted[0];

      if (!top) {
        item.status = "error";
        item.tagText = "Prediction failed — skipped";
        item.cardClass = "is-skipped";
        item.tagClass = "tag-error";
        warnings.push(`"${item.name}" could not be analyzed and was skipped.`);
        continue;
      }

      if (top.className === CLASS_NO_ORANGE) {
        item.status = "skipped";
        item.tagText = "No orange detected — skipped";
        item.cardClass = "is-skipped";
        item.tagClass = "tag-skipped";
        skippedNoOrange += 1;
        continue;
      }

      const probHigh = getProbability(predictions, CLASS_HIGH);
      const probLow = getProbability(predictions, CLASS_LOW);
      const probNo = getProbability(predictions, CLASS_NO_ORANGE);

      sumHigh += probHigh;
      sumLow += probLow;
      sumNo += probNo;
      validCount += 1;

      const pctText = `${(top.probability * 100).toFixed(1)}%`;
      if (top.className === CLASS_HIGH) {
        highVotes += 1;
        item.status = "high";
        item.tagText = `${CLASS_HIGH} · ${pctText}`;
        item.cardClass = "is-high";
        item.tagClass = "tag-high";
      } else {
        lowVotes += 1;
        item.status = "low";
        item.tagText = `${CLASS_LOW} · ${pctText}`;
        item.cardClass = "is-low";
        item.tagClass = "tag-low";
      }
    }

    renderThumbnails();
    showPhotoWarning(warnings);

    resultSection.hidden = false;

    if (validCount === 0) {
      currentAnalysis = null;
      noOrangeBanner.hidden = false;
      validResultContent.hidden = true;
      addBatchBtn.disabled = true;
      return;
    }

    const avgHighRaw = sumHigh / validCount;
    const avgLowRaw = sumLow / validCount;
    const avgNoRaw = sumNo / validCount;

    const hlSum = avgHighRaw + avgLowRaw;
    const highPct = hlSum > 0 ? (avgHighRaw / hlSum) * 100 : 50;
    const lowPct = 100 - highPct;

    const decision = avgHighRaw >= avgLowRaw ? CLASS_HIGH : CLASS_LOW;

    currentAnalysis = {
      decision,
      avgHighRaw,
      avgLowRaw,
      avgNoRaw,
      highPct,
      lowPct,
      validCount,
      skippedCount: skippedNoOrange,
      highVotes,
      lowVotes,
      added: false
    };

    noOrangeBanner.hidden = true;
    validResultContent.hidden = false;

    // Verdict badge
    verdictCard.classList.remove("is-high", "is-low");
    if (decision === CLASS_HIGH) {
      verdictCard.classList.add("is-high");
      verdictTitle.textContent = "JUICE LINE — High yield (≥ 50%)";
      verdictSub.textContent = `Recommended for juicing based on ${validCount} valid ${validCount === 1 ? "angle" : "angles"}.`;
    } else {
      verdictCard.classList.add("is-low");
      verdictTitle.textContent = "FRESH MARKET — Low yield (< 50%)";
      verdictSub.textContent = `Recommended for fresh sale based on ${validCount} valid ${validCount === 1 ? "angle" : "angles"}.`;
    }

    // Bars (renormalized across High yield & Low yield so they sum to 100%)
    highPctEl.textContent = `${highPct.toFixed(1)}%`;
    lowPctEl.textContent = `${lowPct.toFixed(1)}%`;
    highBarEl.style.width = `${highPct.toFixed(1)}%`;
    lowBarEl.style.width = `${lowPct.toFixed(1)}%`;

    // Transparent raw average note when "No orange" probability is non-negligible
    if (avgNoRaw > 0.005) {
      rawAvgNoteEl.textContent = `Raw averages before normalizing: ${CLASS_HIGH} ${(avgHighRaw * 100).toFixed(1)}% · ${CLASS_LOW} ${(avgLowRaw * 100).toFixed(1)}% (${CLASS_NO_ORANGE} ${(avgNoRaw * 100).toFixed(1)}%).`;
      rawAvgNoteEl.hidden = false;
    } else {
      rawAvgNoteEl.textContent = "";
      rawAvgNoteEl.hidden = true;
    }

    // Angle agreement line
    const winningVotes = decision === CLASS_HIGH ? highVotes : lowVotes;
    const skippedSuffix = skippedNoOrange > 0 ? ` — ${skippedNoOrange} skipped` : "";
    if (validCount === 1) {
      agreementTextEl.textContent = `1/1 valid angle: ${decision}${skippedSuffix}`;
    } else if (highVotes === lowVotes) {
      agreementTextEl.textContent = `${winningVotes}/${validCount} valid angles voted ${decision} (tie broken by average probability)${skippedSuffix}`;
    } else {
      agreementTextEl.textContent = `${winningVotes}/${validCount} valid angles agree (${decision})${skippedSuffix}`;
    }

    // Volume estimation
    updateVolumeDisplay();

    // Enable Add to Batch
    addBatchBtn.disabled = false;
    addBatchBtn.textContent = "Add to Batch";

    // Smooth scroll on smaller screens so the verdict is immediately visible
    if (window.innerWidth <= 720) {
      resultSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  } catch (_err) {
    showModelError(
      "Model files could not be loaded from ./model/. Check that model.json, metadata.json, and weights.bin are uploaded."
    );
  } finally {
    isAnalyzing = false;
    analyzeBtn.textContent = "Analyze Orange";
    clearBtn.disabled = false;
    updatePhotoCountAndControls();
  }
}

// ---------- Batch actions ----------
function addCurrentToBatch() {
  if (!currentAnalysis || currentAnalysis.added) return;

  const parsed = parseWeight();
  const volumeMl =
    parsed.status === "valid"
      ? computeVolumeMl(currentAnalysis.decision, parsed.value)
      : null;

  batchEntries.push({
    decision: currentAnalysis.decision,
    volumeMl
  });

  currentAnalysis.added = true;
  addBatchBtn.disabled = true;
  addBatchBtn.textContent = "Added to Batch ✓";

  renderBatchSummary();
}

function resetBatch() {
  batchEntries = [];
  renderBatchSummary();
}

// ---------- Event Listeners ----------
fileInput.addEventListener("change", (event) => {
  addFiles(event.target.files);
  fileInput.value = "";
});

["dragenter", "dragover"].forEach((evtName) => {
  dropZone.addEventListener(evtName, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragover");
  });
});

["dragleave", "drop"].forEach((evtName) => {
  dropZone.addEventListener(evtName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragover");
  });
});

dropZone.addEventListener("drop", (event) => {
  if (event.dataTransfer && event.dataTransfer.files) {
    addFiles(event.dataTransfer.files);
  }
});

weightInput.addEventListener("input", () => {
  updateVolumeDisplay();
});

analyzeBtn.addEventListener("click", runAnalysis);
clearBtn.addEventListener("click", clearCurrentOrange);
addBatchBtn.addEventListener("click", addCurrentToBatch);
resetBatchBtn.addEventListener("click", resetBatch);

// Initial render
updatePhotoCountAndControls();
renderBatchSummary();
