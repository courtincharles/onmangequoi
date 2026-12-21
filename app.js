const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const COMMON_EXCLUDES = ["coriandre", "champignons", "fromage de chèvre", "feta", "avocat", "olive", "poivron", "épinards", "tofu"];
const CATEGORY_LABELS = {
  legumes: "Fruits & légumes",
  feculents: "Féculents & céréales",
  cremerie: "Crèmerie & œufs",
  frais: "Rayon frais",
  epicerie: "Épicerie",
  divers: "Autres"
};

const STORAGE_KEYS = {
  excluded: "omq_excluded_v2",
  plan: "omq_plan_v2",
  stock: "omq_stock_v2",
  customItems: "omq_custom_items_v2"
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
    btn.textContent = (excluded.has(term) ? "✕ " : "") + term;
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

function renderRecipeCard(recipe, slotLabel, onChange) {
  const article = document.createElement("article");
  article.className = "card";
  const tagsHtml = (recipe.tags || []).slice(0, 3).map(t => `<span class="tag">${t}</span>`).join("");
  article.innerHTML = `
    <div class="thumb">
      <img src="${recipe.image || ""}" alt="${recipe.title}" onerror="this.remove()" />
      <span class="slot-pill">${slotLabel}</span>
    </div>
    <div class="card-body">
      <div>
        <div class="title">${recipe.title}</div>
        <div class="tags" style="margin-top:8px;">${tagsHtml}</div>
      </div>
      <div class="card-foot"></div>
    </div>
  `;
  if (onChange) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Changer";
    btn.onclick = onChange;
    article.querySelector(".card-foot").appendChild(btn);
  }
  return article;
}

function renderPlan() {
  if (!plan) return;
  const wrap = el("plan-grid");
  wrap.innerHTML = "";
  plan.forEach((entry, dIdx) => {
    const block = document.createElement("section");
    block.className = "day-block";
    block.innerHTML = `<div class="day-title">${entry.day}</div><div class="day-grid"></div>`;
    const grid = block.querySelector(".day-grid");

    [
      ["lunch", "Midi", entry.lunchId],
      ["dinner", "Soir", entry.dinnerId]
    ].forEach(([slot, label, recipeId]) => {
      const recipe = getRecipeById(recipeId);
      grid.appendChild(renderRecipeCard(recipe, label, () => {
        const allowed = allRecipes.filter(isRecipeAllowed);
        const pool = (allowed.length ? allowed : allRecipes).filter(r => (r.mealType || []).includes(slot));
        const choice = pool[Math.floor(Math.random() * pool.length)];
        if (slot === "lunch") plan[dIdx].lunchId = choice.id;
        else plan[dIdx].dinnerId = choice.id;
        localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(plan));
        renderAll();
      }));
    });
    wrap.appendChild(block);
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

  const container = el("shopping-list");
  container.innerHTML = "";

  let totalItems = agg.size + customItems.length;
  let checkedItems = 0;

  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([cat, items]) => {
    const section = document.createElement("div");
    section.className = "cat-group";
    section.innerHTML = `<h3 class="cat-title">${CATEGORY_LABELS[cat] || cat}</h3><ul class="ing-list"></ul>`;
    const ul = section.querySelector("ul");
    items.sort((a, b) => a.name.localeCompare(b.name)).forEach(item => {
      const id = `${item.name.toLowerCase()}__${item.unit}`;
      const inStock = stock.has(id);
      if (inStock) checkedItems++;
      const li = document.createElement("li");
      li.className = "ing-item" + (inStock ? " done" : "");
      li.innerHTML = `
        <span><strong>${item.name}</strong> — ${item.qty} ${item.unit}</span>
        <button type="button">${inStock ? "En stock ✓" : "À acheter"}</button>
      `;
      li.querySelector("button").onclick = () => {
        if (stock.has(id)) stock.delete(id);
        else stock.add(id);
        localStorage.setItem(STORAGE_KEYS.stock, JSON.stringify([...stock]));
        renderShoppingList();
      };
      ul.appendChild(li);
    });
    container.appendChild(section);
  });

  if (customItems.length) {
    const section = document.createElement("div");
    section.className = "cat-group";
    section.innerHTML = `<h3 class="cat-title">Ajouts manuels</h3><ul class="ing-list"></ul>`;
    const ul = section.querySelector("ul");
    customItems.forEach((name, idx) => {
      const li = document.createElement("li");
      li.className = "ing-item";
      li.innerHTML = `<span>${name}</span><button type="button">Retirer</button>`;
      li.querySelector("button").onclick = () => {
        customItems.splice(idx, 1);
        localStorage.setItem(STORAGE_KEYS.customItems, JSON.stringify(customItems));
        renderShoppingList();
      };
      ul.appendChild(li);
    });
    container.appendChild(section);
  }

  const pct = totalItems ? Math.round((checkedItems / totalItems) * 100) : 0;
  el("shopping-progress").style.width = `${pct}%`;
  el("shopping-summary").textContent = `${checkedItems} / ${totalItems} articles prêts (${pct}%)`;
}

function renderCatalog() {
  const q = (el("catalog-search").value || "").trim().toLowerCase();
  const list = allRecipes.filter(r => !q || r.title.toLowerCase().includes(q) || (r.tags || []).some(t => t.toLowerCase().includes(q)));
  const grid = el("catalog-grid");
  grid.innerHTML = "";
  list.forEach(r => grid.appendChild(renderRecipeCard(r, "Catalogue", null)));
}

function switchTab(tab) {
  ["plan", "shopping", "catalog"].forEach(name => {
    el(`view-${name}`).classList.toggle("hidden", name !== tab);
    document.querySelector(`[data-tab="${name}"]`).classList.toggle("active", name === tab);
  });
}

function renderAll() {
  renderPlan();
  renderShoppingList();
  renderCatalog();
}

async function init() {
  await loadCatalog();
  renderOnboarding();
  renderCatalog();

  document.querySelectorAll("[data-tab]").forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  el("btn-open-home").onclick = () => el("onboarding-panel").classList.remove("hidden");
  el("btn-apply-excludes").onclick = () => {
    el("onboarding-panel").classList.add("hidden");
    generatePlan();
    switchTab("plan");
  };
  el("btn-regenerate").onclick = generatePlan;
  el("catalog-search").oninput = renderCatalog;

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
