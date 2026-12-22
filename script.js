// Navel Orange Juiciness Classifier (v4.1)
// Loads Teachable Machine model lazily from ./model/ and runs entirely client-side.

const MODEL_URL = "./model/";

const CLASS_HIGH = "High yield";
const CLASS_LOW = "Low yield";
const CLASS_NO_ORANGE = "No orange";

// Empirical sample means from n = 30 measured navel oranges
const HIGH_YIELD_MEAN_FACTOR = 0.545; // 54.5%
const LOW_YIELD_MEAN_FACTOR = 0.450;  // 45.0%

// DOM references
const themeDarkBtn = document.getElementById("theme-dark-btn");
const themeLightBtn = document.getElementById("theme-light-btn");
const sysStatusEl = document.getElementById("sys-status");
const sysStatusTextEl = document.getElementById("sys-status-text");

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
const resultMetaCodeEl = document.getElementById("result-meta-code");
const noOrangeBanner = document.getElementById("no-orange-banner");
const validResultContent = document.getElementById("valid-result-content");

const verdictCard = document.getElementById("verdict-card");
const verdictTitle = document.getElementById("verdict-title");
const verdictSub = document.getElementById("verdict-sub");

const highPctEl = document.getElementById("high-pct");
const highBarEl = document.getElementById("high-bar");
const lowPctEl = document.getElementById("low-pct");
const lowBarEl = document.getElementById("low-bar");

const diagValidEl = document.getElementById("diag-valid");
const diagSkippedEl = document.getElementById("diag-skipped");
const diagAgreementEl = document.getElementById("diag-agreement");
const diagVotesEl = document.getElementById("diag-votes");
const diagRawEl = document.getElementById("diag-raw");

const volumeFormulaEl = document.getElementById("volume-formula");
const volumeValueEl = document.getElementById("volume-value");
const volumeHintEl = document.getElementById("volume-hint");

const logStatusEl = document.getElementById("log-status");
const undoResultBtn = document.getElementById("undo-result-btn");
const undoBatchBtn = document.getElementById("undo-batch-btn");
const resetBatchBtn = document.getElementById("reset-batch-btn");

const batchTotalEl = document.getElementById("batch-total");
const batchHighEl = document.getElementById("batch-high");
const batchHighPctEl = document.getElementById("batch-high-pct");
const batchLowEl = document.getElementById("batch-low");
const batchLowPctEl = document.getElementById("batch-low-pct");
const batchLitersEl = document.getElementById("batch-liters");
const batchWeighedNoteEl = document.getElementById("batch-weighed-note");
const batchSplitWrapper = document.getElementById("batch-split-wrapper");
const batchSplitHighEl = document.getElementById("batch-split-high");
const batchSplitLowEl = document.getElementById("batch-split-low");

// In-memory state only (no localStorage, sessionStorage, or cookies)
let currentTheme = "dark";
let model = null;
let modelLoadPromise = null;
let isAnalyzing = false;

let nextPhotoId = 1;
let nextEntryId = 1;
let photos = []; // Array of { id, file, url, name, status, tagText, cardClass, tagClass }
let currentAnalysis = null; // { entryId, logState: "logged"|"undone"|"reset", decision, avgHighRaw, avgLowRaw, avgNoRaw, highPct, lowPct, validCount, skippedCount, highVotes, lowVotes }
let lineEntries = []; // Array of { id, decision, volumeMl (number | null) }

// ---------- Theme & System Status ----------
function setTheme(mode) {
  currentTheme = mode === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", currentTheme);

  const isDark = currentTheme === "dark";
  themeDarkBtn.classList.toggle("is-active", isDark);
  themeDarkBtn.setAttribute("aria-pressed", String(isDark));
  themeLightBtn.classList.toggle("is-active", !isDark);
  themeLightBtn.setAttribute("aria-pressed", String(!isDark));
}

function setSysStatus(label, state) {
  sysStatusTextEl.textContent = `STATUS: ${label}`;
  sysStatusEl.className = `sys-status state-${state}`;
}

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
  photoCountEl.textContent = `${count} LOADED`;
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
  resultMetaCodeEl.textContent = "AWAITING";
  noOrangeBanner.hidden = true;
  validResultContent.hidden = true;
  undoResultBtn.disabled = true;
  undoResultBtn.textContent = "Undo Last Orange";
}

function updateLogStatus() {
  if (!currentAnalysis) return;

  if (currentAnalysis.logState === "logged") {
    logStatusEl.textContent = `LOGGED #${currentAnalysis.entryId} — Automatically added to line totals.`;
    logStatusEl.classList.remove("is-undone");
    const isTopEntry =
      lineEntries.length > 0 &&
      lineEntries[lineEntries.length - 1].id === currentAnalysis.entryId;
    undoResultBtn.disabled = !isTopEntry;
    undoResultBtn.textContent = "Undo Last Orange";
  } else if (currentAnalysis.logState === "undone") {
    logStatusEl.textContent = `UNDONE #${currentAnalysis.entryId} — Excluded from line totals.`;
    logStatusEl.classList.add("is-undone");
    undoResultBtn.disabled = true;
    undoResultBtn.textContent = "Undone";
  } else {
    logStatusEl.textContent = "RESET — Line totals cleared; unit is not counted.";
    logStatusEl.classList.add("is-undone");
    undoResultBtn.disabled = true;
    undoResultBtn.textContent = "Not Counted";
  }
}

function updateVolumeDisplay() {
  const parsed = parseWeight();

  if (parsed.status === "invalid") {
    weightErrorEl.hidden = false;
  } else {
    weightErrorEl.hidden = true;
  }

  if (!currentAnalysis) {
    volumeFormulaEl.textContent = "MODEL: w × 0.545 [HY] | w × 0.450 [LY] (n = 30 means)";
    return;
  }

  const isHigh = currentAnalysis.decision === CLASS_HIGH;
  const factorText = isHigh ? "0.545" : "0.450";
  const tagText = isHigh ? "HY" : "LY";

  let computedMl = null;
  if (parsed.status === "valid") {
    computedMl = computeVolumeMl(currentAnalysis.decision, parsed.value);
    volumeValueEl.textContent = `~${computedMl} mL`;
    volumeValueEl.hidden = false;
    volumeFormulaEl.textContent = `CALC: ${parsed.value} g × ${factorText} [${tagText} mean, n = 30]`;
    volumeHintEl.hidden = true;
  } else if (parsed.status === "invalid") {
    volumeValueEl.textContent = "";
    volumeValueEl.hidden = true;
    volumeFormulaEl.textContent = `MODEL: w × ${factorText} [${tagText} mean, n = 30]`;
    volumeHintEl.textContent = "Enter a positive numeric weight in grams to estimate juice volume.";
    volumeHintEl.hidden = false;
  } else {
    volumeValueEl.textContent = "";
    volumeValueEl.hidden = true;
    volumeFormulaEl.textContent = `MODEL: w × ${factorText} [${tagText} mean, n = 30]`;
    volumeHintEl.textContent = "Enter unit weight (g) to estimate juice volume in mL. Weight does not alter the yield class.";
    volumeHintEl.hidden = false;
  }

  // Keep auto-logged line entry synced when weight is added or edited after analysis
  if (currentAnalysis.logState === "logged") {
    const entry = lineEntries.find((e) => e.id === currentAnalysis.entryId);
    if (entry) {
      entry.volumeMl = computedMl;
      renderLineTotals();
    }
  }
}

function renderLineTotals() {
  const total = lineEntries.length;
  const highCount = lineEntries.filter((e) => e.decision === CLASS_HIGH).length;
  const lowCount = lineEntries.filter((e) => e.decision === CLASS_LOW).length;
  const weighed = lineEntries.filter((e) => e.volumeMl !== null);
  const totalMl = weighed.reduce((sum, e) => sum + e.volumeMl, 0);

  batchTotalEl.textContent = String(total);
  batchHighEl.textContent = String(highCount);
  batchLowEl.textContent = String(lowCount);
  batchLitersEl.textContent = `${(totalMl / 1000).toFixed(2)} L`;

  if (total > 0) {
    const highShare = (highCount / total) * 100;
    const lowShare = 100 - highShare;
    batchHighPctEl.textContent = `${highShare.toFixed(0)}% of total`;
    batchLowPctEl.textContent = `${lowShare.toFixed(0)}% of total`;
    batchSplitHighEl.style.width = `${highShare.toFixed(1)}%`;
    batchSplitLowEl.style.width = `${lowShare.toFixed(1)}%`;
    batchSplitWrapper.hidden = false;
  } else {
    batchHighPctEl.textContent = "0% of total";
    batchLowPctEl.textContent = "0% of total";
    batchSplitHighEl.style.width = "0%";
    batchSplitLowEl.style.width = "0%";
    batchSplitWrapper.hidden = true;
  }

  if (weighed.length === 0) {
    batchWeighedNoteEl.textContent = "No weighed units yet";
  } else if (weighed.length === 1) {
    batchWeighedNoteEl.textContent = "across 1 weighed unit";
  } else {
    batchWeighedNoteEl.textContent = `across ${weighed.length} weighed units`;
  }

  undoBatchBtn.disabled = total === 0;
  resetBatchBtn.disabled = total === 0;
}

// ---------- File handling ----------
function resetPhotoTagsToPending() {
  photos.forEach((p) => {
    p.status = "pending";
    p.tagText = "STAGED";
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
      name: file.name || `frame-${nextPhotoId}.jpg`,
      status: "pending",
      tagText: "STAGED",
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
    setSysStatus(`${photos.length} STAGED`, "idle");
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
  setSysStatus(photos.length > 0 ? `${photos.length} STAGED` : "STANDBY", "idle");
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
  setSysStatus("STANDBY", "idle");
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
  setSysStatus(hadModel ? "ANALYZING" : "LOADING MODEL", "busy");

  try {
    const loadedModel = await ensureModelLoaded();
    analyzeBtn.textContent = "Analyzing...";
    setSysStatus("ANALYZING", "busy");

    let sumHigh = 0;
    let sumLow = 0;
    let sumNo = 0;
    let validCount = 0;
    let skippedNoOrange = 0;
    let skippedErrors = 0;
    let highVotes = 0;
    let lowVotes = 0;
    const warnings = [];

    for (const item of photos) {
      let decodedImg;
      try {
        decodedImg = await loadDecodedImage(item.url);
      } catch (_err) {
        item.status = "error";
        item.tagText = "DECODE ERR · SKIP";
        item.cardClass = "is-skipped";
        item.tagClass = "tag-error";
        skippedErrors += 1;
        warnings.push(`"${item.name}" could not be decoded as an image and was skipped.`);
        continue;
      }

      const predictions = await loadedModel.predict(decodedImg);
      const sorted = [...predictions].sort((a, b) => b.probability - a.probability);
      const top = sorted[0];

      if (!top) {
        item.status = "error";
        item.tagText = "PRED ERR · SKIP";
        item.cardClass = "is-skipped";
        item.tagClass = "tag-error";
        skippedErrors += 1;
        warnings.push(`"${item.name}" could not be analyzed and was skipped.`);
        continue;
      }

      if (top.className === CLASS_NO_ORANGE) {
        item.status = "skipped";
        item.tagText = "NO ORANGE · SKIP";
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
        item.tagText = `HY · ${pctText}`;
        item.cardClass = "is-high";
        item.tagClass = "tag-high";
      } else {
        lowVotes += 1;
        item.status = "low";
        item.tagText = `LY · ${pctText}`;
        item.cardClass = "is-low";
        item.tagClass = "tag-low";
      }
    }

    renderThumbnails();
    showPhotoWarning(warnings);

    resultSection.hidden = false;

    if (validCount === 0) {
      currentAnalysis = null;
      resultMetaCodeEl.textContent = "NO TARGET";
      noOrangeBanner.hidden = false;
      validResultContent.hidden = true;
      setSysStatus("NO TARGET", "warn");
      return;
    }

    const avgHighRaw = sumHigh / validCount;
    const avgLowRaw = sumLow / validCount;
    const avgNoRaw = sumNo / validCount;

    const hlSum = avgHighRaw + avgLowRaw;
    const highPct = hlSum > 0 ? (avgHighRaw / hlSum) * 100 : 50;
    const lowPct = 100 - highPct;

    const decision = avgHighRaw >= avgLowRaw ? CLASS_HIGH : CLASS_LOW;
    const totalSkipped = skippedNoOrange + skippedErrors;

    // Automatically log this orange to cumulative line totals
    const parsedWeight = parseWeight();
    const volumeMl =
      parsedWeight.status === "valid"
        ? computeVolumeMl(decision, parsedWeight.value)
        : null;
    const entryId = nextEntryId++;
    lineEntries.push({ id: entryId, decision, volumeMl });

    currentAnalysis = {
      entryId,
      logState: "logged",
      decision,
      avgHighRaw,
      avgLowRaw,
      avgNoRaw,
      highPct,
      lowPct,
      validCount,
      skippedCount: totalSkipped,
      highVotes,
      lowVotes
    };

    noOrangeBanner.hidden = true;
    validResultContent.hidden = false;
    resultMetaCodeEl.textContent = `UNIT #${entryId} · ${validCount} VALID`;

    // Classification output
    verdictCard.classList.remove("is-high", "is-low");
    const angleLabel = validCount === 1 ? "frame" : "frames";
    if (decision === CLASS_HIGH) {
      verdictCard.classList.add("is-high");
      verdictTitle.textContent = "HIGH YIELD (≥ 50%)";
      verdictSub.textContent = `Mean across ${validCount} valid ${angleLabel}. Downstream sorting criteria are set by the operator.`;
      setSysStatus("HIGH YIELD", "ok");
    } else {
      verdictCard.classList.add("is-low");
      verdictTitle.textContent = "LOW YIELD (< 50%)";
      verdictSub.textContent = `Mean across ${validCount} valid ${angleLabel}. Downstream sorting criteria are set by the operator.`;
      setSysStatus("LOW YIELD", "ok");
    }

    // Normalized bars (sum to 100%)
    highPctEl.textContent = `${highPct.toFixed(1)}%`;
    lowPctEl.textContent = `${lowPct.toFixed(1)}%`;
    highBarEl.style.width = `${highPct.toFixed(1)}%`;
    lowBarEl.style.width = `${lowPct.toFixed(1)}%`;

    // Diagnostic telemetry grid
    diagValidEl.textContent = String(validCount);
    diagSkippedEl.textContent = String(totalSkipped);

    const winningVotes = decision === CLASS_HIGH ? highVotes : lowVotes;
    if (validCount === 1) {
      diagAgreementEl.textContent = "1/1 (100%)";
      diagVotesEl.textContent = "single frame";
    } else if (highVotes === lowVotes) {
      diagAgreementEl.textContent = `${winningVotes}/${validCount} · TIE`;
      diagVotesEl.textContent = "broken by mean";
    } else {
      const pctAgree = Math.round((winningVotes / validCount) * 100);
      diagAgreementEl.textContent = `${winningVotes}/${validCount} (${pctAgree}%)`;
      diagVotesEl.textContent = `HY ${highVotes} · LY ${lowVotes}`;
    }

    diagRawEl.textContent = `${(avgHighRaw * 100).toFixed(1)} / ${(avgLowRaw * 100).toFixed(1)} / ${(avgNoRaw * 100).toFixed(1)}%`;

    updateVolumeDisplay();
    renderLineTotals();
    updateLogStatus();

    if (window.innerWidth <= 720) {
      resultSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  } catch (_err) {
    setSysStatus("MODEL ERROR", "err");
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

// ---------- Line totals actions ----------
function undoLastOrange() {
  if (lineEntries.length === 0) return;

  const removed = lineEntries.pop();
  if (currentAnalysis && currentAnalysis.entryId === removed.id) {
    currentAnalysis.logState = "undone";
  }

  renderLineTotals();
  updateLogStatus();
}

function resetAllTotals() {
  lineEntries = [];
  if (currentAnalysis) {
    currentAnalysis.logState = "reset";
  }

  renderLineTotals();
  updateLogStatus();
}

// ---------- Event Listeners ----------
themeDarkBtn.addEventListener("click", () => setTheme("dark"));
themeLightBtn.addEventListener("click", () => setTheme("light"));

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
undoResultBtn.addEventListener("click", undoLastOrange);
undoBatchBtn.addEventListener("click", undoLastOrange);
resetBatchBtn.addEventListener("click", resetAllTotals);

// Initial render
setTheme("dark");
setSysStatus("STANDBY", "idle");
updatePhotoCountAndControls();
renderLineTotals();
