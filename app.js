const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const EXCLUDE_POOL = [
  "coriandre", "champignons", "fromage de chèvre", "feta", "avocat", "olive",
  "poivron", "épinards", "tofu", "oignon", "ail", "tomate", "courgette",
  "aubergine", "brocoli", "chou-fleur", "poireaux", "lentilles", "pois chiches",
  "haricots noirs", "maïs", "œufs", "crème fraîche", "lait de coco", "noix",
  "noisettes", "cacahuètes", "gingembre", "moutarde", "menthe"
];
const CAT_LABELS = {
  legumes: "Fruits & légumes",
  feculents: "Féculents",
  cremerie: "Crèmerie & œufs",
  frais: "Rayon frais",
  epicerie: "Épicerie",
  divers: "Autres"
};
const KEYS = {
  excluded: "omq_v4_excluded",
  plan: "omq_v4_plan",
  stock: "omq_v4_stock",
  custom: "omq_v4_custom",
  customRecipes: "omq_v4_custom_recipes"
};

let baseRecipes = [];
let customRecipes = JSON.parse(localStorage.getItem(KEYS.customRecipes) || "[]");
let excluded = new Set(JSON.parse(localStorage.getItem(KEYS.excluded) || "[]"));
let plan = JSON.parse(localStorage.getItem(KEYS.plan) || "null");
let stock = new Set(JSON.parse(localStorage.getItem(KEYS.stock) || "[]"));
let customItems = JSON.parse(localStorage.getItem(KEYS.custom) || "[]");

const $ = (id) => document.getElementById(id);

function allRecipes() {
  return [...customRecipes, ...baseRecipes];
}

async function loadRecipes() {
  const [r1, r2] = await Promise.all([
    fetch("data/recipes/01.json").then(r => r.json()),
    fetch("data/recipes/02.json").then(r => r.json())
  ]);
  baseRecipes = [...r1, ...r2];
}

function isAllowed(recipe) {
  if (!excluded.size) return true;
  const text = [recipe.title, ...(recipe.tags || []), ...(recipe.ingredients || []).map(i => i.name)].join(" ").toLowerCase();
  return ![...excluded].some(term => text.includes(term.toLowerCase()));
}

function pickMeal(slot, usedIds = new Set()) {
  const recipes = allRecipes();
  const allowed = recipes.filter(isAllowed);
  const base = allowed.length >= 6 ? allowed : recipes;
  const slotPool = base.filter(r => (r.mealType || []).includes(slot));
  const pool = slotPool.length ? slotPool : base;
  const fresh = pool.filter(r => !usedIds.has(r.id));
  const src = fresh.length ? fresh : pool;
  return src[Math.floor(Math.random() * src.length)];
}

function generateWeek() {
  const used = new Set();
  plan = DAYS.map(day => {
    const lunch = pickMeal("lunch", used);
    used.add(lunch.id);
    const dinner = pickMeal("dinner", used);
    used.add(dinner.id);
    return { day, lunchId: lunch.id, dinnerId: dinner.id };
  });
  localStorage.setItem(KEYS.plan, JSON.stringify(plan));
  renderPlan();
  renderShopping();
}

function renderExclusions() {
  const box = $("exclude-chips");
  box.innerHTML = "";
  const allTerms = [...new Set([...EXCLUDE_POOL, ...excluded])];
  allTerms.forEach(term => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip" + (excluded.has(term) ? " active" : "");
    b.textContent = (excluded.has(term) ? "✕ " : "") + term;
    b.onclick = () => {
      if (excluded.has(term)) excluded.delete(term);
      else excluded.add(term);
      localStorage.setItem(KEYS.excluded, JSON.stringify([...excluded]));
      renderExclusions();
    };
    box.appendChild(b);
  });
  const count = allRecipes().filter(isAllowed).length;
  $("exclude-summary").textContent = excluded.size
    ? `${excluded.size} exclu(s) • ${count} recettes compatibles`
    : `Aucun aliment exclu • ${count} recettes`;
}

function getRecipe(id) {
  const recipes = allRecipes();
  return recipes.find(r => r.id === id) || recipes[0];
}

function openDetail(recipe) {
  $("modal-img").src = recipe.image || "assets/recipes/pates-legumes-rotis.webp";
  $("modal-title").textContent = recipe.title;
  const totalTime = (recipe.prepMin || 0) + (recipe.cookMin || 0);
  $("modal-meta").innerHTML = `
    <span class="pill">Prépa ${recipe.prepMin || 0} min</span>
    <span class="pill">Cuisson ${recipe.cookMin || 0} min</span>
    <span class="pill">Total ${totalTime} min</span>
    <span class="pill">${recipe.servings || 4} pers.</span>
  `;
  $("modal-tools").textContent = (recipe.tools || ["Casserole", "Poêle"]).join(" • ");
  $("modal-ingredients").innerHTML = (recipe.ingredients || [])
    .map(i => `<li>${i.name} — <strong>${i.qty} ${i.unit}</strong></li>`).join("");
  $("modal-steps").innerHTML = (recipe.steps || [])
    .map(s => `<li>${s}</li>`).join("");
  $("detail-modal").classList.remove("hidden");
}

function renderPlan() {
  if (!plan) return;
  const wrap = $("plan-list");
  wrap.innerHTML = "";
  plan.forEach((entry, dIdx) => {
    const card = document.createElement("section");
    card.className = "day-card";
    card.innerHTML = `<div class="day-header">${entry.day}</div><div class="meals"></div>`;
    const mealsBox = card.querySelector(".meals");

    [["lunch", "Midi", entry.lunchId], ["dinner", "Soir", entry.dinnerId]].forEach(([slot, label, id]) => {
      const r = getRecipe(id);
      const total = (r.prepMin || 0) + (r.cookMin || 0);
      const m = document.createElement("article");
      m.className = "meal-card";
      m.innerHTML = `
        <div class="meal-hero">
          <img src="${r.image}" alt="${r.title}" onerror="this.style.display='none'" />
          <span class="slot-badge">${label}</span>
          <span class="time-badge">${total} min</span>
        </div>
        <div class="meal-body">
          <div class="meal-title">${r.title}</div>
          <div class="meal-actions">
            <button type="button" class="btn small btn-detail">Recette &amp; étapes</button>
            <button type="button" class="btn small btn-refresh">↻ Rafraîchir</button>
          </div>
        </div>
      `;
      m.querySelector(".meal-hero").onclick = () => openDetail(r);
      m.querySelector(".meal-title").onclick = () => openDetail(r);
      m.querySelector(".btn-detail").onclick = () => openDetail(r);
      m.querySelector(".btn-refresh").onclick = () => {
        const next = pickMeal(slot, new Set([r.id]));
        if (slot === "lunch") plan[dIdx].lunchId = next.id;
        else plan[dIdx].dinnerId = next.id;
        localStorage.setItem(KEYS.plan, JSON.stringify(plan));
        renderPlan();
        renderShopping();
      };
      mealsBox.appendChild(m);
    });
    wrap.appendChild(card);
  });
}

function renderCatalog() {
  const q = ($("catalog-search").value || "").trim().toLowerCase();
  const list = allRecipes().filter(r => {
    if (!q) return true;
    const hay = [r.title, ...(r.ingredients || []).map(i => i.name), ...(r.tags || [])].join(" ").toLowerCase();
    return hay.includes(q);
  });
  $("catalog-count").textContent = `${list.length} recette(s) (${customRecipes.length} ajoutée(s) sur cet appareil)`;
  const wrap = $("catalog-list");
  wrap.innerHTML = "";
  list.forEach(r => {
    const isCustom = customRecipes.some(c => c.id === r.id);
    const total = (r.prepMin || 0) + (r.cookMin || 0);
    const card = document.createElement("article");
    card.className = "catalog-card";
    card.innerHTML = `
      <img class="catalog-thumb" src="${r.image}" alt="${r.title}" onerror="this.style.display='none'" />
      <div class="catalog-meta">
        <div class="catalog-title">${r.title}${isCustom ? '<span class="badge-custom">Perso</span>' : ''}</div>
        <div class="catalog-sub">${total} min • ${(r.ingredients || []).length} ingrédients</div>
        <div class="row">
          <button type="button" class="btn small btn-view">Voir</button>
          ${isCustom ? '<button type="button" class="btn small btn-del">Supprimer</button>' : ''}
        </div>
      </div>
    `;
    card.querySelector(".catalog-title").onclick = () => openDetail(r);
    card.querySelector(".btn-view").onclick = () => openDetail(r);
    const del = card.querySelector(".btn-del");
    if (del) {
      del.onclick = () => {
        customRecipes = customRecipes.filter(c => c.id !== r.id);
        localStorage.setItem(KEYS.customRecipes, JSON.stringify(customRecipes));
        renderCatalog();
        renderExclusions();
      };
    }
    wrap.appendChild(card);
  });
}

function renderShopping() {
  const agg = new Map();
  if (plan) {
    plan.forEach(entry => {
      [getRecipe(entry.lunchId), getRecipe(entry.dinnerId)].forEach(r => {
        (r.ingredients || []).forEach(ing => {
          const key = `${ing.name.toLowerCase()}__${ing.unit}`;
          const prev = agg.get(key) || { name: ing.name, qty: 0, unit: ing.unit, category: ing.category || "divers" };
          prev.qty = Math.round((prev.qty + Number(ing.qty || 0)) * 100) / 100;
          agg.set(key, prev);
        });
      });
    });
  }
  const groups = new Map();
  [...agg.values()].forEach(item => {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  });

  const wrap = $("shopping-list");
  wrap.innerHTML = "";
  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([cat, items]) => {
    const c = document.createElement("div");
    c.className = "cat-card";
    c.innerHTML = `<div class="cat-title">${CAT_LABELS[cat] || cat}</div>`;
    items.sort((a, b) => a.name.localeCompare(b.name)).forEach(item => {
      const key = `${item.name.toLowerCase()}__${item.unit}`;
      const done = stock.has(key);
      const row = document.createElement("div");
      row.className = "shop-row" + (done ? " done" : "");
      row.innerHTML = `<span><strong>${item.name}</strong> — ${item.qty} ${item.unit}</span><button type="button" class="btn small">${done ? "En stock" : "À acheter"}</button>`;
      row.querySelector("button").onclick = () => {
        if (stock.has(key)) stock.delete(key);
        else stock.add(key);
        localStorage.setItem(KEYS.stock, JSON.stringify([...stock]));
        renderShopping();
      };
      c.appendChild(row);
    });
    wrap.appendChild(c);
  });

  if (customItems.length) {
    const c = document.createElement("div");
    c.className = "cat-card";
    c.innerHTML = `<div class="cat-title">Ajouts manuels</div>`;
    customItems.forEach((name, idx) => {
      const row = document.createElement("div");
      row.className = "shop-row";
      row.innerHTML = `<span>${name}</span><button type="button" class="btn small">Retirer</button>`;
      row.querySelector("button").onclick = () => {
        customItems.splice(idx, 1);
        localStorage.setItem(KEYS.custom, JSON.stringify(customItems));
        renderShopping();
      };
      c.appendChild(row);
    });
    wrap.appendChild(c);
  }
}

/* --- Recadrage image (drag + zoom sur canvas 16:10) --- */
const cropCanvas = $("crop-canvas");
const cropCtx = cropCanvas.getContext("2d");
let cropImg = null;
let cropZoom = 1;
let cropPanX = 0;
let cropPanY = 0;
let dragging = false;
let dragStartX = 0, dragStartY = 0;

function drawCrop() {
  const cw = cropCanvas.width;
  const ch = cropCanvas.height;
  cropCtx.clearRect(0, 0, cw, ch);
  cropCtx.fillStyle = "#1e241f";
  cropCtx.fillRect(0, 0, cw, ch);
  if (!cropImg) return;

  const baseScale = Math.max(cw / cropImg.width, ch / cropImg.height);
  const scale = baseScale * cropZoom;
  const dw = cropImg.width * scale;
  const dh = cropImg.height * scale;

  const maxX = Math.max(0, (dw - cw) / 2);
  const maxY = Math.max(0, (dh - ch) / 2);
  cropPanX = Math.max(-maxX, Math.min(maxX, cropPanX));
  cropPanY = Math.max(-maxY, Math.min(maxY, cropPanY));

  const dx = (cw - dw) / 2 + cropPanX;
  const dy = (ch - dh) / 2 + cropPanY;
  cropCtx.drawImage(cropImg, dx, dy, dw, dh);
}

function resetCrop() {
  cropZoom = 1;
  cropPanX = 0;
  cropPanY = 0;
  $("crop-zoom").value = "1";
  drawCrop();
}

function exportCroppedDataUrl() {
  if (!cropImg) return "assets/recipes/pates-legumes-rotis.webp";
  const out = document.createElement("canvas");
  out.width = 640;
  out.height = 400;
  const ctx = out.getContext("2d");
  const ratio = out.width / cropCanvas.width;
  const baseScale = Math.max(out.width / cropImg.width, out.height / cropImg.height);
  const scale = baseScale * cropZoom;
  const dw = cropImg.width * scale;
  const dh = cropImg.height * scale;
  const dx = (out.width - dw) / 2 + cropPanX * ratio;
  const dy = (out.height - dh) / 2 + cropPanY * ratio;
  ctx.drawImage(cropImg, dx, dy, dw, dh);
  return out.toDataURL("image/jpeg", 0.82);
}

function parseStepsFromText(raw) {
  const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (lines.length > 1) return lines.map(l => l.replace(/^\d+[.)\-]\s*/, ""));
  if (lines.length === 1) {
    const sentences = lines[0].split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
    return sentences.length ? sentences : [lines[0]];
  }
  return ["Prépare et cuis les ingrédients selon ta recette."];
}

function parseIngredientsFromText(raw) {
  const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return [{ name: "ingrédients maison", qty: 1, unit: "portion", category: "divers" }];
  return lines.map(line => {
    const parts = line.split(":").map(p => p.trim());
    return {
      name: parts[0] || line,
      qty: Number(parts[1]) || 1,
      unit: parts[2] || "portion",
      category: parts[3] || "divers"
    };
  });
}

function buildRecipeFromForm() {
  const title = ($("rec-title").value || "").trim() || "Recette maison";
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString().slice(-4);
  const mealSel = $("rec-meal").value;
  const mealType = mealSel === "both" ? ["lunch", "dinner"] : [mealSel];
  const tools = ($("rec-tools").value || "Poêle, Casserole").split(",").map(s => s.trim()).filter(Boolean);
  return {
    id: slug,
    title,
    mealType,
    tags: ["maison"],
    prepMin: Number($("rec-prep").value) || 0,
    cookMin: Number($("rec-cook").value) || 0,
    servings: Number($("rec-servings").value) || 4,
    tools,
    ingredients: parseIngredientsFromText($("rec-ingredients").value || ""),
    steps: parseStepsFromText($("rec-raw-text").value || ""),
    image: exportCroppedDataUrl()
  };
}

function setTab(tab) {
  $("view-plan").classList.toggle("hidden", tab !== "plan");
  $("view-catalog").classList.toggle("hidden", tab !== "catalog");
  $("view-shopping").classList.toggle("hidden", tab !== "shopping");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "catalog") renderCatalog();
}

async function init() {
  await loadRecipes();
  renderExclusions();
  drawCrop();

  $("accordion-trigger").onclick = () => {
    const body = $("accordion-body");
    const open = body.classList.toggle("hidden") === false;
    $("accordion-arrow").textContent = open ? "▴" : "▾";
  };
  $("btn-add-exclude").onclick = () => {
    const v = $("exclude-input").value.trim().toLowerCase();
    if (!v) return;
    excluded.add(v);
    localStorage.setItem(KEYS.excluded, JSON.stringify([...excluded]));
    $("exclude-input").value = "";
    renderExclusions();
  };
  $("btn-apply").onclick = () => {
    $("accordion-body").classList.add("hidden");
    $("accordion-arrow").textContent = "▾";
    generateWeek();
    setTab("plan");
  };
  $("btn-generate-top").onclick = generateWeek;
  $("btn-add-custom").onclick = () => {
    const v = $("custom-input").value.trim();
    if (!v) return;
    customItems.push(v);
    localStorage.setItem(KEYS.custom, JSON.stringify(customItems));
    $("custom-input").value = "";
    renderShopping();
  };
  $("catalog-search").oninput = renderCatalog;
  document.querySelectorAll(".nav-btn").forEach(b => b.onclick = () => setTab(b.dataset.tab));

  $("btn-open-add").onclick = () => $("add-modal").classList.remove("hidden");
  $("btn-catalog-add").onclick = () => $("add-modal").classList.remove("hidden");
  $("add-close").onclick = () => $("add-modal").classList.add("hidden");
  $("add-modal").onclick = (e) => { if (e.target.id === "add-modal") $("add-modal").classList.add("hidden"); };

  $("rec-file").onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        cropImg = img;
        $("crop-hint").classList.add("hidden");
        resetCrop();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  $("crop-zoom").oninput = (e) => { cropZoom = Number(e.target.value) || 1; drawCrop(); };
  $("crop-reset").onclick = resetCrop;

  cropCanvas.onpointerdown = (e) => {
    if (!cropImg) return;
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    cropCanvas.setPointerCapture(e.pointerId);
  };
  cropCanvas.onpointermove = (e) => {
    if (!dragging) return;
    const rect = cropCanvas.getBoundingClientRect();
    const scaleX = cropCanvas.width / rect.width;
    const scaleY = cropCanvas.height / rect.height;
    cropPanX += (e.clientX - dragStartX) * scaleX;
    cropPanY += (e.clientY - dragStartY) * scaleY;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    drawCrop();
  };
  cropCanvas.onpointerup = () => { dragging = false; };

  $("rec-save").onclick = () => {
    const rec = buildRecipeFromForm();
    customRecipes.unshift(rec);
    try {
      localStorage.setItem(KEYS.customRecipes, JSON.stringify(customRecipes));
    } catch {
      alert("Image un peu lourde pour le stockage local : la recette est ajoutée pour cette session.");
    }
    $("add-modal").classList.add("hidden");
    renderExclusions();
    renderCatalog();
    setTab("catalog");
  };

  $("rec-export-json").onclick = () => {
    const rec = buildRecipeFromForm();
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${rec.id}.json`;
    a.click();
  };

  $("modal-close").onclick = () => $("detail-modal").classList.add("hidden");
  $("detail-modal").onclick = (e) => { if (e.target.id === "detail-modal") $("detail-modal").classList.add("hidden"); };

  if (!plan) generateWeek();
  else {
    $("accordion-body").classList.add("hidden");
    renderPlan();
    renderShopping();
  }
}

init();
