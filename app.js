const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const COMMON_EXCLUDES = ["coriandre", "champignons", "fromage de chèvre", "feta", "avocat", "olive", "poivron", "épinards", "tofu"];

const STORAGE_KEYS = {
  excluded: "omq_excluded_v1",
  plan: "omq_plan_v1",
  stock: "omq_stock_v1",
  customItems: "omq_custom_items_v1"
};

let allRecipes = [];
let excluded = new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.excluded) || "[]"));
let plan = JSON.parse(localStorage.getItem(STORAGE_KEYS.plan) || "null");
let stock = new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.stock) || "[]"));
let customItems = JSON.parse(localStorage.getItem(STORAGE_KEYS.customItems) || "[]");

const el = (id) => document.getElementById(id);

async function loadCatalog() {
  const [lot1, lot2] = await Promise.all([
    fetch("data/recipes/01.json").then(r => r.json()),
    fetch("data/recipes/02.json").then(r => r.json())
  ]);
  allRecipes = [...lot1, ...lot2];
}

function isRecipeAllowed(recipe) {
  if (!excluded.size) return true;
  const hay = [
    recipe.title,
    ...(recipe.tags || []),
    ...(recipe.ingredients || []).map(i => i.name)
  ].join(" ").toLowerCase();
  return ![...excluded].some(term => hay.includes(term.toLowerCase()));
}

function pickRandom(list, usedIds) {
  const pool = list.filter(r => !usedIds.has(r.id));
  const source = pool.length ? pool : list;
  return source[Math.floor(Math.random() * source.length)];
}

function generatePlan() {
  const allowed = allRecipes.filter(isRecipeAllowed);
  const source = allowed.length >= 4 ? allowed : allRecipes;
  const used = new Set();
  plan = DAYS.map(day => {
    const lunch = pickRandom(source.filter(r => (r.mealType || []).includes("lunch")), used);
    used.add(lunch.id);
    const dinner = pickRandom(source.filter(r => (r.mealType || []).includes("dinner")), used);
    used.add(dinner.id);
    return { day, lunchId: lunch.id, dinnerId: dinner.id };
  });
  localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(plan));
  renderAll();
}

function renderOnboarding() {
  const chips = el("exclude-chips");
  chips.innerHTML = "";
  const terms = [...new Set([...COMMON_EXCLUDES, ...excluded])];
  terms.forEach(term => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (excluded.has(term) ? " active" : "");
    btn.textContent = term;
    btn.onclick = () => {
      if (excluded.has(term)) excluded.delete(term);
      else excluded.add(term);
      localStorage.setItem(STORAGE_KEYS.excluded, JSON.stringify([...excluded]));
      renderOnboarding();
    };
    chips.appendChild(btn);
  });
  const count = allRecipes.filter(isRecipeAllowed).length;
  el("compatible-count").textContent = `${count} recette(s) compatible(s) sur ${allRecipes.length}`;
}

function getRecipeById(id) {
  return allRecipes.find(r => r.id === id) || allRecipes[0];
}

function renderPlan() {
  if (!plan) return;
  const grid = el("plan-grid");
  grid.innerHTML = "";
  plan.forEach((entry, dIdx) => {
    ["lunch", "dinner"].forEach(slot => {
      const recipe = getRecipeById(slot === "lunch" ? entry.lunchId : entry.dinnerId);
      const card = document.createElement("article");
      card.className = "card";
      card.innerHTML = `
        <div>
          <div class="slot">${entry.day} • ${slot === "lunch" ? "Midi" : "Soir"}</div>
          <div class="title">${recipe.title}</div>
        </div>
        <div class="actions">
          <button type="button" data-change="${dIdx}:${slot}">Changer</button>
        </div>
      `;
      grid.appendChild(card);
    });
  });

  grid.querySelectorAll("[data-change]").forEach(btn => {
    btn.onclick = () => {
      const [dIdx, slot] = btn.dataset.change.split(":");
      const allowed = allRecipes.filter(isRecipeAllowed);
      const pool = (allowed.length ? allowed : allRecipes).filter(r => (r.mealType || []).includes(slot));
      const choice = pool[Math.floor(Math.random() * pool.length)];
      if (slot === "lunch") plan[dIdx].lunchId = choice.id;
      else plan[dIdx].dinnerId = choice.id;
      localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(plan));
      renderAll();
    };
  });
}

function renderShoppingList() {
  const agg = new Map();
  if (plan) {
    plan.forEach(entry => {
      [getRecipeById(entry.lunchId), getRecipeById(entry.dinnerId)].forEach(r => {
        (r.ingredients || []).forEach(ing => {
          const key = `${ing.name.toLowerCase()}__${ing.unit}`;
          const prev = agg.get(key) || { name: ing.name, qty: 0, unit: ing.unit, category: ing.category || "divers" };
          prev.qty += Number(ing.qty || 0);
          agg.set(key, prev);
        });
      });
    });
  }

  const list = el("shopping-list");
  list.innerHTML = "";
  [...agg.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)).forEach(item => {
    const id = `${item.name.toLowerCase()}__${item.unit}`;
    const inStock = stock.has(id);
    const li = document.createElement("li");
    li.className = "ing-item";
    li.innerHTML = `
      <span><strong>${item.name}</strong> — ${item.qty} ${item.unit} <span class="badge">${item.category}</span></span>
      <button type="button">${inStock ? "En stock ✓" : "À acheter"}</button>
    `;
    li.querySelector("button").onclick = () => {
      if (stock.has(id)) stock.delete(id);
      else stock.add(id);
      localStorage.setItem(STORAGE_KEYS.stock, JSON.stringify([...stock]));
      renderShoppingList();
    };
    list.appendChild(li);
  });

  customItems.forEach((name, idx) => {
    const li = document.createElement("li");
    li.className = "ing-item";
    li.innerHTML = `<span>${name} <span class="badge">ajout</span></span><button type="button">Retirer</button>`;
    li.querySelector("button").onclick = () => {
      customItems.splice(idx, 1);
      localStorage.setItem(STORAGE_KEYS.customItems, JSON.stringify(customItems));
      renderShoppingList();
    };
    list.appendChild(li);
  });
}

function renderAll() {
  renderPlan();
  renderShoppingList();
}

async function init() {
  await loadCatalog();
  renderOnboarding();

  el("btn-open-home").onclick = () => el("onboarding-panel").classList.remove("hidden");
  el("btn-apply-excludes").onclick = () => {
    el("onboarding-panel").classList.add("hidden");
    generatePlan();
  };
  el("btn-regenerate").onclick = generatePlan;
  el("btn-add-custom").onclick = () => {
    const val = el("custom-item-input").value.trim();
    if (!val) return;
    customItems.push(val);
    localStorage.setItem(STORAGE_KEYS.customItems, JSON.stringify(customItems));
    el("custom-item-input").value = "";
    renderShoppingList();
  };
  el("btn-add-exclude").onclick = () => {
    const val = el("exclude-input").value.trim().toLowerCase();
    if (!val) return;
    excluded.add(val);
    localStorage.setItem(STORAGE_KEYS.excluded, JSON.stringify([...excluded]));
    el("exclude-input").value = "";
    renderOnboarding();
  };

  if (plan) {
    el("onboarding-panel").classList.add("hidden");
    renderAll();
  }
}

init();
