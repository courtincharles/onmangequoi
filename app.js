const PRESET_EXCLUSIONS = [
  "porc",
  "bœuf",
  "poisson",
  "fruits de mer",
  "œufs",
  "produits laitiers",
  "gluten",
  "champignons",
  "oignon",
  "ail",
  "tomate",
  "épicé"
];

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

const STORAGE_KEYS = {
  exclusions: "omq_v5_exclusions",
  plan: "omq_v5_plan",
  checked: "omq_v5_checked_items"
};

const state = {
  recipes: [],
  exclusions: loadJSON(STORAGE_KEYS.exclusions, []),
  plan: loadJSON(STORAGE_KEYS.plan, []),
  checked: loadJSON(STORAGE_KEYS.checked, [])
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function normalize(str) {
  return String(str || "").trim().toLowerCase();
}

/**
 * Charge automatiquement la photo personnalisée si présente,
 * sinon bascule sur le visuel SVG inclus dans assets/recipes/.
 */
function resolveImage(recipe) {
  if (recipe && recipe.image) {
    return recipe.image;
  }
  const id = recipe && recipe.id ? String(recipe.id) : "01";
  return `assets/recipes/${id}.svg`;
}

async function loadRecipes() {
  const ids = ["01", "02", "03", "04", "05", "06", "07"];
  const results = await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(`data/recipes/${id}.json`);
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    })
  );
  state.recipes = results.filter(Boolean);
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("is-active", panel.id === `tab-${tabName}`);
  });
  if (tabName === "semaine") renderWeekPlan();
  if (tabName === "catalogue") renderCatalog();
  if (tabName === "courses") renderShoppingList();
}

function toggleExclusion(term) {
  const clean = normalize(term);
  if (!clean) return;
  const idx = state.exclusions.indexOf(clean);
  if (idx >= 0) {
    state.exclusions.splice(idx, 1);
  } else {
    state.exclusions.push(clean);
  }
  saveJSON(STORAGE_KEYS.exclusions, state.exclusions);
  renderExclusions();
  renderBanner();
}

function recipeMatchesExclusions(recipe) {
  if (!state.exclusions.length) return true;
  const haystack = [
    recipe.title,
    ...(recipe.tags || []),
    ...(recipe.ingredients || []).map((i) => (typeof i === "string" ? i : i.name))
  ]
    .join(" ")
    .toLowerCase();

  return !state.exclusions.some((ex) => haystack.includes(ex));
}

function generateWeekPlan() {
  const eligible = state.recipes.filter(recipeMatchesExclusions);
  const pool = eligible.length ? eligible : state.recipes;
  if (!pool.length) return;

  state.plan = DAYS.map((day, idx) => ({
    day,
    recipe: pool[idx % pool.length]
  }));
  saveJSON(STORAGE_KEYS.plan, state.plan);
}

function renderExclusions() {
  const presetEl = document.getElementById("preset-chips");
  const activeEl = document.getElementById("active-exclusions-list");

  presetEl.innerHTML = "";
  PRESET_EXCLUSIONS.forEach((item) => {
    const selected = state.exclusions.includes(normalize(item));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${selected ? "is-selected" : ""}`;
    btn.textContent = item;
    btn.addEventListener("click", () => toggleExclusion(item));
    presetEl.appendChild(btn);
  });

  activeEl.innerHTML = "";
  if (!state.exclusions.length) {
    activeEl.innerHTML = '<span class="muted">Aucune exclusion sélectionnée.</span>';
    return;
  }
  state.exclusions.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip is-selected";
    btn.title = "Retirer";
    btn.textContent = `${item} ×`;
    btn.addEventListener("click", () => toggleExclusion(item));
    activeEl.appendChild(btn);
  });
}

function renderBanner() {
  const banner = document.getElementById("exclusion-banner");
  const textEl = document.getElementById("banner-exclusions-text");
  if (!state.exclusions.length) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  textEl.textContent = state.exclusions.join(", ");
}

function renderWeekPlan() {
  renderBanner();
  const container = document.getElementById("week-plan-list");
  if (!state.plan.length) {
    generateWeekPlan();
  }
  container.innerHTML = state.plan
    .map(
      ({ day, recipe }) => `
      <article class="recipe-card">
        <img src="${resolveImage(recipe)}" alt="${recipe.title}" onerror="this.onerror=null;this.src='assets/recipes/01.svg';" />
        <div class="recipe-body">
          <div class="recipe-day">${day}</div>
          <h3 class="recipe-title">${recipe.title}</h3>
          <p class="muted">${recipe.prepTime || "20 min"}</p>
        </div>
      </article>
    `
    )
    .join("");
}

function renderCatalog() {
  const grid = document.getElementById("catalog-grid");
  const countEl = document.getElementById("catalog-count");
  const filtered = state.recipes.filter(recipeMatchesExclusions);
  countEl.textContent = `${filtered.length} / ${state.recipes.length} compatibles`;

  grid.innerHTML = filtered
    .map(
      (recipe) => `
      <article class="recipe-card">
        <img src="${resolveImage(recipe)}" alt="${recipe.title}" onerror="this.onerror=null;this.src='assets/recipes/01.svg';" />
        <div class="recipe-body">
          <h3 class="recipe-title">${recipe.title}</h3>
          <p class="muted">${(recipe.tags || []).join(" · ")}</p>
        </div>
      </article>
    `
    )
    .join("");
}

function renderShoppingList() {
  const listEl = document.getElementById("shopping-list");
  const map = new Map();

  state.plan.forEach(({ recipe }) => {
    (recipe.ingredients || []).forEach((ing) => {
      const name = typeof ing === "string" ? ing : ing.name;
      const key = normalize(name);
      if (!key) return;
      if (!map.has(key)) map.set(key, name);
    });
  });

  const items = Array.from(map.values());
  if (!items.length) {
    listEl.innerHTML = '<li class="shopping-item"><span class="muted">Génère une semaine pour voir la liste.</span></li>';
    return;
  }

  listEl.innerHTML = items
    .map((name) => {
      const key = normalize(name);
      const done = state.checked.includes(key);
      return `
        <li class="shopping-item ${done ? "is-done" : ""}">
          <input type="checkbox" data-key="${key}" ${done ? "checked" : ""} />
          <span>${name}</span>
        </li>
      `;
    })
    .join("");

  listEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener("change", () => {
      const key = cb.dataset.key;
      if (cb.checked && !state.checked.includes(key)) state.checked.push(key);
      if (!cb.checked) state.checked = state.checked.filter((k) => k !== key);
      saveJSON(STORAGE_KEYS.checked, state.checked);
      renderShoppingList();
    });
  });
}

function makeSvg(title, bg, fg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="${bg}"/>
    <circle cx="300" cy="150" r="78" fill="${fg}" opacity="0.16"/>
    <text x="300" y="162" text-anchor="middle" font-family="system-ui,sans-serif" font-size="44" fill="${fg}">🍽️</text>
    <text x="300" y="255" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="700" fill="${fg}">${title}</text>
  </svg>`;
}

const sampleRecipes = [
  { id: "01", title: "Pâtes crémeuses aux légumes", prepTime: "20 min", tags: ["végétarien", "rapide"], ingredients: ["pâtes", "crème végétale", "courgette", "parmesan"] },
  { id: "02", title: "Bowl riz, avocat & tofu", prepTime: "25 min", tags: ["bowl", "sans gluten"], ingredients: ["riz", "avocat", "tofu", "sésame"] },
  { id: "03", title: "Soupe veloutée potiron & gingembre", prepTime: "30 min", tags: ["soupe", "hiver"], ingredients: ["potiron", "gingembre", "bouillon", "crème"] },
  { id: "04", title: "Shakshuka douce aux tomates", prepTime: "25 min", tags: ["poêlée"], ingredients: ["tomate", "œufs", "poivron", "cumin"] },
  { id: "05", title: "Curry de pois chiches", prepTime: "30 min", tags: ["épices"], ingredients: ["pois chiches", "lait de coco", "épinards", "curry"] },
  { id: "06", title: "Gratin de gnocchis maison", prepTime: "35 min", tags: ["gratin"], ingredients: ["gnocchis", "mozzarella", "tomate", "basilic"] },
  { id: "07", title: "Salade tiède lentilles & noix", prepTime: "15 min", tags: ["frais"], ingredients: ["lentilles", "noix", "moutarde", "vinaigre de cidre"] }
];

const svgPalette = [
  ["#e6f2ec", "#2d6a4f"],
  ["#fef3c7", "#92400e"],
  ["#ffedd5", "#9a3412"],
  ["#fee2e2", "#991b1b"],
  ["#dcfce7", "#166534"],
  ["#ede9fe", "#5b21b6"],
  ["#e0f2fe", "#075985"]
];

async function init() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("custom-exclusion-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("custom-exclusion-input");
    if (input.value.trim()) {
      toggleExclusion(input.value.trim());
      input.value = "";
    }
  });

  document.getElementById("clear-exclusions-btn").addEventListener("click", () => {
    state.exclusions = [];
    saveJSON(STORAGE_KEYS.exclusions, state.exclusions);
    renderExclusions();
    renderBanner();
  });

  document.getElementById("generate-week-btn").addEventListener("click", () => {
    generateWeekPlan();
    switchTab("semaine");
  });

  document.getElementById("banner-edit-btn").addEventListener("click", () => switchTab("exclusions"));
  document.getElementById("reshuffle-week-btn").addEventListener("click", () => {
    generateWeekPlan();
    renderWeekPlan();
  });

  document.getElementById("reset-checks-btn").addEventListener("click", () => {
    state.checked = [];
    saveJSON(STORAGE_KEYS.checked, state.checked);
    renderShoppingList();
  });

  await loadRecipes();
  renderExclusions();
  renderBanner();
}

init();
