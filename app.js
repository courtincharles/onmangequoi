const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const MEALS = ["midi", "soir"];
const FORBIDDEN_NON_VEG = [
  "poulet", "boeuf", "bœuf", "porc", "veau", "agneau", "jambon", "lard", "bacon",
  "saucisse", "canard", "dinde", "viande", "poisson", "saumon", "thon", "cabillaud",
  "crevette", "moule", "huître", "calamar", "fruits de mer"
];

const INGREDIENT_DB = [
  "ail", "aubergine", "avocat", "basilic", "betterave", "beurre", "bouillon", "brocoli",
  "carotte", "champignons", "châtaignes", "cheddar", "ciboulette", "citron", "concombre",
  "coriandre", "courgette", "crème", "crème végétale", "cumin", "curcuma", "épinards",
  "farine", "fenouil", "feta", "gingembre", "gnocchis", "halloumi", "haricots noirs",
  "haricots rouges", "houmous", "lait", "lait de coco", "lentilles", "lentilles corail",
  "maïs", "menthe", "moutarde", "mozzarella", "noix", "noisettes", "nouilles", "œufs",
  "oignon", "olive", "paprika", "parmesan", "pâte feuilletée", "pâtes", "poireau",
  "pois chiches", "poivron", "pommes de terre", "potiron", "quinoa", "riz", "riz arborio",
  "salsifis", "sauce soja", "sésame", "tofu", "tomate", "tortillas", "vinaigre de cidre", "yuzu"
];

const RECIPE_IDS = ["01","02","03","04","05","06","07","08","09","10","11","12","13","14"];

let activeDiet = "vegetarien";
let state = {
  recipes: [],
  week: {},
  excluded: []
};

function normalize(str) {
  return (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function parseMinutes(str) {
  const m = String(str || "").match(/(\d+)/);
  return m ? Number(m[1]) : 30;
}

function isVegetarianRecipe(recipe) {
  const hay = normalize(
    recipe.title + " " + (recipe.ingredients || []).map(i => i.name).join(" ")
  );
  return !FORBIDDEN_NON_VEG.some(term => hay.includes(normalize(term)));
}

function matchesDiet(recipe, diet) {
  const hay = normalize(
    (recipe.title || "") + " " + (recipe.ingredients || []).map(i => i.name).join(" ")
  );
  if (diet === "tous" || diet === "vegetarien") return isVegetarianRecipe(recipe);
  if (diet === "vegetalien") {
    const animal = ["oeuf", "œuf", "fromage", "parmesan", "mozzarella", "chevre", "chèvre", "beurre", "creme", "crème", "lait"];
    return isVegetarianRecipe(recipe) && !animal.some(a => hay.includes(normalize(a)));
  }
  if (diet === "sans-gluten") {
    const gluten = ["pates", "pâtes", "gnocchis", "pate feuilletee", "pâte feuilletée", "nouilles", "tortillas", "farine", "ble", "blé"];
    return isVegetarianRecipe(recipe) && !gluten.some(g => hay.includes(normalize(g)));
  }
  if (diet === "rapide") {
    return isVegetarianRecipe(recipe) && parseMinutes(recipe.totalTime) <= 25;
  }
  return true;
}

function recipeHasExcluded(recipe) {
  if (!state.excluded.length) return false;
  const hay = normalize(
    recipe.title + " " + (recipe.ingredients || []).map(i => i.name).join(" ")
  );
  return state.excluded.some(ex => {
    const nEx = normalize(ex);
    return nEx && hay.includes(nEx);
  });
}

function getAvailableRecipes(excludeIds = []) {
  return state.recipes.filter(r =>
    matchesDiet(r, activeDiet) && !recipeHasExcluded(r) && !excludeIds.includes(r.id)
  );
}

function saveState() {
  localStorage.setItem("onmangequoi_v7_state", JSON.stringify({
    week: state.week,
    excluded: state.excluded,
    activeDiet,
    customRecipes: state.recipes.filter(r => r.isCustom)
  }));
}

async function loadRecipes() {
  const loaded = [];
  for (const id of RECIPE_IDS) {
    try {
      const res = await fetch(`data/recipes/${id}.json`);
      if (res.ok) loaded.push(await res.json());
    } catch (_) {}
  }
  const saved = JSON.parse(localStorage.getItem("onmangequoi_v7_state") || "{}");
  if (Array.isArray(saved.customRecipes)) {
    loaded.push(...saved.customRecipes);
  }
  state.recipes = loaded.filter(isVegetarianRecipe);
  state.excluded = Array.isArray(saved.excluded) ? saved.excluded : [];
  state.week = saved.week && Object.keys(saved.week).length ? saved.week : {};
  if (saved.activeDiet) activeDiet = saved.activeDiet;

  if (!Object.keys(state.week).length) {
    generateWeek(false);
  } else {
    saveState();
  }
}

function syncDietButtons() {
  document.querySelectorAll(".diet-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.diet === activeDiet);
  });
}

function setupDietButtons() {
  document.querySelectorAll(".diet-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      activeDiet = btn.dataset.diet;
      syncDietButtons();
      saveState();
      renderCatalog();
      renderWeek();
    });
  });
  syncDietButtons();
}

function generateWeek(showAlert = true) {
  const usedIds = [];
  const pool = getAvailableRecipes().length ? getAvailableRecipes() : state.recipes.filter(r => !recipeHasExcluded(r));
  const nextWeek = {};
  for (const day of DAYS) {
    nextWeek[day] = {};
    for (const meal of MEALS) {
      let candidates = pool.filter(r => !usedIds.includes(r.id));
      if (!candidates.length) candidates = pool;
      const pick = candidates[Math.floor(Math.random() * candidates.length)] || state.recipes[0];
      nextWeek[day][meal] = pick ? pick.id : null;
      if (pick && usedIds.length < pool.length) usedIds.push(pick.id);
    }
  }
  state.week = nextWeek;
  saveState();
  renderAll();
  if (showAlert) renderShopping();
}

function refreshSlot(day, meal) {
  const currentWeekIds = [];
  for (const d of DAYS) {
    for (const m of MEALS) {
      if (d === day && m === meal) continue;
      const id = state.week[d]?.[m];
      if (id) currentWeekIds.push(id);
    }
  }
  const currentId = state.week[day]?.[meal];
  let candidates = getAvailableRecipes([...currentWeekIds, currentId]);
  if (!candidates.length) {
    candidates = getAvailableRecipes(currentWeekIds);
  }
  if (!candidates.length) {
    alert("Aucune autre recette compatible sans doublon pour ce régime.");
    return;
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  state.week[day][meal] = pick.id;
  saveState();
  renderWeek();
  renderShopping();
}

function renderWeek() {
  const grid = document.getElementById("week-grid");
  grid.innerHTML = "";
  for (const day of DAYS) {
    const card = document.createElement("div");
    card.className = "day-card";
    card.innerHTML = `<h3>${day}</h3>`;
    for (const meal of MEALS) {
      const id = state.week[day]?.[meal];
      const recipe = state.recipes.find(r => r.id === id) || getAvailableRecipes()[0];
      const warn = recipe && recipeHasExcluded(recipe) ? ` <span style="color:#9c4221">⚠ exclu</span>` : "";
      const slot = document.createElement("div");
      slot.className = "slot-card";
      slot.innerHTML = `
        <div>
          <div class="slot-meta">${meal === "midi" ? "Midi" : "Soir"}${warn}</div>
          <div class="slot-title" data-id="${recipe?.id || ""}">${recipe ? recipe.title : "Aucune recette"}</div>
        </div>
        <button class="refresh-btn" title="Changer (sans doublon)" data-day="${day}" data-meal="${meal}">↻</button>
      `;
      slot.querySelector(".slot-title").addEventListener("click", () => recipe && openRecipeSheet(recipe.id));
      slot.querySelector(".refresh-btn").addEventListener("click", () => refreshSlot(day, meal));
      card.appendChild(slot);
    }
    grid.appendChild(card);
  }
}

function renderCatalog() {
  const grid = document.getElementById("catalog-grid");
  grid.innerHTML = "";
  const list = state.recipes.filter(r => matchesDiet(r, activeDiet));
  if (!list.length) {
    grid.innerHTML = "<p>Aucune recette ne correspond à ce filtre.</p>";
    return;
  }
  for (const r of list) {
    const excludedFlag = recipeHasExcluded(r);
    const card = document.createElement("div");
    card.className = "recipe-card";
    card.innerHTML = `
      <img src="${r.image || "assets/recipes/01.svg"}" alt="${r.title}" />
      <div class="recipe-card-body">
        <h3>${r.title}</h3>
        <p>${r.totalTime || "30 min"} · ${r.servings || "2 pers."}${excludedFlag ? " · ⚠ Exclu" : ""}</p>
      </div>
    `;
    card.addEventListener("click", () => openRecipeSheet(r.id));
    grid.appendChild(card);
  }
}

function renderShopping() {
  const container = document.getElementById("shopping-list");
  const agg = new Map();

  for (const day of DAYS) {
    for (const meal of MEALS) {
      const id = state.week[day]?.[meal];
      const recipe = state.recipes.find(r => r.id === id);
      if (!recipe) continue;
      for (const ing of recipe.ingredients || []) {
        const key = `${normalize(ing.name)}|${normalize(ing.unit || "")}`;
        const qtyNum = parseFloat(String(ing.qty || "0").replace(",", "."));
        if (!agg.has(key)) {
          agg.set(key, {
            name: ing.name,
            unit: ing.unit || "",
            qty: isNaN(qtyNum) ? 0 : qtyNum,
            rawLabels: isNaN(qtyNum) && ing.qty ? [ing.qty] : [],
            recipes: new Set([recipe.title])
          });
        } else {
          const entry = agg.get(key);
          if (!isNaN(qtyNum)) entry.qty += qtyNum;
          else if (ing.qty) entry.rawLabels.push(ing.qty);
          entry.recipes.add(recipe.title);
        }
      }
    }
  }

  if (!agg.size) {
    container.innerHTML = "<p>Aucun ingrédient dans le planning actuel.</p>";
    return;
  }

  container.innerHTML = "";
  const sorted = [...agg.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  for (const item of sorted) {
    const dose = item.qty > 0
      ? `${Number.isInteger(item.qty) ? item.qty : item.qty.toFixed(1)} ${item.unit}`.trim()
      : (item.rawLabels.join(" + ") || "à doser");
    const row = document.createElement("div");
    row.className = "shopping-item";
    row.innerHTML = `
      <div><strong>${item.name}</strong> — <span>${dose}</span></div>
      <div class="shopping-sources">${[...item.recipes].slice(0, 2).join(", ")}</div>
    `;
    container.appendChild(row);
  }
}

function openRecipeSheet(id) {
  const r = state.recipes.find(item => item.id === id);
  if (!r) return;
  const ings = (r.ingredients || []).map(i =>
    `<div>• ${i.qty ? i.qty + " " : ""}${i.unit ? i.unit + " de " : ""}${i.name}</div>`
  ).join("");
  const steps = (r.steps || []).map(s => `<li>${s}</li>`).join("");

  document.getElementById("recipe-sheet-content").innerHTML = `
    <div class="sheet-header">
      <div>
        <span class="sheet-level">Niveau : ${r.level || "Facile"}</span>
        <h2 class="sheet-title">${r.title}</h2>
      </div>
      <img class="sheet-img" src="${r.image || "assets/recipes/01.svg"}" alt="${r.title}" />
    </div>
    <div class="sheet-times">
      <div><strong>Quantité</strong>${r.servings || "2 pers."}</div>
      <div><strong>Préparation</strong>${r.prepTime || "15 min"}</div>
      <div><strong>Repos</strong>${r.restTime || "0 min"}</div>
      <div><strong>Cuisson / Total</strong>${r.cookTime || "15 min"} (${r.totalTime || "30 min"})</div>
    </div>
    <div class="sheet-section">
      <h4>Ingrédients</h4>
      <div class="sheet-ing-grid">${ings}</div>
    </div>
    <div class="sheet-section">
      <h4>Préparation</h4>
      <ol>${steps}</ol>
      <div class="sheet-footer">BON APPÉTIT !</div>
    </div>
  `;
  document.getElementById("recipe-modal").classList.remove("hidden");
}

function setupExclusions() {
  const input = document.getElementById("exclude-input");
  const list = document.getElementById("autocomplete-list");
  const btn = document.getElementById("btn-add-exclusion");

  function updateAutocomplete() {
    const q = normalize(input.value);
    if (!q) { list.classList.add("hidden"); return; }
    const matches = INGREDIENT_DB.filter(x => normalize(x).includes(q)).slice(0, 8);
    list.innerHTML = "";
    for (const m of matches) {
      const div = document.createElement("div");
      div.className = "autocomplete-item";
      div.innerHTML = `<span>${m}</span><small>base</small>`;
      div.addEventListener("click", () => {
        input.value = m;
        list.classList.add("hidden");
      });
      list.appendChild(div);
    }
    const exactInDb = INGREDIENT_DB.some(x => normalize(x) === q);
    if (!exactInDb) {
      const customDiv = document.createElement("div");
      customDiv.className = "autocomplete-item";
      customDiv.innerHTML = `<span>Exclure "${input.value.trim()}" (hors base)</span><small>personnalisé</small>`;
      customDiv.addEventListener("click", () => {
        list.classList.add("hidden");
        addExclusion(input.value.trim());
        input.value = "";
      });
      list.appendChild(customDiv);
    }
    list.classList.remove("hidden");
  }

  function addExclusion(val) {
    const clean = (val || "").trim();
    if (!clean) return;
    if (!state.excluded.some(x => normalize(x) === normalize(clean))) {
      state.excluded.push(clean);
      saveState();
      renderExclusions();
      renderWeek();
      renderCatalog();
    }
  }

  input.addEventListener("input", updateAutocomplete);
  btn.addEventListener("click", () => {
    addExclusion(input.value);
    input.value = "";
    list.classList.add("hidden");
  });
}

function renderExclusions() {
  const wrap = document.getElementById("excluded-chips");
  wrap.innerHTML = "";
  for (const ex of state.excluded) {
    const inDb = INGREDIENT_DB.some(x => normalize(x) === normalize(ex));
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.innerHTML = `${ex} <small>(${inDb ? "base" : "rare/hors base"})</small> <button aria-label="Retirer">×</button>`;
    chip.querySelector("button").addEventListener("click", () => {
      state.excluded = state.excluded.filter(x => x !== ex);
      saveState();
      renderExclusions();
      renderWeek();
      renderCatalog();
    });
    wrap.appendChild(chip);
  }
}

function setupAddRecipe() {
  const modal = document.getElementById("add-recipe-modal");
  document.getElementById("btn-open-add-recipe").addEventListener("click", () => modal.classList.remove("hidden"));

  document.getElementById("add-recipe-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("new-title").value.trim();
    const prep = Number(document.getElementById("new-prep").value || 0);
    const rest = Number(document.getElementById("new-rest").value || 0);
    const cook = Number(document.getElementById("new-cook").value || 0);

    let imageUrl = "assets/recipes/01.svg";
    const fileInput = document.getElementById("new-image-file");
    if (fileInput.files && fileInput.files[0]) {
      imageUrl = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(fileInput.files[0]);
      });
    }

    const ingredients = document.getElementById("new-ingredients").value
      .split("\n").map(l => l.trim()).filter(Boolean)
      .map(line => {
        const parts = line.split("|").map(s => s.trim());
        if (parts.length >= 3) return { qty: parts[0], unit: parts[1], name: parts.slice(2).join(" ") };
        return { qty: "1", unit: "portion", name: line };
      });

    const steps = document.getElementById("new-steps").value
      .split("\n").map(l => l.trim()).filter(Boolean);

    const newRecipe = {
      id: "custom-" + Date.now(),
      title,
      level: "Maison",
      servings: "2 personnes",
      prepTime: `${prep} min`,
      restTime: `${rest} min`,
      cookTime: `${cook} min`,
      totalTime: `${prep + rest + cook} min`,
      image: imageUrl,
      ingredients,
      steps,
      isCustom: true
    };

    if (!isVegetarianRecipe(newRecipe)) {
      alert("Cette recette contient de la viande, du poisson ou des fruits de mer : refusée en mode végétarien.");
      return;
    }

    state.recipes.push(newRecipe);
    saveState();
    modal.classList.add("hidden");
    e.target.reset();
    renderCatalog();
    renderShopping();
  });
}

function setupTabsAndModals() {
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
      if (tab.dataset.tab === "shopping") renderShopping();
    });
  });

  document.querySelectorAll("[data-close]").forEach(el => {
    el.addEventListener("click", () => {
      document.getElementById(el.dataset.close).classList.add("hidden");
    });
  });

  document.getElementById("btn-generate-week").addEventListener("click", () => generateWeek(true));
  document.getElementById("btn-copy-shopping").addEventListener("click", () => {
    const lines = [...document.querySelectorAll(".shopping-item")].map(el => el.innerText.replace("\n", " — "));
    navigator.clipboard?.writeText(lines.join("\n"));
  });
}

function renderAll() {
  syncDietButtons();
  renderWeek();
  renderCatalog();
  renderShopping();
  renderExclusions();
}

(async function init() {
  setupTabsAndModals();
  setupDietButtons();
  setupExclusions();
  setupAddRecipe();
  await loadRecipes();
  renderAll();
})();
