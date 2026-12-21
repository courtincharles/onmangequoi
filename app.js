const DAYS = ["Jour 1", "Jour 2", "Jour 3"];
const MEALS = ["midi", "soir"];
const FORBIDDEN_NON_VEG = [
  "poulet", "boeuf", "bœuf", "porc", "veau", "agneau", "jambon", "lard", "bacon",
  "saucisse", "canard", "dinde", "viande", "poisson", "saumon", "thon", "cabillaud",
  "crevette", "moule", "huître", "calamar", "fruits de mer"
];

// Grande base de données d'aliments (légumes, fruits, féculents, légumineuses, fromages, herbes, épices, condiments, noix, etc.)
const INGREDIENT_DB = [
  // Légumes
  "ail", "artichaut", "asperge", "aubergine", "avocat", "betterave", "blette", "brocoli",
  "carotte", "céleri", "céleri-rave", "champignons", "champignons de paris", "cèpes", "chanterelles",
  "chou", "chou blanc", "chou rouge", "chou-fleur", "chou de bruxelles", "chou kale", "chou chinois",
  "citrouille", "concombre", "courge", "courge butternut", "courgette", "cresson", "échalote",
  "endive", "épinards", "fenouil", "fève", "haricot vert", "haricot beurre", "laitue", "mâche",
  "maïs", "navet", "oignon", "oignon rouge", "oignon nouveau", "olive", "olive noire", "olive verte",
  "oseille", "panais", "patate douce", "petit pois", "piment", "piment d'espelette", "poireau",
  "poivron", "poivron rouge", "poivron jaune", "poivron vert", "pommes de terre", "potimarron",
  "potiron", "radis", "radis noir", "rhubarbe", "roquette", "salsifis", "topinambour", "tomate",
  "tomate cerise", "tomate séchée", "tomate pelée", "cornichon", "câpre", "bambou", "germes de soja",
  // Fruits
  "abricot", "ananas", "banane", "cassis", "cerise", "citron", "citron vert", "clémentine",
  "coing", "datte", "figue", "fraise", "framboise", "grenade", "groseille", "kiwi", "litchi",
  "mandarine", "mangue", "melon", "mirabelle", "mûre", "myrtille", "nectarine", "orange",
  "pamplemousse", "papaye", "pastèque", "pêche", "poire", "pomme", "prune", "pruneau", "raisin",
  "raisin sec", "yuzu", "noix de coco", "cranberry",
  // Féculents, céréales & pâtes
  "avoine", "flocons d'avoine", "blé", "boulgour", "chapelure", "couscous", "semoule",
  "farine", "farine de blé", "farine de maïs", "farine de pois chiches", "farine de riz",
  "farine de sarrasin", "fécule de maïs", "maïzena", "gnocchis", "lasagnes", "macaroni",
  "millet", "nouilles", "nouilles de riz", "nouilles soba", "nouilles udon", "orge", "pain",
  "pain de mie", "pain pita", "pain complet", "baguette", "pâte brisée", "pâte feuilletée",
  "pâte à pizza", "pâtes", "penne", "spaghetti", "tagliatelle", "fusilli", "polenta", "quinoa",
  "riz", "riz arborio", "riz basmati", "riz complet", "riz jasmin", "riz rond", "sarrasin",
  "tapioca", "tortillas", "vermicelles",
  // Légumineuses & protéines végétales
  "edamame", "fèves sèches", "haricots blancs", "haricots noirs", "haricots rouges", "houmous",
  "lentilles", "lentilles blondes", "lentilles corail", "lentilles vertes", "pois cassés",
  "pois chiches", "protéines de soja", "seitan", "tempeh", "tofu", "tofu fumé", "tofu soyeux",
  "falafel", "lupin",
  // Produits laitiers, œufs & alternatives
  "beurre", "beurre demi-sel", "brie", "burrata", "camembert", "cheddar", "chèvre",
  "fromage de chèvre", "comté", "crème", "crème fraîche", "crème liquide", "crème végétale",
  "emmental", "feta", "fromage blanc", "fromage râpé", "gorgonzola", "gouda", "gruyère",
  "halloumi", "lait", "lait d'amande", "lait d'avoine", "lait de coco", "lait de riz",
  "lait de soja", "margarine", "mascarpone", "mozzarella", "œufs", "parmesan", "pecorino",
  "reblochon", "ricotta", "roquefort", "saint-nectaire", "yaourt", "yaourt grec", "yaourt végétal",
  // Herbes aromatiques
  "aneth", "basilic", "cerfeuil", "ciboulette", "coriandre", "estragon", "laurier",
  "marjolaine", "menthe", "origan", "persil", "persil plat", "romarin", "sarriette", "sauge",
  "thym", "citronnelle",
  // Épices
  "anis", "badiane", "cannelle", "cardamome", "clous de girofle", "cumin", "curcuma", "curry",
  "garam masala", "gingembre", "muscade", "paprika", "paprika fumé", "piment de cayenne",
  "poivre", "poivre noir", "poivre blanc", "poivre vert", "ras el hanout", "safran", "sel",
  "sumac", "zaatar", "cinq épices", "coriandre moulue", "fenugrec",
  // Condiments, huiles, sauces & aides culinaires
  "bouillon", "bouillon de légumes", "concentré de tomate", "coulis de tomate", "harissa",
  "huile d'olive", "huile de colza", "huile de sésame", "huile de tournesol", "huile de coco",
  "ketchup", "levure de bière", "levure chimique", "levure boulangère", "mayonnaise", "miel",
  "miso", "moutarde", "moutarde à l'ancienne", "pesto", "pesto rouge", "sauce barbecue",
  "sauce soja", "sauce tamari", "sauce teriyaki", "sauce tomate", "sauce sriracha",
  "sirop d'érable", "sirop d'agave", "tahini", "tapenade", "vinaigre balsamique",
  "vinaigre de cidre", "vinaigre de riz", "vinaigre blanc", "vinaigre de vin",
  // Noix, graines & fruits secs
  "amande", "cacahuète", "beurre de cacahuète", "châtaignes", "graines de chia",
  "graines de courge", "graines de lin", "graines de pavot", "graines de sésame",
  "graines de tournesol", "noisettes", "noix", "noix de cajou", "noix de macadamia",
  "noix de pécan", "pignons de pin", "pistache", "sésame",
  // Divers / sucré
  "cacao", "chocolat", "chocolat noir", "sucre", "sucre roux", "sucre glace", "vanille",
  "algues", "nori", "wakamé"
].sort((a, b) => a.localeCompare(b, "fr"));

const RECIPE_IDS = ["01","02","03","04","05","06","07","08","09","10","11","12","13","14"];

let activeDiet = "vegetarien";
let recipeIdToDelete = null;
let state = {
  recipes: [],
  week: {},
  excluded: [],
  checkedShopping: {},
  deletedRecipeIds: []
};

function normalize(str) {
  return (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function parseMinutes(str) {
  if (typeof str === "number" && !isNaN(str)) return str;
  const s = String(str || "").toLowerCase();
  let total = 0;
  const hMatch = s.match(/(\d+)\s*h/);
  const mMatch = s.match(/h\s*(\d+)/) || s.match(/(\d+)\s*m/);
  if (hMatch) {
    total += Number(hMatch[1]) * 60;
    const afterH = s.match(/h\s*(\d+)/);
    if (afterH) total += Number(afterH[1]);
    return total;
  }
  const numMatch = s.match(/(\d+)/);
  return numMatch ? Number(numMatch[1]) : 0;
}

// Formatage demandé : <= 59 min -> "XX min", >= 60 min -> "1H", "1H10", "1H20", etc.
function formatDuration(minutes) {
  const mTotal = Math.max(0, Math.round(Number(minutes) || 0));
  if (mTotal < 60) return `${mTotal} min`;
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  if (m === 0) return `${h}H`;
  return `${h}H${String(m).padStart(2, "0")}`;
}

function formatTimeString(val) {
  return formatDuration(parseMinutes(val));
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
  localStorage.setItem("onmangequoi_v8_state", JSON.stringify({
    week: state.week,
    excluded: state.excluded,
    checkedShopping: state.checkedShopping,
    deletedRecipeIds: state.deletedRecipeIds,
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
  const saved = JSON.parse(localStorage.getItem("onmangequoi_v8_state") || "{}");
  if (Array.isArray(saved.customRecipes)) {
    loaded.push(...saved.customRecipes);
  }
  state.deletedRecipeIds = Array.isArray(saved.deletedRecipeIds) ? saved.deletedRecipeIds : [];
  state.recipes = loaded.filter(r => isVegetarianRecipe(r) && !state.deletedRecipeIds.includes(r.id));
  state.excluded = Array.isArray(saved.excluded) ? saved.excluded : [];
  state.checkedShopping = saved.checkedShopping && typeof saved.checkedShopping === "object" ? saved.checkedShopping : {};
  state.week = saved.week && Object.keys(saved.week).length ? saved.week : {};
  if (saved.activeDiet) activeDiet = saved.activeDiet;

  // Vérifier que les clés de state.week correspondent aux 3 jours
  const hasAllDays = DAYS.every(d => state.week[d]);
  if (!hasAllDays) {
    generateWeek(false);
  } else {
    saveState();
  }
}

function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach(t => {
    t.classList.toggle("active", t.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach(p => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
  if (tabName === "shopping") renderShopping();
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
      const totalLabel = recipe ? formatTimeString(recipe.totalTime) : "";
      const slot = document.createElement("div");
      slot.className = "slot-card";
      slot.innerHTML = `
        <div>
          <div class="slot-meta">${meal === "midi" ? "Midi" : "Soir"}${warn}</div>
          <div class="slot-title" data-id="${recipe?.id || ""}">${recipe ? recipe.title : "Aucune recette"}</div>
          ${totalLabel ? `<div class="slot-time">⏱ ${totalLabel}</div>` : ""}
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
    const totalLabel = formatTimeString(r.totalTime || "30 min");
    const card = document.createElement("div");
    card.className = "recipe-card";
    card.innerHTML = `
      <div class="recipe-img-wrap">
        <img src="${r.image || "assets/recipes/01.svg"}" alt="${r.title}" />
        <button type="button" class="recipe-delete-btn" title="Supprimer cette recette" aria-label="Supprimer ${r.title}">&times;</button>
      </div>
      <div class="recipe-card-body">
        <h3>${r.title}</h3>
        <p>${totalLabel} · ${r.servings || "2 pers."}${excludedFlag ? " · ⚠ Exclu" : ""}</p>
      </div>
    `;
    card.querySelector(".recipe-delete-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      openDeleteRecipeModal(r.id);
    });
    card.addEventListener("click", () => openRecipeSheet(r.id));
    grid.appendChild(card);
  }
}

function buildShoppingAgg() {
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
            key,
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
  return [...agg.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

function formatDose(item) {
  if (item.qty > 0) {
    const val = Number.isInteger(item.qty) ? item.qty : item.qty.toFixed(1).replace(".", ",");
    return `${val} ${item.unit}`.trim();
  }
  return item.rawLabels.join(" + ") || "à doser";
}

function renderShopping() {
  const container = document.getElementById("shopping-list");
  const summary = document.getElementById("shopping-summary");
  const sorted = buildShoppingAgg();

  if (!sorted.length) {
    container.innerHTML = "<p>Aucun ingrédient dans le planning actuel.</p>";
    if (summary) summary.textContent = "";
    return;
  }

  let checkedCount = 0;
  container.innerHTML = "";
  for (const item of sorted) {
    const isChecked = Boolean(state.checkedShopping[item.key]);
    if (isChecked) checkedCount++;
    const dose = formatDose(item);
    const row = document.createElement("div");
    row.className = `shopping-item${isChecked ? " checked" : ""}`;
    row.innerHTML = `
      <div class="shopping-left">
        <input type="checkbox" class="shopping-check" ${isChecked ? "checked" : ""} aria-label="Déjà acheté : ${item.name}" />
        <span class="shopping-label"><strong>${item.name}</strong> — <span class="shopping-dose">${dose}</span></span>
      </div>
      <div class="shopping-sources">${[...item.recipes].slice(0, 2).join(", ")}</div>
    `;
    const toggle = () => {
      state.checkedShopping[item.key] = !state.checkedShopping[item.key];
      saveState();
      renderShopping();
    };
    row.addEventListener("click", (e) => {
      if (e.target.tagName === "INPUT") return;
      toggle();
    });
    row.querySelector("input").addEventListener("change", toggle);
    container.appendChild(row);
  }

  const remaining = sorted.length - checkedCount;
  if (summary) {
    summary.textContent = `${remaining} à acheter · ${checkedCount} barré${checkedCount > 1 ? "s" : ""} (cliquez pour barrer / remettre)`;
  }
}

function openRecipeSheet(id) {
  const r = state.recipes.find(item => item.id === id);
  if (!r) return;
  const ings = (r.ingredients || []).map(i =>
    `<div>• ${i.qty ? i.qty + " " : ""}${i.unit ? i.unit + " de " : ""}${i.name}</div>`
  ).join("");
  const steps = (r.steps || []).map(s => `<li>${s}</li>`).join("");

  const prepLabel = formatTimeString(r.prepTime || "15 min");
  const restLabel = formatTimeString(r.restTime || "0 min");
  const cookLabel = formatTimeString(r.cookTime || "15 min");
  const totalLabel = formatTimeString(r.totalTime || "30 min");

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
      <div><strong>Préparation</strong>${prepLabel}</div>
      <div><strong>Repos</strong>${restLabel}</div>
      <div><strong>Cuisson / Total</strong>${cookLabel} (${totalLabel})</div>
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
    const matches = INGREDIENT_DB.filter(x => normalize(x).includes(q)).slice(0, 10);
    list.innerHTML = "";
    for (const m of matches) {
      const div = document.createElement("div");
      div.className = "autocomplete-item";
      div.innerHTML = `<span>${m}</span><small>cliquer pour exclure</small>`;
      div.addEventListener("click", () => {
        addExclusion(m);
        input.value = "";
        list.classList.add("hidden");
        input.focus();
      });
      list.appendChild(div);
    }
    const exactInDb = INGREDIENT_DB.some(x => normalize(x) === q);
    if (!exactInDb) {
      const customDiv = document.createElement("div");
      customDiv.className = "autocomplete-item";
      customDiv.innerHTML = `<span>Exclure "${input.value.trim()}"</span><small>aliment personnalisé</small>`;
      customDiv.addEventListener("click", () => {
        addExclusion(input.value.trim());
        input.value = "";
        list.classList.add("hidden");
        input.focus();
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
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addExclusion(input.value);
      input.value = "";
      list.classList.add("hidden");
    }
  });
  btn.addEventListener("click", () => {
    addExclusion(input.value);
    input.value = "";
    list.classList.add("hidden");
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".autocomplete-wrap")) {
      list.classList.add("hidden");
    }
  });
}

function renderExclusions() {
  const wrap = document.getElementById("excluded-chips");
  const countEl = document.getElementById("exclusion-count");
  wrap.innerHTML = "";
  if (countEl) {
    const n = state.excluded.length;
    countEl.textContent = `${n} aliment${n > 1 ? "s" : ""} exclu${n > 1 ? "s" : ""}`;
  }
  for (const ex of state.excluded) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.innerHTML = `${ex} <button aria-label="Retirer">×</button>`;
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

    const prepMin = (Number(document.getElementById("new-prep-h").value || 0) * 60) +
                    Number(document.getElementById("new-prep-m").value || 0);
    const restMin = (Number(document.getElementById("new-rest-h").value || 0) * 60) +
                    Number(document.getElementById("new-rest-m").value || 0);
    const cookMin = (Number(document.getElementById("new-cook-h").value || 0) * 60) +
                    Number(document.getElementById("new-cook-m").value || 0);
    const totalMin = prepMin + restMin + cookMin;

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
      prepTime: formatDuration(prepMin),
      restTime: formatDuration(restMin),
      cookTime: formatDuration(cookMin),
      totalTime: formatDuration(totalMin),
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
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  document.querySelectorAll("[data-close]").forEach(el => {
    el.addEventListener("click", () => {
      document.getElementById(el.dataset.close).classList.add("hidden");
    });
  });

  document.getElementById("btn-validate-home").addEventListener("click", () => {
    generateWeek(true);
    switchTab("week");
  });

  document.getElementById("btn-generate-week").addEventListener("click", () => generateWeek(true));

  document.getElementById("btn-reset-shopping").addEventListener("click", () => {
    state.checkedShopping = {};
    saveState();
    renderShopping();
  });

  document.getElementById("btn-copy-shopping").addEventListener("click", () => {
    const items = buildShoppingAgg().filter(item => !state.checkedShopping[item.key]);
    const lines = items.map(item => `☐ ${item.name} — ${formatDose(item)}`);
    navigator.clipboard?.writeText(lines.join("\n"));
    alert(`${lines.length} ingrédient${lines.length > 1 ? "s" : ""} copié${lines.length > 1 ? "s" : ""} !`);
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

function openDeleteRecipeModal(id) {
  const recipe = state.recipes.find(r => r.id === id);
  if (!recipe) return;
  recipeIdToDelete = id;
  const textEl = document.getElementById("delete-modal-text");
  if (textEl) {
    textEl.textContent = `Êtes-vous sûr de vouloir supprimer « ${recipe.title} » du catalogue ?`;
  }
  document.getElementById("delete-recipe-modal")?.classList.remove("hidden");
}

function closeDeleteRecipeModal() {
  recipeIdToDelete = null;
  document.getElementById("delete-recipe-modal")?.classList.add("hidden");
}

function confirmDeleteRecipe() {
  if (!recipeIdToDelete) return;
  const id = recipeIdToDelete;
  const target = state.recipes.find(r => r.id === id);
  if (target && !target.isCustom && !state.deletedRecipeIds.includes(id)) {
    state.deletedRecipeIds.push(id);
  }
  state.recipes = state.recipes.filter(r => r.id !== id);

  // Remplacer la recette si elle était présente dans le planning des 3 jours
  for (const day of DAYS) {
    for (const meal of MEALS) {
      if (state.week[day]?.[meal] === id) {
        const pool = getAvailableRecipes();
        state.week[day][meal] = pool.length ? pool[0].id : (state.recipes[0]?.id || null);
      }
    }
  }

  saveState();
  renderAll();
  renderShopping();
  closeDeleteRecipeModal();
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-delete-no")?.addEventListener("click", closeDeleteRecipeModal);
  document.getElementById("btn-delete-yes")?.addEventListener("click", confirmDeleteRecipe);
  document.querySelector('[data-close="delete-recipe-modal"]')?.addEventListener("click", closeDeleteRecipeModal);
});
