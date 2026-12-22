// --- V10.2 CONFIGURATION SUPABASE ---
// Remplacez ces deux valeurs par celles de votre projet Supabase (Settings -> API)
const SUPABASE_URL = "https://trbgswxptptjexkcjpgl.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_CYvAG2LS7gPb34-0ARoXFg_AX8ln0cl";

const isSupabaseConfigured =
  Boolean(window.supabase) &&
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("TON-PROJET") &&
  !SUPABASE_ANON_KEY.includes("TON-ANON");

const sb = isSupabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let currentUser = null;

function mapDbRecipeToLocal(row) {
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: row.title,
    level: row.level || "Facile",
    servings: row.servings || "2 personnes",
    prepTime: row.prep_time || "15 min",
    restTime: row.rest_time || "0 min",
    cookTime: row.cook_time || "15 min",
    totalTime: row.total_time || "30 min",
    image: row.image_url || "assets/recipes/01.svg",
    visibility: row.visibility || "public",
    ingredients: Array.isArray(row.ingredients) ? row.ingredients : [],
    steps: Array.isArray(row.steps) ? row.steps : [],
    isRemote: true
  };
}

function canEditOrDeleteRecipe(r) {
  if (!r) return false;
  if (r.isRemote && r.owner_id) {
    return Boolean(currentUser && r.owner_id === currentUser.id);
  }
  return true;
}

async function refreshAuthUI() {
  const authBtn = document.getElementById("btn-header-auth");
  const outEl = document.getElementById("auth-logged-out");
  const inEl = document.getElementById("auth-logged-in");
  const emailEl = document.getElementById("auth-user-email");

  if (authBtn) {
    authBtn.classList.toggle("logged-in", Boolean(currentUser));
    authBtn.title = currentUser ? `Connecté : ${currentUser.email}` : "Mon compte";
  }
  if (outEl) outEl.classList.toggle("hidden", Boolean(currentUser));
  if (inEl) inEl.classList.toggle("hidden", !currentUser);
  if (emailEl) emailEl.textContent = currentUser ? currentUser.email : "";
}


async function syncCatalogOnline(btn) {
  const targetBtn = btn || document.getElementById("btn-sync-catalog");
  const labelEl = targetBtn?.querySelector(".sync-label");
  const origText = labelEl ? labelEl.textContent : "Synchroniser le catalogue en ligne";
  if (targetBtn) {
    targetBtn.disabled = true;
    targetBtn.classList.add("is-syncing");
    if (labelEl) labelEl.textContent = "Synchronisation...";
  }
  try {
    if (!sb) {
      if (typeof showToast === "function") showToast("Supabase non configuré.");
      return;
    }
    await syncFromSupabase();
    if (typeof showToast === "function") showToast("Catalogue synchronisé en ligne.");
  } catch (_) {
    if (typeof showToast === "function") showToast("Erreur lors de la synchronisation.");
  } finally {
    if (targetBtn) {
      targetBtn.disabled = false;
      targetBtn.classList.remove("is-syncing");
      if (labelEl) labelEl.textContent = origText;
    }
  }
}

async function syncFromSupabase() {
  if (!sb) return;
  try {
    const { data: sessionData } = await sb.auth.getSession();
    currentUser = sessionData?.session?.user || null;
    await refreshAuthUI();

    const { data, error } = await sb.from("recipes").select("*").order("created_at", { ascending: false });
    if (error || !Array.isArray(data)) return;

    const remoteRecipes = data.map(mapDbRecipeToLocal).filter(r => isVegetarianRecipe(r));
    const remoteIds = new Set(remoteRecipes.map(r => r.id));
    const localOnly = state.recipes.filter(r => !r.isRemote && !remoteIds.has(r.id));
    state.recipes = [...remoteRecipes, ...localOnly].filter(r => !state.deletedRecipeIds.includes(r.id));
    saveState();
    renderAll();
  } catch (_) {}
}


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

const RECIPE_IDS = [];

let activeDiet = "vegetarien";
let recipeIdToDelete = null;
let state = {
  recipes: [],
  week: {},
  excluded: [],
  checkedShopping: {},
  deletedRecipeIds: [],
  customIngredients: [],
  editedRecipes: {},
  collections: [],
  activeCollectionId: "all"
};

function normalize(str) {
  return (str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

// --- CALCUL AUTOMATIQUE DES PROTÉINES (g pour 100 g) ---
const PROTEIN_PER_100G = {
  // Légumineuses & protéines végétales
  "edamame": 11, "feves seches": 26, "haricots blancs": 9, "haricots noirs": 9,
  "haricots rouges": 9, "houmous": 8, "lentilles": 9, "lentilles blondes": 9,
  "lentilles corail": 9, "lentilles vertes": 9, "pois casses": 8, "pois chiches": 9,
  "proteines de soja": 50, "seitan": 25, "tempeh": 19, "tofu": 12,
  "tofu fume": 15, "tofu soyeux": 5, "falafel": 13, "lupin": 16,
  // Produits laitiers, oeufs & alternatives
  "beurre": 0.9, "beurre demi-sel": 0.9, "brie": 21, "burrata": 15,
  "camembert": 20, "cheddar": 25, "chevre": 21, "fromage de chevre": 21,
  "comte": 27, "creme": 2, "creme fraiche": 2, "creme liquide": 2,
  "creme vegetale": 1, "emmental": 27, "feta": 14, "fromage blanc": 8,
  "fromage rape": 26, "gorgonzola": 19, "gouda": 25, "gruyere": 29,
  "halloumi": 22, "lait": 3.3, "lait d'amande": 0.5, "lait d'avoine": 1,
  "lait de coco": 2, "lait de riz": 0.3, "lait de soja": 3.3, "margarine": 0.2,
  "mascarpone": 5, "mozzarella": 18, "oeufs": 13, "oeuf": 13, "parmesan": 35,
  "pecorino": 28, "reblochon": 21, "ricotta": 11, "roquefort": 21,
  "saint-nectaire": 21, "yaourt": 4, "yaourt grec": 9, "yaourt vegetal": 4,
  // Féculents, céréales & pâtes (cuit/sec selon usage courant)
  "avoine": 13, "flocons d'avoine": 13, "ble": 12, "boulgour": 12,
  "chapelure": 13, "couscous": 12, "semoule": 12, "farine": 10,
  "farine de ble": 10, "farine de mais": 8, "farine de pois chiches": 22,
  "farine de riz": 7, "farine de sarrasin": 12, "gnocchis": 3.5, "lasagnes": 12,
  "macaroni": 12, "millet": 11, "nouilles": 10, "nouilles de riz": 3.5,
  "nouilles soba": 12, "nouilles udon": 9, "orge": 10, "pain": 9,
  "pain de mie": 8, "pain pita": 9, "pain complet": 10, "baguette": 9,
  "pate brisee": 5, "pate feuilletee": 6, "pate a pizza": 8, "pates": 12,
  "penne": 12, "spaghetti": 12, "tagliatelle": 12, "fusilli": 12,
  "polenta": 8, "quinoa": 14, "riz": 7, "riz arborio": 7, "riz basmati": 7,
  "riz complet": 8, "riz jasmin": 7, "riz rond": 7, "sarrasin": 13,
  "tortillas": 8, "vermicelles": 10,
  // Noix, graines & fruits secs
  "amande": 21, "cacahuete": 26, "beurre de cacahuete": 25, "chataignes": 3,
  "graines de chia": 17, "graines de courge": 30, "graines de lin": 18,
  "graines de pavot": 18, "graines de sesame": 18, "graines de tournesol": 21,
  "noisettes": 15, "noix": 15, "noix de cajou": 18, "noix de macadamia": 8,
  "noix de pecan": 9, "pignons de pin": 14, "pistache": 20, "sesame": 18,
  "tahini": 17,
  // Légumes courants
  "ail": 6, "artichaut": 3, "asperge": 2.4, "aubergine": 1, "avocat": 2,
  "betterave": 1.6, "blette": 1.8, "blettes": 1.8, "brocoli": 3, "carotte": 0.9,
  "celeri": 1, "champignons": 3, "champignons de paris": 3, "chou": 1.5,
  "chou-fleur": 2, "concombre": 0.7, "courge": 1, "courge butternut": 1,
  "courgette": 1.2, "echalote": 2.5, "epinards": 2.9, "fenouil": 1.2,
  "feve": 7, "haricot vert": 1.8, "laitue": 1.3, "mache": 2, "mais": 3.4,
  "navet": 0.9, "oignon": 1.1, "olive": 0.8, "patate douce": 1.6,
  "petit pois": 5.4, "petits pois": 5.4, "poireau": 1.5, "poivron": 1,
  "pommes de terre": 2, "potimarron": 1.5, "potiron": 1, "radis": 0.7,
  "roquette": 2.6, "tomate": 0.9, "tomate cerise": 0.9, "tomate sechee": 14,
  // Condiments / autres
  "levure de biere": 45, "miso": 12, "pesto": 5, "sauce soja": 8,
  "cacao": 20, "chocolat noir": 8, "moutarde": 4
};

function getProteinPer100g(ingredientName) {
  const n = normalize(ingredientName);
  if (PROTEIN_PER_100G[n] !== undefined) return PROTEIN_PER_100G[n];
  let bestMatch = null;
  let bestLen = 0;
  for (const key of Object.keys(PROTEIN_PER_100G)) {
    if (n.includes(key) && key.length > bestLen) {
      bestMatch = PROTEIN_PER_100G[key];
      bestLen = key.length;
    }
  }
  return bestMatch !== null ? bestMatch : 0;
}

function estimateGrams(qty, unit, name) {
  const q = parseFloat(String(qty || "0").replace(",", "."));
  if (isNaN(q) || q <= 0) return 0;
  const u = normalize(unit);
  const n = normalize(name);

  if (u === "g" || u === "gr" || u === "gramme" || u === "grammes") return q;
  if (u === "kg" || u === "kilo" || u === "kilos") return q * 1000;
  if (u === "ml") return q;
  if (u === "cl") return q * 10;
  if (u === "l" || u === "litre" || u === "litres") return q * 1000;
  if (u.includes("c. a soupe") || u.includes("cas") || u.includes("cuillere a soupe")) return q * 15;
  if (u.includes("c. a cafe") || u.includes("cac") || u.includes("cuillere a cafe")) return q * 5;
  if (u.includes("tasse") || u.includes("verre")) return q * 200;
  if (u.includes("pincee")) return q * 1;
  if (u.includes("tranche")) return q * 30;
  if (u.includes("gousse")) return q * 5;
  if (u.includes("bouquet") || u.includes("botte")) return q * 30;
  if (u.includes("boite")) return q * 240;
  if (u.includes("portion")) return q * 100;

  // Unité vide ou "pièce" / "unité" : estimations par ingrédient
  if (n.includes("oeuf")) return q * 60;
  if (n.includes("avocat")) return q * 150;
  if (n.includes("oignon") || n.includes("echalote")) return q * 100;
  if (n.includes("tomate")) return q * 120;
  if (n.includes("courgette")) return q * 200;
  if (n.includes("aubergine")) return q * 250;
  if (n.includes("poivron")) return q * 150;
  if (n.includes("carotte")) return q * 80;
  if (n.includes("pomme de terre") || n.includes("patate")) return q * 150;
  if (n.includes("citron")) return q * 80;
  if (n.includes("gousse")) return q * 5;
  if (n.includes("tortilla") || n.includes("wrap")) return q * 45;
  if (n.includes("pate feuilletee") || n.includes("pate brisee") || n.includes("pate a pizza")) return q * 230;
  return q * 100;
}

function getServingsCount(servingsStr) {
  const m = String(servingsStr || "2").match(/(\d+)/);
  const n = m ? Number(m[1]) : 2;
  return n > 0 ? n : 2;
}

function calculateRecipeProtein(recipe) {
  let total = 0;
  for (const ing of (recipe.ingredients || [])) {
    const grams = estimateGrams(ing.qty, ing.unit, ing.name);
    const per100 = getProteinPer100g(ing.name);
    total += (grams * per100) / 100;
  }
  const servings = getServingsCount(recipe.servings);
  const totalRounded = Math.round(total);
  const perServing = Math.round(total / servings);
  return { total: totalRounded, perServing, servings };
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

function getAllIngredients() {
  const merged = [...INGREDIENT_DB];
  for (const ing of state.customIngredients || []) {
    if (!merged.some(x => normalize(x) === normalize(ing))) {
      merged.push(ing);
    }
  }
  return merged.sort((a, b) => a.localeCompare(b, "fr"));
}

function saveState() {
  localStorage.setItem("onmangequoi_v8_state", JSON.stringify({
    week: state.week,
    excluded: state.excluded,
    checkedShopping: state.checkedShopping,
    deletedRecipeIds: state.deletedRecipeIds,
    customIngredients: state.customIngredients,
    editedRecipes: state.editedRecipes,
    collections: state.collections,
    activeCollectionId: state.activeCollectionId,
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
  state.customIngredients = Array.isArray(saved.customIngredients) ? saved.customIngredients : [];
  state.editedRecipes = saved.editedRecipes && typeof saved.editedRecipes === "object" ? saved.editedRecipes : {};
  state.deletedRecipeIds = Array.isArray(saved.deletedRecipeIds) ? saved.deletedRecipeIds : [];
  state.collections = Array.isArray(saved.collections) ? saved.collections : [];
  state.activeCollectionId = saved.activeCollectionId || "all";
  const mergedLoaded = loaded.map(r => state.editedRecipes[r.id] ? { ...r, ...state.editedRecipes[r.id] } : r);
  state.recipes = mergedLoaded.filter(r => isVegetarianRecipe(r) && !state.deletedRecipeIds.includes(r.id));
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
  document.querySelectorAll(".tab, .bottom-tab").forEach(t => {
    t.classList.toggle("active", t.dataset.tab === tabName);
  });
  document.querySelectorAll(".panel").forEach(p => {
    p.classList.toggle("active", p.id === `tab-${tabName}`);
  });
  if (tabName === "collections") renderCollectionsPage();
  if (tabName === "catalog") renderCatalog();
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
      const prot = recipe ? calculateRecipeProtein(recipe) : null;
      const slot = document.createElement("div");
      slot.className = "slot-card";
      const imgSrc = recipe ? (recipe.image || "assets/recipes/01.svg") : "";
      slot.innerHTML = `
        ${recipe ? `<img class="slot-thumb" src="${imgSrc}" alt="${recipe.title}" />` : ""}
        <div class="slot-info">
          <div class="slot-meta">${meal === "midi" ? "Midi" : "Soir"}${warn}</div>
          <div class="slot-title" data-id="${recipe?.id || ""}">${recipe ? recipe.title : "Aucune recette"}</div>
          ${totalLabel ? `<div class="slot-time">⏱ ${totalLabel}${prot && prot.perServing > 0 ? ` · <span class="protein-pill">💪 ${prot.perServing} g prot./pers.</span>` : ""}</div>` : ""}
        </div>
        <button class="refresh-btn" title="Changer (sans doublon)" data-day="${day}" data-meal="${meal}">↻</button>
      `;
      const thumbEl = slot.querySelector(".slot-thumb");
      if (thumbEl && recipe) {
        thumbEl.addEventListener("click", () => openRecipeSheet(recipe.id));
      }
      slot.querySelector(".slot-title").addEventListener("click", () => recipe && openRecipeSheet(recipe.id));
      slot.querySelector(".refresh-btn").addEventListener("click", () => refreshSlot(day, meal));
      card.appendChild(slot);
    }
    grid.appendChild(card);
  }
}

let selectMode = false;
let selectedRecipeIds = new Set();
let pendingAssignRecipeIds = [];
let pendingSharePayload = null;
let pendingImportPayload = null;

function getActiveCollection() {
  if (state.activeCollectionId === "all") return null;
  return state.collections.find(c => c.id === state.activeCollectionId) || null;
}

function renderCollectionsBar() {
  const bar = document.getElementById("collections-bar");
  const titleEl = document.getElementById("catalog-collection-title");
  const metaEl = document.getElementById("catalog-collection-meta");
  const shareColBtn = document.getElementById("btn-share-collection");
  if (!bar) return;

  bar.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = `col-pill${state.activeCollectionId === "all" ? " active" : ""}`;
  allBtn.textContent = `Toutes (${state.recipes.length})`;
  allBtn.addEventListener("click", () => {
    state.activeCollectionId = "all";
    saveState();
    renderCatalog();
  });
  bar.appendChild(allBtn);

  for (const col of state.collections) {
    const pill = document.createElement("div");
    pill.className = `col-pill${state.activeCollectionId === col.id ? " active" : ""}`;
    const count = (col.recipeIds || []).filter(id => state.recipes.some(r => r.id === id)).length;
    const label = document.createElement("span");
    label.textContent = `${col.name} (${count})`;
    label.addEventListener("click", () => {
      state.activeCollectionId = col.id;
      saveState();
      renderCatalog();
    });
    pill.appendChild(label);

    const actions = document.createElement("span");
    actions.className = "col-pill-actions";
    const renameBtn = document.createElement("button");
    renameBtn.type = "button";
    renameBtn.className = "col-mini-btn";
    renameBtn.title = "Renommer";
    renameBtn.textContent = "✎";
    renameBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const nextName = prompt("Nouveau nom de la collection :", col.name);
      if (nextName && nextName.trim()) {
        col.name = nextName.trim();
        saveState();
        renderCatalog();
      }
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "col-mini-btn";
    delBtn.title = "Supprimer la collection";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!confirm(`Supprimer la collection « ${col.name} » ? (Les recettes restent dans le catalogue)`)) return;
      state.collections = state.collections.filter(c => c.id !== col.id);
      if (state.activeCollectionId === col.id) state.activeCollectionId = "all";
      saveState();
      renderCatalog();
    });
    actions.appendChild(renameBtn);
    actions.appendChild(delBtn);
    pill.appendChild(actions);
    bar.appendChild(pill);
  }

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "col-pill col-add";
  addBtn.textContent = "+ Nouvelle collection";
  addBtn.addEventListener("click", () => {
    const name = prompt("Nom de la collection (ex. Océane) :");
    if (!name || !name.trim()) return;
    const col = { id: "col-" + Date.now(), name: name.trim(), recipeIds: [] };
    state.collections.push(col);
    state.activeCollectionId = col.id;
    saveState();
    renderCatalog();
  });
  bar.appendChild(addBtn);

  const activeCol = getActiveCollection();
  if (titleEl) titleEl.textContent = activeCol ? activeCol.name : "Catalogue";
  if (metaEl) {
    const visibleCount = state.recipes.filter(r => matchesDiet(r, activeDiet) && (!activeCol || (activeCol.recipeIds || []).includes(r.id))).length;
    metaEl.textContent = `${visibleCount} recette${visibleCount > 1 ? "s" : ""}`;
  }
  if (shareColBtn) shareColBtn.style.display = activeCol ? "" : "none";
}

function updateSelectionBar() {
  const bar = document.getElementById("selection-bar");
  const countEl = document.getElementById("selection-count");
  if (!bar) return;
  bar.classList.toggle("hidden", !selectMode);
  if (countEl) {
    const n = selectedRecipeIds.size;
    countEl.textContent = `${n} recette${n > 1 ? "s" : ""} sélectionnée${n > 1 ? "s" : ""}`;
  }
}

function renderCatalog() {
  renderCollectionsBar();
  updateSelectionBar();
  const grid = document.getElementById("catalog-grid");
  grid.innerHTML = "";
  const activeCol = getActiveCollection();
  let list = state.recipes.filter(r => matchesDiet(r, activeDiet));
  if (activeCol) {
    const setIds = new Set(activeCol.recipeIds || []);
    list = list.filter(r => setIds.has(r.id));
  }
  const searchInput = document.getElementById("catalog-search-input");
  const q = normalize(searchInput ? searchInput.value : "");
  if (q) {
    list = list.filter(r => {
      const hay = normalize((r.title || "") + " " + (r.ingredients || []).map(i => i.name).join(" "));
      return hay.includes(q);
    });
  }
  if (!list.length) {
    grid.innerHTML = activeCol
      ? `<p>Aucune recette dans « ${activeCol.name} » pour ce filtre. Utilisez le bouton <strong>+ Collection</strong> sur une recette pour l'ajouter.</p>`
      : "<p>Aucune recette ne correspond à ce filtre.</p>";
    return;
  }
  for (const r of list) {
    const excludedFlag = recipeHasExcluded(r);
    const totalLabel = formatTimeString(r.totalTime || "30 min");
    const prot = calculateRecipeProtein(r);
    const colNames = state.collections.filter(c => (c.recipeIds || []).includes(r.id)).map(c => c.name);
    const isSel = selectedRecipeIds.has(r.id);

    const card = document.createElement("div");
    card.className = `recipe-card${isSel ? " selected" : ""}`;
    card.innerHTML = `
      <div class="recipe-img-wrap">
        <img src="${r.image || "assets/recipes/01.svg"}" alt="${r.title}" />
        <button type="button" class="recipe-col-btn" title="Ranger dans une collection">+ Collection${colNames.length ? ` (${colNames.length})` : ""}</button>
        ${selectMode ? `<input type="checkbox" class="recipe-select-check" ${isSel ? "checked" : ""} aria-label="Sélectionner ${r.title}" />` : ""}
      </div>
      <div class="recipe-card-body">
        <h3>${r.title}</h3>
        <p class="recipe-meta-line">⏱ ${totalLabel} · ${r.servings || "2 pers."}${excludedFlag ? " · ⚠ Exclu" : ""}</p>
        <div class="recipe-footer-row">
          <span class="protein-pill">💪 ${prot.perServing} g prot. / pers.</span>
          <span class="visibility-badge${r.visibility === "private" ? " private" : ""}">${r.visibility === "private" ? "🔒 Privée" : "🌍 Publique"}</span>
          ${canEditOrDeleteRecipe(r) ? `<div class="card-actions-inline">
            <button type="button" class="card-icon-btn recipe-edit-btn" title="Modifier cette recette" aria-label="Modifier ${r.title}">&#9998;</button>
            <button type="button" class="card-icon-btn danger recipe-delete-btn" title="Supprimer cette recette" aria-label="Supprimer ${r.title}">&times;</button>
          </div>` : `<span class="muted-label" style="font-size:0.72rem;">Lecture seule</span>`}
        </div>
      </div>
    `;
    card.querySelector(".recipe-edit-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openEditRecipeModal(r.id);
    });
    card.querySelector(".recipe-delete-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openDeleteRecipeModal(r.id);
    });
    card.querySelector(".recipe-col-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      openAssignModal([r.id]);
    });
    const chk = card.querySelector(".recipe-select-check");
    if (chk) {
      chk.addEventListener("click", (e) => e.stopPropagation());
      chk.addEventListener("change", () => {
        if (chk.checked) selectedRecipeIds.add(r.id);
        else selectedRecipeIds.delete(r.id);
        card.classList.toggle("selected", chk.checked);
        updateSelectionBar();
      });
    }
    card.addEventListener("click", () => {
      if (selectMode) {
        if (selectedRecipeIds.has(r.id)) selectedRecipeIds.delete(r.id);
        else selectedRecipeIds.add(r.id);
        renderCatalog();
        return;
      }
      openRecipeSheet(r.id);
    });
    grid.appendChild(card);
  }
}

function openAssignModal(recipeIds) {
  pendingAssignRecipeIds = [...recipeIds];
  const modal = document.getElementById("collection-assign-modal");
  const sub = document.getElementById("assign-modal-subtitle");
  if (sub) sub.textContent = `${recipeIds.length} recette${recipeIds.length > 1 ? "s" : ""} concernée${recipeIds.length > 1 ? "s" : ""}`;
  renderAssignCheckboxes();
  modal.classList.remove("hidden");
}

function renderAssignCheckboxes() {
  const wrap = document.getElementById("assign-checkboxes");
  if (!wrap) return;
  wrap.innerHTML = "";
  if (!state.collections.length) {
    wrap.innerHTML = `<p class="muted-label">Aucune collection pour l'instant. Créez-en une ci-dessous.</p>`;
    return;
  }
  for (const col of state.collections) {
    const ids = col.recipeIds || [];
    const allIn = pendingAssignRecipeIds.length > 0 && pendingAssignRecipeIds.every(id => ids.includes(id));
    const row = document.createElement("label");
    row.className = "assign-item";
    row.innerHTML = `<input type="checkbox" data-col-id="${col.id}" ${allIn ? "checked" : ""} /> <span>${col.name}</span>`;
    wrap.appendChild(row);
  }
}

function compactRecipeForShare(r) {
  const img = (r.image || "").startsWith("data:") ? "01" : (r.image || "01");
  const imgCode = img.match(/(\d{2})\.svg$/) ? img.match(/(\d{2})\.svg$/)[1] : img;
  return {
    t: r.title || "Recette",
    l: r.level && r.level !== "Facile" ? r.level : undefined,
    s: r.servings && r.servings !== "2 personnes" ? r.servings : undefined,
    p: r.prepTime || "15 min",
    r: r.restTime && r.restTime !== "0 min" ? r.restTime : undefined,
    c: r.cookTime || "15 min",
    tt: r.totalTime || "30 min",
    im: imgCode !== "01" ? imgCode : undefined,
    i: (r.ingredients || []).map(ing => [ing.qty || "", ing.unit || "", ing.name || ""]),
    st: r.steps || []
  };
}

function expandRecipeFromShare(raw) {
  if (raw && raw.title && Array.isArray(raw.ingredients)) {
    return sanitizeRecipeForShare(raw);
  }
  const imRaw = raw.im || "01";
  const image = /^\d{2}$/.test(imRaw) ? `assets/recipes/${imRaw}.svg` : imRaw;
  const prepTime = raw.p || "15 min";
  const restTime = raw.r || "0 min";
  const cookTime = raw.c || "15 min";
  const totalTime = raw.tt || formatDuration(parseMinutes(prepTime) + parseMinutes(restTime) + parseMinutes(cookTime));
  return {
    title: raw.t || "Recette",
    level: raw.l || "Facile",
    servings: raw.s || "2 personnes",
    prepTime,
    restTime,
    cookTime,
    totalTime,
    image,
    ingredients: (raw.i || []).map(arr => ({
      qty: Array.isArray(arr) ? (arr[0] || "") : (arr.qty || ""),
      unit: Array.isArray(arr) ? (arr[1] || "") : (arr.unit || ""),
      name: Array.isArray(arr) ? (arr[2] || "") : (arr.name || "")
    })),
    steps: raw.st || []
  };
}

function sanitizeRecipeForShare(r) {
  const img = (r.image || "").startsWith("data:") ? "assets/recipes/01.svg" : (r.image || "assets/recipes/01.svg");
  return {
    title: r.title,
    level: r.level || "Facile",
    servings: r.servings || "2 personnes",
    prepTime: r.prepTime || "15 min",
    restTime: r.restTime || "0 min",
    cookTime: r.cookTime || "15 min",
    totalTime: r.totalTime || "30 min",
    image: img,
    ingredients: r.ingredients || [],
    steps: r.steps || []
  };
}

function encodeSharePayload(payload) {
  const compact = {
    v: 2,
    n: payload.col || "",
    d: (payload.recipes || []).map(compactRecipeForShare)
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return "c2." + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeSharePayload(encoded) {
  const rawToken = encoded.startsWith("c2.") ? encoded.slice(3) : encoded;
  const b64 = rawToken.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);
  if (parsed && Array.isArray(parsed.d)) {
    return {
      v: 2,
      col: parsed.n || "",
      recipes: parsed.d.map(expandRecipeFromShare)
    };
  }
  return parsed;
}

function openShareModal(recipeIds, suggestedCollectionName = "") {
  const recipes = state.recipes.filter(r => recipeIds.includes(r.id));
  if (!recipes.length) {
    alert("Aucune recette à partager.");
    return;
  }
  const payload = {
    v: 1,
    col: suggestedCollectionName || "",
    recipes: recipes.map(sanitizeRecipeForShare)
  };
  pendingSharePayload = payload;
  const encoded = encodeSharePayload(payload);
  const baseUrl = window.location.href.split("#")[0];
  const shareUrl = `${baseUrl}#import=${encoded}`;

  const warnEl = document.getElementById("share-size-warning");
  if (warnEl) {
    if (shareUrl.length > 4000) {
      warnEl.textContent = `Lien long (${shareUrl.length} caractères) : WhatsApp/SMS peuvent le couper. Utilisez plutôt « Télécharger .json » pour plusieurs recettes.`;
      warnEl.classList.remove("hidden");
    } else if (shareUrl.length > 1800) {
      warnEl.textContent = `Lien un peu long (${shareUrl.length} caractères) : privilégiez le .json si vous envoyez plus de 3–4 recettes.`;
      warnEl.classList.remove("hidden");
    } else {
      warnEl.textContent = "";
      warnEl.classList.add("hidden");
    }
  }

  document.getElementById("share-summary").textContent =
    `${recipes.length} recette${recipes.length > 1 ? "s" : ""} prête${recipes.length > 1 ? "s" : ""} à envoyer (${shareUrl.length} car.).`;
  document.getElementById("share-col-name").value = suggestedCollectionName;
  document.getElementById("share-link-box").value = shareUrl;
  document.getElementById("share-modal").classList.remove("hidden");
}

function checkIncomingShareHash() {
  const hash = window.location.hash || "";
  const m = hash.match(/#import=(.+)$/);
  if (!m) return;
  try {
    const payload = decodeSharePayload(m[1]);
    if (!payload || !Array.isArray(payload.recipes) || !payload.recipes.length) return;
    pendingImportPayload = payload;
    document.getElementById("import-summary").textContent =
      `${payload.recipes.length} recette${payload.recipes.length > 1 ? "s" : ""} reçue${payload.recipes.length > 1 ? "s" : ""}.`;
    const listEl = document.getElementById("import-preview-list");
    listEl.innerHTML = payload.recipes.map(r => `<div>• <strong>${r.title || "Recette"}</strong> (${r.totalTime || "30 min"})</div>`).join("");
    document.getElementById("import-col-name").value = payload.col || "Recettes partagées";
    document.getElementById("import-modal").classList.remove("hidden");
  } catch (_) {}
}

function setupCollectionsAndSharing() {
  document.getElementById("btn-toggle-select")?.addEventListener("click", () => {
    selectMode = !selectMode;
    if (!selectMode) selectedRecipeIds.clear();
    renderCatalog();
  });
  document.getElementById("btn-bulk-cancel")?.addEventListener("click", () => {
    selectMode = false;
    selectedRecipeIds.clear();
    renderCatalog();
  });
  document.getElementById("btn-bulk-assign")?.addEventListener("click", () => {
    if (!selectedRecipeIds.size) { alert("Sélectionnez au moins une recette."); return; }
    openAssignModal([...selectedRecipeIds]);
  });
  document.getElementById("btn-bulk-share")?.addEventListener("click", () => {
    if (!selectedRecipeIds.size) { alert("Sélectionnez au moins une recette."); return; }
    const activeCol = getActiveCollection();
    openShareModal([...selectedRecipeIds], activeCol ? activeCol.name : "");
  });
  document.getElementById("btn-share-collection")?.addEventListener("click", () => {
    const activeCol = getActiveCollection();
    if (!activeCol) return;
    openShareModal(activeCol.recipeIds || [], activeCol.name);
  });

  document.getElementById("btn-assign-create-col")?.addEventListener("click", () => {
    const input = document.getElementById("assign-new-name");
    const name = (input?.value || "").trim();
    if (!name) return;
    const col = { id: "col-" + Date.now(), name, recipeIds: [] };
    state.collections.push(col);
    input.value = "";
    saveState();
    renderAssignCheckboxes();
    renderCollectionsBar();
  });

  document.getElementById("btn-save-assign")?.addEventListener("click", () => {
    const boxes = document.querySelectorAll("#assign-checkboxes input[type=checkbox]");
    boxes.forEach(box => {
      const colId = box.dataset.colId;
      const col = state.collections.find(c => c.id === colId);
      if (!col) return;
      const set = new Set(col.recipeIds || []);
      for (const rid of pendingAssignRecipeIds) {
        if (box.checked) set.add(rid);
        else set.delete(rid);
      }
      col.recipeIds = [...set];
    });
    saveState();
    document.getElementById("collection-assign-modal").classList.add("hidden");
    renderCatalog();
  });

  const getShareMessage = () => {
    const url = document.getElementById("share-link-box").value;
    const colName = document.getElementById("share-col-name").value.trim();
    return colName ? `Recettes (${colName}) : ${url}` : `Recettes : ${url}`;
  };

  document.getElementById("btn-share-copy-link")?.addEventListener("click", () => {
    const url = document.getElementById("share-link-box").value;
    navigator.clipboard?.writeText(url);
    alert("Lien copié !");
  });
  document.getElementById("btn-share-native")?.addEventListener("click", async () => {
    const text = getShareMessage();
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (_) {}
    }
    navigator.clipboard?.writeText(text);
    alert("Message copié.");
  });
  document.getElementById("btn-share-wa")?.addEventListener("click", () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(getShareMessage())}`, "_blank", "noopener");
  });
  document.getElementById("btn-share-sms")?.addEventListener("click", () => {
    window.location.href = `sms:?body=${encodeURIComponent(getShareMessage())}`;
  });
  document.getElementById("btn-share-mail")?.addEventListener("click", () => {
    window.location.href = `mailto:?subject=${encodeURIComponent("Recettes à importer")}&body=${encodeURIComponent(getShareMessage())}`;
  });
  document.getElementById("btn-share-json")?.addEventListener("click", () => {
    if (!pendingSharePayload) return;
    const blob = new Blob([JSON.stringify(pendingSharePayload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(pendingSharePayload.col || "recettes").toLowerCase().replace(/[^a-z0-9]+/gi, "-")}.json`;
    a.click();
  });

  document.getElementById("btn-import-json-trigger")?.addEventListener("click", () => {
    document.getElementById("import-json-file")?.click();
  });
  document.getElementById("import-json-file")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const recipes = Array.isArray(parsed.recipes) ? parsed.recipes : (Array.isArray(parsed) ? parsed : []);
        if (!recipes.length) { alert("Fichier JSON invalide."); return; }
        pendingImportPayload = { col: parsed.col || f.name.replace(/\.json$/i, ""), recipes };
        document.getElementById("import-summary").textContent = `${recipes.length} recette(s) trouvée(s).`;
        document.getElementById("import-preview-list").innerHTML = recipes.map(r => `<div>• <strong>${r.title || "Recette"}</strong></div>`).join("");
        document.getElementById("import-col-name").value = pendingImportPayload.col;
        document.getElementById("import-modal").classList.remove("hidden");
      } catch (_) { alert("Impossible de lire ce fichier JSON."); }
    };
    reader.readAsText(f);
    e.target.value = "";
  });

  document.getElementById("btn-import-cancel")?.addEventListener("click", () => {
    pendingImportPayload = null;
    document.getElementById("import-modal").classList.add("hidden");
  });
  document.getElementById("btn-import-confirm")?.addEventListener("click", () => {
    if (!pendingImportPayload) return;
    const colName = (document.getElementById("import-col-name").value || "Recettes partagées").trim();
    let col = state.collections.find(c => normalize(c.name) === normalize(colName));
    if (!col) {
      col = { id: "col-" + Date.now(), name: colName, recipeIds: [] };
      state.collections.push(col);
    }
    const colSet = new Set(col.recipeIds || []);
    for (const raw of pendingImportPayload.recipes) {
      if (!raw || !raw.title) continue;
      const newId = "imp-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
      const imported = {
        ...sanitizeRecipeForShare(raw),
        id: newId,
        isCustom: true
      };
      if (!isVegetarianRecipe(imported)) continue;
      state.recipes.push(imported);
      colSet.add(newId);
    }
    col.recipeIds = [...colSet];
    state.activeCollectionId = col.id;
    pendingImportPayload = null;
    saveState();
    window.history.replaceState(null, "", window.location.href.split("#")[0]);
    document.getElementById("import-modal").classList.add("hidden");
    renderCatalog();
    alert(`Import terminé dans « ${col.name} » !`);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupCollectionsAndSharing();
  checkIncomingShareHash();
});


function isNoiseIngredientLine(ing) {
  const name = String(ing?.name || "").trim();
  const unit = String(ing?.unit || "").trim();
  const qty = String(ing?.qty || "").trim();
  const n = normalize(name);
  if (!n) return true;
  if (/^(de taille moyenne|finement hach[ee]e?|hach[ee]s?|en rondelles|en des|en cubes|au gout|a votre gout|\+ \d.*)$/i.test(n)) {
    return true;
  }
  if (normalize(unit) === "portion" && /^(de |finement hach|haches|\+ )/.test(n)) {
    return true;
  }
  return false;
}

function formatIngredientLine(ing) {
  if (!ing) return "";
  const rawName = String(ing.name || "").trim();
  const rawUnit = String(ing.unit || "").trim();
  const rawQty = String(ing.qty || "").trim();

  let qty = rawQty;
  let unit = rawUnit;
  let name = rawName;

  if (normalize(unit) === "portion" && qty === "1" && /^\d|^a |^au |^de |^un |^une |^des |^2 |^3 |^4 |^5 |^6 |^1\/|^2 c\.|^1 c\./i.test(normalize(name))) {
    unit = "";
    qty = "";
  }

  const parts = [];
  if (qty) parts.push(qty);
  if (unit) {
    const needsDe = !/^(g|kg|ml|cl|l|portions?)$/i.test(unit) && name && !/^(d'|de |du |des )/i.test(name);
    parts.push(needsDe ? `${unit} de` : unit);
  }
  if (name) parts.push(name);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function buildShoppingAgg() {
  const agg = new Map();
  for (const day of DAYS) {
    for (const meal of MEALS) {
      const id = state.week[day]?.[meal];
      const recipe = state.recipes.find(r => r.id === id);
      if (!recipe) continue;
      for (const ing of recipe.ingredients || []) {
        if (isNoiseIngredientLine(ing)) continue;
        const unitNorm = normalize(ing.unit || "");
        const key = `${normalize(ing.name)}|${unitNorm === "portion" ? "" : unitNorm}`;
        const qtyNum = parseFloat(String(ing.qty || "0").replace(",", "."));
        if (!agg.has(key)) {
          agg.set(key, {
            key,
            name: ing.name,
            unit: unitNorm === "portion" ? "" : (ing.unit || ""),
            qty: isNaN(qtyNum) ? 0 : qtyNum,
            rawLabels: isNaN(qtyNum) && ing.qty ? [ing.qty] : [],
            recipes: new Map([[recipe.id, recipe.title]])
          });
        } else {
          const entry = agg.get(key);
          if (!isNaN(qtyNum)) entry.qty += qtyNum;
          else if (ing.qty) entry.rawLabels.push(ing.qty);
          entry.recipes.set(recipe.id, recipe.title);
        }
      }
    }
  }
  return [...agg.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

function buildShoppingByRecipe() {
  const groups = [];
  for (const day of DAYS) {
    for (const meal of MEALS) {
      const id = state.week[day]?.[meal];
      const recipe = state.recipes.find(r => r.id === id);
      if (!recipe) continue;
      const slotLabel = `${day} (${meal === "midi" ? "Midi" : "Soir"})`;
      const slotKey = `${day}-${meal}-${recipe.id}`;
      const items = [];
      const seenInSlot = new Set();
      for (const ing of recipe.ingredients || []) {
        if (isNoiseIngredientLine(ing)) continue;
        const unitNorm = normalize(ing.unit || "");
        const baseKey = `${normalize(ing.name)}|${unitNorm === "portion" ? "" : unitNorm}`;
        if (seenInSlot.has(baseKey)) continue;
        seenInSlot.add(baseKey);
        const qtyNum = parseFloat(String(ing.qty || "0").replace(",", "."));
        const dose = !isNaN(qtyNum) && qtyNum > 0
          ? `${Number.isInteger(qtyNum) ? qtyNum : qtyNum.toFixed(1).replace(".", ",")} ${unitNorm === "portion" ? "" : (ing.unit || "")}`.trim()
          : (ing.qty || "à doser");
        items.push({
          key: `${slotKey}|${baseKey}`,
          aggKey: baseKey,
          name: ing.name,
          dose
        });
      }
      groups.push({
        groupId: slotKey,
        recipeId: recipe.id,
        title: recipe.title,
        slots: [slotLabel],
        items
      });
    }
  }
  return groups;
}

function formatDose(item) {
  if (item.qty > 0) {
    const val = Number.isInteger(item.qty) ? item.qty : item.qty.toFixed(1).replace(".", ",");
    return `${val} ${item.unit}`.trim();
  }
  return item.rawLabels.join(" + ") || "à doser";
}

const collapsedShoppingGroups = new Set();
let shoppingAccordionInitialized = false;

function renderShopping() {
  const container = document.getElementById("shopping-list");
  const summary = document.getElementById("shopping-summary");
  const sorted = buildShoppingAgg();
  const byRecipe = buildShoppingByRecipe();

  if (!sorted.length || !byRecipe.length) {
    container.innerHTML = "<p>Aucun ingrédient dans le planning actuel (3 jours).</p>";
    if (summary) summary.textContent = "";
    const badgeEl = document.getElementById("shopping-nav-badge");
    if (badgeEl) {
      badgeEl.textContent = "0";
      badgeEl.classList.add("hidden");
    }
    return;
  }

  // Au premier rendu, replier tous les groupes pour garder la liste compacte et digeste
  if (!shoppingAccordionInitialized) {
    for (const grp of byRecipe) {
      collapsedShoppingGroups.add(grp.groupId);
    }
    shoppingAccordionInitialized = true;
  }

  let totalOcc = 0;
  let checkedCount = 0;
  for (const grp of byRecipe) {
    for (const it of grp.items) {
      totalOcc++;
      if (state.checkedShopping[it.key]) checkedCount++;
    }
  }

  container.innerHTML = "";

  // Barre d'actions rapides : Tout déplier / Tout replier
  const toolbar = document.createElement("div");
  toolbar.className = "shopping-accordion-toolbar";
  toolbar.innerHTML = `
    <button type="button" class="btn btn-compact" id="btn-expand-all-shopping">Tout dérouler</button>
    <button type="button" class="btn btn-compact" id="btn-collapse-all-shopping">Tout replier</button>
  `;
  toolbar.querySelector("#btn-expand-all-shopping").addEventListener("click", () => {
    collapsedShoppingGroups.clear();
    renderShopping();
  });
  toolbar.querySelector("#btn-collapse-all-shopping").addEventListener("click", () => {
    for (const grp of byRecipe) collapsedShoppingGroups.add(grp.groupId);
    renderShopping();
  });
  container.appendChild(toolbar);

  for (const grp of byRecipe) {
    const allChecked = grp.items.length > 0 && grp.items.every(it => Boolean(state.checkedShopping[it.key]));
    const checkedInGrp = grp.items.filter(it => Boolean(state.checkedShopping[it.key])).length;
    const isCollapsed = collapsedShoppingGroups.has(grp.groupId);

    const section = document.createElement("div");
    section.className = `shopping-recipe-group${allChecked ? " all-checked" : ""}${isCollapsed ? " is-collapsed" : ""}`;

    const header = document.createElement("div");
    header.className = "shopping-recipe-header";
    header.innerHTML = `
      <button type="button" class="shopping-accordion-trigger" aria-expanded="${!isCollapsed}">
        <span class="shopping-chevron" aria-hidden="true">▾</span>
        <span class="shopping-header-text">
          <span class="shopping-recipe-title">${grp.title}</span>
          <span class="shopping-recipe-slots">${grp.slots.join(" · ")} · ${checkedInGrp}/${grp.items.length}</span>
        </span>
      </button>
      <button type="button" class="btn btn-compact shopping-toggle-recipe">${allChecked ? "Tout remettre" : "Tout rayer"}</button>
    `;

    header.querySelector(".shopping-accordion-trigger").addEventListener("click", () => {
      if (collapsedShoppingGroups.has(grp.groupId)) {
        collapsedShoppingGroups.delete(grp.groupId);
      } else {
        collapsedShoppingGroups.add(grp.groupId);
      }
      renderShopping();
    });

    header.querySelector(".shopping-toggle-recipe").addEventListener("click", (e) => {
      e.stopPropagation();
      const nextVal = !allChecked;
      for (const it of grp.items) {
        state.checkedShopping[it.key] = nextVal;
      }
      saveState();
      renderShopping();
    });
    section.appendChild(header);

    const itemsWrap = document.createElement("div");
    itemsWrap.className = "shopping-recipe-items";
    if (isCollapsed) itemsWrap.classList.add("hidden");

    for (const item of grp.items) {
      const isChecked = Boolean(state.checkedShopping[item.key]);
      const row = document.createElement("div");
      row.className = `shopping-item${isChecked ? " checked" : ""}`;
      row.innerHTML = `
        <div class="shopping-left">
          <input type="checkbox" class="shopping-check" ${isChecked ? "checked" : ""} aria-label="Déjà acheté : ${item.name}" />
          <span class="shopping-label"><strong>${item.name}</strong> — <span class="shopping-dose">${item.dose}</span></span>
        </div>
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
      itemsWrap.appendChild(row);
    }

    section.appendChild(itemsWrap);
    container.appendChild(section);
  }

  const remaining = totalOcc - checkedCount;
  if (summary) {
    summary.textContent = `${remaining} ligne${remaining > 1 ? "s" : ""} à acheter (${byRecipe.length} créneau${byRecipe.length > 1 ? "x" : ""} sur 3 jours) · ${checkedCount} barrée${checkedCount > 1 ? "s" : ""}`;
  }
  const badgeEl = document.getElementById("shopping-nav-badge");
  if (badgeEl) {
    badgeEl.textContent = String(remaining);
    badgeEl.classList.toggle("hidden", remaining <= 0);
  }
}

function openRecipeSheet(id) {
  const r = state.recipes.find(item => item.id === id);
  if (!r) return;
  const ings = (r.ingredients || [])
    .filter(i => !isNoiseIngredientLine(i))
    .map(i => `<div class="sheet-ing-item">• ${formatIngredientLine(i)}</div>`)
    .join("");
  const steps = (r.steps || []).map(s => `<li>${s}</li>`).join("");

  const prepLabel = formatTimeString(r.prepTime || "15 min");
  const restLabel = formatTimeString(r.restTime || "0 min");
  const cookLabel = formatTimeString(r.cookTime || "15 min");
  const totalLabel = formatTimeString(r.totalTime || "30 min");
  const prot = calculateRecipeProtein(r);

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
      <div><strong>Protéines (est.)</strong>${prot.perServing} g / pers. (${prot.total} g total)</div>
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
  const btnAddDb = document.getElementById("btn-add-ingredient-db");
  const feedbackEl = document.getElementById("ingredient-db-feedback");

  function showDbFeedback(msg, isWarn = false) {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg;
    feedbackEl.style.color = isWarn ? "#9c4221" : "#3d5a45";
    clearTimeout(showDbFeedback._t);
    showDbFeedback._t = setTimeout(() => { feedbackEl.textContent = ""; }, 3500);
  }

  function addIngredientToDb(val) {
    const clean = (val || "").trim();
    if (!clean) {
      showDbFeedback("Saisissez d'abord le nom d'un aliment.", true);
      input.focus();
      return;
    }
    const all = getAllIngredients();
    if (all.some(x => normalize(x) === normalize(clean))) {
      showDbFeedback(`« ${clean} » est déjà dans la base de données.`, true);
      return;
    }
    state.customIngredients.push(clean);
    saveState();
    showDbFeedback(`« ${clean} » ajouté à la base de données !`);
    input.value = "";
    list.classList.add("hidden");
    input.focus();
  }

  if (btnAddDb) {
    btnAddDb.addEventListener("click", () => addIngredientToDb(input.value));
  }

  function updateAutocomplete() {
    const q = normalize(input.value);
    if (!q) { list.classList.add("hidden"); return; }
    const allIngredients = getAllIngredients();
    const matches = allIngredients.filter(x => normalize(x).includes(q)).slice(0, 10);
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
    const exactInDb = allIngredients.some(x => normalize(x) === q);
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
  if (typeof syncQuickExclusions === "function") syncQuickExclusions();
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
      visibility: document.getElementById("new-visibility")?.value || "public",
      steps,
      isCustom: true
    };

    if (!isVegetarianRecipe(newRecipe)) {
      alert("Cette recette contient de la viande, du poisson ou des fruits de mer : refusée en mode végétarien.");
      return;
    }

    if (sb && currentUser) {
      try {
        const { data, error } = await sb.from("recipes").insert({
          title: newRecipe.title,
          level: newRecipe.level,
          servings: newRecipe.servings,
          prep_time: newRecipe.prepTime,
          rest_time: newRecipe.restTime,
          cook_time: newRecipe.cookTime,
          total_time: newRecipe.totalTime,
          image_url: newRecipe.image,
          visibility: newRecipe.visibility,
          ingredients: newRecipe.ingredients,
          steps: newRecipe.steps
        }).select().single();
        if (!error && data) {
          Object.assign(newRecipe, mapDbRecipeToLocal(data));
        }
      } catch (_) {}
    }
    state.recipes.push(newRecipe);
    saveState();
    modal.classList.add("hidden");
    e.target.reset();
    renderAll();
  });
}

function setupTabsAndModals() {
  document.querySelectorAll(".tab, .bottom-tab").forEach(tab => {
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

  const getRawShoppingText = () => {
    const lines = [];
    for (const grp of buildShoppingByRecipe()) {
      const remItems = grp.items.filter(it => !state.checkedShopping[it.key]);
      if (!remItems.length) continue;
      lines.push(`— ${grp.title} (${grp.slots[0]}) —`);
      for (const it of remItems) {
        lines.push(`${it.name} — ${it.dose}`);
      }
    }
    return lines.join("\n");
  };

  document.getElementById("btn-copy-shopping").addEventListener("click", () => {
    const text = getRawShoppingText();
    const count = text ? text.split("\n").length : 0;
    navigator.clipboard?.writeText(text);
    alert(`${count} ingrédient${count > 1 ? "s" : ""} copié${count > 1 ? "s" : ""} !`);
  });

  document.getElementById("btn-share-shopping").addEventListener("click", async () => {
    const text = getRawShoppingText();
    if (!text) { alert("Aucun aliment restant à envoyer."); return; }
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (_) {}
    }
    navigator.clipboard?.writeText(text);
    alert("Liste copiée dans le presse-papiers.");
  });

  document.getElementById("btn-wa-shopping").addEventListener("click", () => {
    const text = getRawShoppingText();
    if (!text) { alert("Aucun aliment restant à envoyer."); return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  });

  document.getElementById("btn-sms-shopping").addEventListener("click", () => {
    const text = getRawShoppingText();
    if (!text) { alert("Aucun aliment restant à envoyer."); return; }
    window.location.href = `sms:?body=${encodeURIComponent(text)}`;
  });

  document.getElementById("btn-mail-shopping").addEventListener("click", () => {
    const text = getRawShoppingText();
    if (!text) { alert("Aucun aliment restant à envoyer."); return; }
    window.location.href = `mailto:?subject=${encodeURIComponent("Liste de courses")}&body=${encodeURIComponent(text)}`;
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
  await syncFromSupabase();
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
  if (sb && currentUser && target && target.isRemote && target.owner_id === currentUser.id) {
    sb.from("recipes").delete().eq("id", id).then(() => {});
  } else if (target && !target.isCustom && !state.deletedRecipeIds.includes(id)) {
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


// --- ÉDITION DE RECETTE & RECADRAGE PHOTO ---
let editCropImg = null;
let editCropState = { zoom: 1, offsetX: 0, offsetY: 0, dragging: false, startX: 0, startY: 0 };
let editImageDirty = false;

function drawEditCropCanvas() {
  const canvas = document.getElementById("edit-crop-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = "#e9e4dc";
  ctx.fillRect(0, 0, cw, ch);
  if (!editCropImg) return;

  const iw = editCropImg.naturalWidth || editCropImg.width || cw;
  const ih = editCropImg.naturalHeight || editCropImg.height || ch;
  const coverScale = Math.max(cw / iw, ch / ih);
  const scale = coverScale * editCropState.zoom;
  const drawW = iw * scale;
  const drawH = ih * scale;

  const minX = cw - drawW;
  const minY = ch - drawH;
  if (editCropState.offsetX > 0) editCropState.offsetX = 0;
  if (editCropState.offsetY > 0) editCropState.offsetY = 0;
  if (editCropState.offsetX < minX) editCropState.offsetX = minX;
  if (editCropState.offsetY < minY) editCropState.offsetY = minY;

  ctx.drawImage(editCropImg, editCropState.offsetX, editCropState.offsetY, drawW, drawH);
}

function loadImageIntoCropper(src) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    editCropImg = img;
    editCropState.zoom = 1;
    const canvas = document.getElementById("edit-crop-canvas");
    const zoomInput = document.getElementById("edit-crop-zoom");
    if (zoomInput) zoomInput.value = "1";
    if (canvas) {
      const cw = canvas.width, ch = canvas.height;
      const iw = img.naturalWidth || cw, ih = img.naturalHeight || ch;
      const scale = Math.max(cw / iw, ch / ih);
      editCropState.offsetX = (cw - iw * scale) / 2;
      editCropState.offsetY = (ch - ih * scale) / 2;
    }
    drawEditCropCanvas();
  };
  img.src = src || "assets/recipes/01.svg";
}

function openEditRecipeModal(id) {
  const r = state.recipes.find(item => item.id === id);
  if (!r) return;
  document.getElementById("edit-id").value = r.id;
  document.getElementById("edit-title").value = r.title || "";
  document.getElementById("edit-level").value = r.level || "Facile";
  document.getElementById("edit-servings").value = r.servings || "2 personnes";

  const prepTotal = parseMinutes(r.prepTime || "15 min");
  const restTotal = parseMinutes(r.restTime || "0 min");
  const cookTotal = parseMinutes(r.cookTime || "15 min");

  document.getElementById("edit-prep-h").value = Math.floor(prepTotal / 60);
  document.getElementById("edit-prep-m").value = prepTotal % 60;
  document.getElementById("edit-rest-h").value = Math.floor(restTotal / 60);
  document.getElementById("edit-rest-m").value = restTotal % 60;
  document.getElementById("edit-cook-h").value = Math.floor(cookTotal / 60);
  document.getElementById("edit-cook-m").value = cookTotal % 60;

  document.getElementById("edit-ingredients").value = (r.ingredients || [])
    .map(i => `${i.qty || ""} | ${i.unit || ""} | ${i.name || ""}`.trim()).join("\n");
  document.getElementById("edit-steps").value = (r.steps || []).join("\n");
  const visEl = document.getElementById("edit-visibility");
  if (visEl) visEl.value = r.visibility || "public";

  const fileInput = document.getElementById("edit-image-file");
  if (fileInput) fileInput.value = "";
  editImageDirty = false;
  loadImageIntoCropper(r.image || "assets/recipes/01.svg");

  document.getElementById("edit-recipe-modal").classList.remove("hidden");
}

function setupEditRecipe() {
  const modal = document.getElementById("edit-recipe-modal");
  const form = document.getElementById("edit-recipe-form");
  const canvas = document.getElementById("edit-crop-canvas");
  const zoomInput = document.getElementById("edit-crop-zoom");
  const fileInput = document.getElementById("edit-image-file");
  const resetBtn = document.getElementById("btn-reset-crop");
  if (!modal || !form || !canvas) return;

  if (fileInput) {
    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          editImageDirty = true;
          loadImageIntoCropper(reader.result);
        };
        reader.readAsDataURL(fileInput.files[0]);
      }
    });
  }

  if (zoomInput) {
    zoomInput.addEventListener("input", () => {
      editCropState.zoom = Number(zoomInput.value) || 1;
      editImageDirty = true;
      drawEditCropCanvas();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (!editCropImg) return;
      editCropState.zoom = 1;
      if (zoomInput) zoomInput.value = "1";
      const cw = canvas.width, ch = canvas.height;
      const iw = editCropImg.naturalWidth || cw, ih = editCropImg.naturalHeight || ch;
      const scale = Math.max(cw / iw, ch / ih);
      editCropState.offsetX = (cw - iw * scale) / 2;
      editCropState.offsetY = (ch - ih * scale) / 2;
      drawEditCropCanvas();
    });
  }

  const startDrag = (x, y) => {
    editCropState.dragging = true;
    editCropState.startX = x;
    editCropState.startY = y;
  };
  const moveDrag = (x, y) => {
    if (!editCropState.dragging || !editCropImg) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    editCropState.offsetX += (x - editCropState.startX) * scaleX;
    editCropState.offsetY += (y - editCropState.startY) * scaleY;
    editCropState.startX = x;
    editCropState.startY = y;
    editImageDirty = true;
    drawEditCropCanvas();
  };
  const endDrag = () => { editCropState.dragging = false; };

  canvas.addEventListener("mousedown", (e) => startDrag(e.clientX, e.clientY));
  window.addEventListener("mousemove", (e) => moveDrag(e.clientX, e.clientY));
  window.addEventListener("mouseup", endDrag);

  canvas.addEventListener("touchstart", (e) => {
    if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  canvas.addEventListener("touchmove", (e) => {
    if (editCropState.dragging && e.touches[0]) {
      e.preventDefault();
      moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });
  canvas.addEventListener("touchend", endDrag);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("edit-id").value;
    const idx = state.recipes.findIndex(r => r.id === id);
    if (idx === -1) return;

    const title = document.getElementById("edit-title").value.trim();
    const level = document.getElementById("edit-level").value.trim() || "Facile";
    const servings = document.getElementById("edit-servings").value.trim() || "2 personnes";

    const prepMin = (Number(document.getElementById("edit-prep-h").value || 0) * 60) +
                    Number(document.getElementById("edit-prep-m").value || 0);
    const restMin = (Number(document.getElementById("edit-rest-h").value || 0) * 60) +
                    Number(document.getElementById("edit-rest-m").value || 0);
    const cookMin = (Number(document.getElementById("edit-cook-h").value || 0) * 60) +
                    Number(document.getElementById("edit-cook-m").value || 0);
    const totalMin = prepMin + restMin + cookMin;

    const ingredients = document.getElementById("edit-ingredients").value
      .split("\n").map(l => l.trim()).filter(Boolean)
      .map(line => {
        const parts = line.split("|").map(s => s.trim());
        if (parts.length >= 3) return { qty: parts[0], unit: parts[1], name: parts.slice(2).join(" ") };
        return { qty: "1", unit: "portion", name: line };
      });

    const steps = document.getElementById("edit-steps").value
      .split("\n").map(l => l.trim()).filter(Boolean);

    let imageUrl = state.recipes[idx].image || "assets/recipes/01.svg";
    if (editImageDirty && editCropImg) {
      try {
        imageUrl = canvas.toDataURL("image/jpeg", 0.85);
      } catch (_) {}
    }

    const updated = {
      ...state.recipes[idx],
      title,
      level,
      servings,
      prepTime: formatDuration(prepMin),
      restTime: formatDuration(restMin),
      cookTime: formatDuration(cookMin),
      totalTime: formatDuration(totalMin),
      image: imageUrl,
      visibility: document.getElementById("edit-visibility")?.value || "public",
      ingredients,
      steps
    };

    if (!isVegetarianRecipe(updated)) {
      alert("Cette recette contient de la viande, du poisson ou des fruits de mer : refusée en mode végétarien.");
      return;
    }

    state.recipes[idx] = updated;
    if (sb && currentUser && updated.isRemote && updated.owner_id === currentUser.id) {
      sb.from("recipes").update({
        title: updated.title,
        level: updated.level,
        servings: updated.servings,
        prep_time: updated.prepTime,
        rest_time: updated.restTime,
        cook_time: updated.cookTime,
        total_time: updated.totalTime,
        image_url: updated.image,
        visibility: updated.visibility,
        ingredients: updated.ingredients,
        steps: updated.steps
      }).eq("id", updated.id).then(() => {});
    } else if (!updated.isCustom) {
      state.editedRecipes[id] = updated;
    }
    saveState();
    modal.classList.add("hidden");
    renderAll();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupEditRecipe();
});

document.addEventListener("error", (e) => {
  const el = e.target;
  if (el && el.tagName === "IMG" && !el.dataset.fallbackApplied) {
    el.dataset.fallbackApplied = "1";
    el.src = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" rx="28" fill="#efe9df"/><circle cx="120" cy="120" r="56" fill="#dce6dd"/><circle cx="120" cy="120" r="18" fill="#2f5233"/></svg>');
  }
}, true);


document.addEventListener("DOMContentLoaded", () => {
  const searchBtn = document.getElementById("btn-header-search");
  const searchWrap = document.getElementById("catalog-search-wrap");
  const searchInput = document.getElementById("catalog-search-input");
  const colBtn = document.getElementById("btn-header-collections");

  if (searchBtn && searchWrap && searchInput) {
    searchBtn.addEventListener("click", () => {
      switchTab("catalog");
      searchWrap.classList.toggle("hidden");
      if (!searchWrap.classList.contains("hidden")) {
        searchInput.focus();
      } else {
        searchInput.value = "";
        renderCatalog();
      }
    });
    searchInput.addEventListener("input", () => renderCatalog());
  }

  if (colBtn) {
    colBtn.addEventListener("click", () => {
      switchTab("collections");
    });
  }
});


// --- V9.7 Quick exclusions chips ---
function syncQuickExclusions() {
  document.querySelectorAll(".quick-chip[data-ing]").forEach(btn => {
    const ing = btn.dataset.ing;
    const isEx = state.excluded.some(x => normalize(x) === normalize(ing));
    btn.classList.toggle("active", isEx);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".quick-chip[data-ing]").forEach(btn => {
    btn.addEventListener("click", () => {
      const ing = btn.dataset.ing;
      const idx = state.excluded.findIndex(x => normalize(x) === normalize(ing));
      if (idx >= 0) {
        state.excluded.splice(idx, 1);
      } else {
        state.excluded.push(ing);
      }
      saveState();
      renderExclusions();
      renderWeek();
      renderCatalog();
    });
  });
  document.getElementById("btn-quick-other")?.addEventListener("click", () => {
    document.getElementById("exclude-input")?.focus();
  });
});


function renderCollectionsPage() {
  const listEl = document.getElementById("collections-page-list");
  if (!listEl) return;
  listEl.innerHTML = "";

  const allCard = document.createElement("div");
  allCard.className = `collection-row-card${state.activeCollectionId === "all" ? " active" : ""}`;
  allCard.innerHTML = `
    <div class="collection-row-info">
      <h3>Toutes les recettes</h3>
      <p>${state.recipes.length} recette${state.recipes.length > 1 ? "s" : ""} dans le catalogue</p>
    </div>
    <span class="btn btn-compact">Ouvrir</span>
  `;
  allCard.addEventListener("click", () => {
    state.activeCollectionId = "all";
    saveState();
    switchTab("catalog");
  });
  listEl.appendChild(allCard);

  for (const col of state.collections) {
    const count = (col.recipeIds || []).filter(id => state.recipes.some(r => r.id === id)).length;
    const card = document.createElement("div");
    card.className = `collection-row-card${state.activeCollectionId === col.id ? " active" : ""}`;
    card.innerHTML = `
      <div class="collection-row-info">
        <h3>${col.name}</h3>
        <p>${count} recette${count > 1 ? "s" : ""}</p>
      </div>
      <div class="collection-row-actions">
        <button type="button" class="btn btn-compact btn-rename">✎</button>
        <button type="button" class="btn btn-compact btn-delete">×</button>
      </div>
    `;
    card.addEventListener("click", () => {
      state.activeCollectionId = col.id;
      saveState();
      switchTab("catalog");
    });
    card.querySelector(".btn-rename").addEventListener("click", (e) => {
      e.stopPropagation();
      const nextName = prompt("Nouveau nom de la collection :", col.name);
      if (nextName && nextName.trim()) {
        col.name = nextName.trim();
        saveState();
        renderCollectionsPage();
      }
    });
    card.querySelector(".btn-delete").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!confirm(`Supprimer la collection « ${col.name} » ? (Les recettes restent dans le catalogue)`)) return;
      state.collections = state.collections.filter(c => c.id !== col.id);
      if (state.activeCollectionId === col.id) state.activeCollectionId = "all";
      saveState();
      renderCollectionsPage();
    });
    listEl.appendChild(card);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-create-collection-page")?.addEventListener("click", () => {
    const name = prompt("Nom de la nouvelle collection :");
    if (!name || !name.trim()) return;
    const col = { id: "col-" + Date.now(), name: name.trim(), recipeIds: [] };
    state.collections.push(col);
    state.activeCollectionId = col.id;
    saveState();
    renderCollectionsPage();
  });
});


document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("auth-modal");
  const form = document.getElementById("auth-form");
  const feedback = document.getElementById("auth-feedback");
  const setFeedback = (msg, isErr = false) => {
    if (!feedback) return;
    feedback.textContent = msg;
    feedback.style.color = isErr ? "#b91c1c" : "#2c4c3b";
  };

  document.getElementById("btn-header-auth")?.addEventListener("click", () => {
    refreshAuthUI();
    if (!sb) setFeedback("Configurez SUPABASE_URL et SUPABASE_ANON_KEY dans app.js.", true);
    else setFeedback("");
    modal?.classList.remove("hidden");
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!sb) { setFeedback("Supabase non configuré dans app.js.", true); return; }
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    setFeedback("Connexion...");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { setFeedback(error.message, true); return; }
    currentUser = data.user;
    setFeedback("Connecté !");
    await syncFromSupabase();
    modal?.classList.add("hidden");
  });

  document.getElementById("btn-auth-signup")?.addEventListener("click", async () => {
    if (!sb) { setFeedback("Supabase non configuré dans app.js.", true); return; }
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    if (!email || password.length < 6) {
      setFeedback("Renseignez un email valide et un mot de passe (6 car. min).", true);
      return;
    }
    setFeedback("Création du compte...");
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) { setFeedback(error.message, true); return; }
    // Ne jamais connecter automatiquement après la création du compte
    if (data?.session) {
      await sb.auth.signOut();
    }
    currentUser = null;
    if (typeof refreshAuthUI === "function") await refreshAuthUI();
    document.getElementById("auth-password").value = "";
    setFeedback("Votre compte a été créé, veuillez vous connecter.");
  });

  document.getElementById("btn-auth-logout")?.addEventListener("click", async () => {
    if (sb) await sb.auth.signOut();
    currentUser = null;
    await refreshAuthUI();
    modal?.classList.add("hidden");
    await syncFromSupabase();
  });

  document.getElementById("btn-sync-catalog")?.addEventListener("click", (e) => syncCatalogOnline(e.currentTarget));
  document.getElementById("btn-auth-sync")?.addEventListener("click", async () => {
    await syncFromSupabase();
    modal?.classList.add("hidden");
  });
});


/* --- V10.3: Auth Gate (écran Connexion / Inscription au démarrage) --- */
(function initAuthGate() {
  let gateMode = "login";
  const gate = document.getElementById("auth-gate");
  const form = document.getElementById("auth-gate-form");
  const emailInput = document.getElementById("auth-gate-email");
  const passInput = document.getElementById("auth-gate-password");
  const feedback = document.getElementById("auth-gate-feedback");
  const submitBtn = document.getElementById("btn-auth-gate-submit");
  const guestBtn = document.getElementById("btn-auth-gate-guest");
  const tabBtns = document.querySelectorAll(".auth-gate-tab");

  if (!gate || !form) return;

  function hideGate() {
    gate.classList.add("hidden");
  }
  function showGate() {
    gate.classList.remove("hidden");
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      gateMode = btn.dataset.authMode === "signup" ? "signup" : "login";
      tabBtns.forEach((b) => b.classList.toggle("active", b === btn));
      if (submitBtn) {
        submitBtn.textContent = gateMode === "signup" ? "Créer mon compte" : "Se connecter";
      }
      if (passInput) {
        passInput.autocomplete = gateMode === "signup" ? "new-password" : "current-password";
      }
      if (feedback) feedback.textContent = "";
    });
  });

  guestBtn?.addEventListener("click", () => {
    sessionStorage.setItem("omq_guest_mode", "1");
    hideGate();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = emailInput?.value.trim() || "";
    const password = passInput?.value || "";
    if (!email || !password) return;

    if (typeof sb === "undefined" || !sb) {
      if (feedback) feedback.textContent = "Connexion cloud indisponible — mode local activé.";
      setTimeout(() => hideGate(), 600);
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (feedback) feedback.textContent = gateMode === "signup" ? "Création du compte..." : "Connexion...";

    try {
      const res = gateMode === "signup"
        ? await sb.auth.signUp({ email, password })
        : await sb.auth.signInWithPassword({ email, password });

      if (res.error) {
        if (feedback) feedback.textContent = res.error.message;
      } else if (gateMode === "signup") {
        // Forcer la déconnexion si Supabase a créé une session automatique
        if (res.data?.session) {
          await sb.auth.signOut();
        }
        currentUser = null;
        if (typeof refreshAuthUI === "function") await refreshAuthUI();
        gateMode = "login";
        if (typeof setGateMode === "function") setGateMode("login");
        if (passInput) passInput.value = "";
        if (feedback) {
          feedback.textContent = "Votre compte a été créé, veuillez vous connecter.";
        }
      } else {
        if (feedback) feedback.textContent = "Connecté !";
        if (typeof refreshAuthUI === "function") await refreshAuthUI();
        setTimeout(() => hideGate(), 400);
      }
    } catch (err) {
      if (feedback) feedback.textContent = err?.message || "Erreur de connexion.";
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  // Check session on startup
  window.addEventListener("DOMContentLoaded", async () => {
    if (sessionStorage.getItem("omq_guest_mode") === "1") {
      hideGate();
      return;
    }
    if (typeof sb !== "undefined" && sb) {
      try {
        const { data } = await sb.auth.getSession();
        if (data?.session?.user) {
          hideGate();
          return;
        }
      } catch (_) {}
    }
    showGate();
  });
})();


// === Anti-zoom lock (except crop canvas) ===
(function lockAppZoom() {
  if (typeof window === "undefined" || window.__omqZoomLocked) return;
  window.__omqZoomLocked = true;

  const isCropTarget = (target) =>
    target && typeof target.closest === "function" && !!target.closest("#edit-crop-canvas");

  document.addEventListener("dblclick", (e) => {
    if (isCropTarget(e.target)) return;
    e.preventDefault();
  }, { passive: false });

  let lastTouchEnd = 0;
  document.addEventListener("touchend", (e) => {
    if (isCropTarget(e.target)) return;
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });

  document.addEventListener("touchmove", (e) => {
    if (isCropTarget(e.target)) return;
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
    }
  }, { passive: false });

  ["gesturestart", "gesturechange", "gestureend"].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      e.preventDefault();
    }, { passive: false });
  });
})();

<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>On Mange Quoi ? — V10.2</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body class="desktop-phone-mode">
  <div class="device-shell-outer">
    <div class="device-frame" aria-label="Aperçu mobile">
      <div class="device-island" aria-hidden="true"></div>
      <div class="device-screen">

      <!-- ÉCRAN D'ACCUEIL : CONNEXION / INSCRIPTION -->
      <div id="auth-gate" class="auth-gate">
        <div class="auth-gate-card">
          <div class="auth-gate-logo">
            <img src="omq-logo.png" alt="OMQ" class="omq-logo-img-sm" />
          </div>
          <div class="auth-gate-brand">
            <h1 class="brand-tricolor">
              <span class="brand-word-1">On</span>
              <span class="brand-word-2">mange</span>
              <span class="brand-word-3">quoi&nbsp;?</span>
            </h1>
            <span class="badge">v10.4</span>
          </div>
          <p class="auth-gate-sub">Connectez-vous ou créez un compte pour retrouver vos recettes, exclusions et listes de courses.</p>

          <div class="auth-gate-tabs" role="tablist">
            <button type="button" class="auth-gate-tab active" data-auth-mode="login">Se connecter</button>
            <button type="button" class="auth-gate-tab" data-auth-mode="signup">Inscription</button>
          </div>

          <form id="auth-gate-form" class="form-grid" autocomplete="on">
            <label>
              Email
              <input type="email" id="auth-gate-email" required placeholder="vous@exemple.com" autocomplete="email" />
            </label>
            <label>
              Mot de passe
              <input type="password" id="auth-gate-password" required minlength="6" placeholder="••••••••" autocomplete="current-password" />
            </label>
            <p id="auth-gate-feedback" class="muted-label" style="min-height:1.1em;margin:0;"></p>
            <button type="submit" id="btn-auth-gate-submit" class="btn primary btn-full">Se connecter</button>
          </form>

          <button type="button" id="btn-auth-gate-guest" class="auth-gate-skip">
            Continuer sans compte (mode local)
          </button>
        </div>
      </div>

    <div class="omq-logo-banner" aria-hidden="true">
    <div class="omq-logo-card">
      <img src="omq-logo.png" alt="OMQ" class="omq-logo-img" />
    </div>
  </div>
  <header class="topbar">
    <div class="brand">
      <h1 class="brand-tricolor" aria-label="On mange quoi ?">
        <span class="brand-word-1">On</span>
        <span class="brand-word-2">mange</span>
        <span class="brand-word-3">quoi&nbsp;?</span>
        <span class="badge">v10.4</span>
      </h1>
    </div>
    <div class="topbar-actions" aria-label="Raccourcis">
      <button type="button" class="icon-btn" id="btn-header-search" title="Rechercher une recette" aria-label="Rechercher">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      </button>
      <button type="button" class="icon-btn" id="btn-header-collections" title="Voir mes collections" aria-label="Collections">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
      </button>
      <button type="button" class="icon-btn" id="btn-header-auth" title="Mon compte" aria-label="Compte">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
      </button>
    </div>
    <nav class="tabs" role="tablist">
      <button class="tab active" data-tab="exclusions" role="tab">Accueil &amp; Exclusions</button>
      <button class="tab" data-tab="week" role="tab">Mes repas (3 jours)</button>
      <button class="tab" data-tab="catalog" role="tab">Catalogue</button>
      <button class="tab" data-tab="collections" role="tab">Collections</button>
      <button class="tab" data-tab="shopping" role="tab">Courses</button>
    </nav>
  </header>

  <main class="container">
    <!-- PAGE D'ACCUEIL & EXCLUSIONS (EN PREMIER À LA CONNEXION) -->
    <section id="tab-exclusions" class="panel active">
      <div class="welcome-card">
        <div class="welcome-card-inner">
          <div class="welcome-text">
            <h2>Bienvenue ! Préparons vos 3 prochains jours</h2>
            <p>Avant de générer vos repas (midi et soir sur 3 jours), sélectionnez ci-dessous les aliments que vous ne voulez <strong>pas</strong> dans vos recettes. Ils seront automatiquement exclus lors de la génération.</p>
          </div>
          <div class="welcome-illus" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="54" height="54" fill="none" stroke="#6c665d" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 44c0-14 6-24 14-28-2 10-1 18 4 28"/>
              <path d="M28 24c-6 0-10-4-10-8 6 0 10 4 10 8z" fill="#e6eee8"/>
              <path d="M35 28c6-2 11 1 12 6-6 2-11-1-12-6z" fill="#e6eee8"/>
              <rect x="26" y="34" width="22" height="20" rx="3" fill="#fffdf9"/>
              <line x1="26" y1="40" x2="48" y2="40"/>
              <line x1="32" y1="31" x2="32" y2="36"/>
              <line x1="42" y1="31" x2="42" y2="36"/>
              <circle cx="33" cy="46" r="1.2" fill="#2c4c3b" stroke="none"/>
              <circle cx="37" cy="46" r="1.2" fill="#2c4c3b" stroke="none"/>
              <circle cx="41" cy="46" r="1.2" fill="#2c4c3b" stroke="none"/>
            </svg>
          </div>
        </div>
      </div>

      <div class="panel-header exclusion-header">
        <h3>Aliments à exclure</h3>
        <span id="exclusion-count" class="count-pill">0 aliment exclu</span>
      </div>

      <div class="exclusion-box">
        <div class="autocomplete-wrap">
          <svg class="input-search-icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="exclude-input" type="text" placeholder="Rechercher un aliment à exclure (ex. coriandre, chèvre...)" autocomplete="off" />
          <div id="autocomplete-list" class="autocomplete-list hidden"></div>
        </div>
        <div class="exclusion-btn-row">
          <button id="btn-add-exclusion" class="btn btn-soft-outline" type="button">+ Exclure</button>
          <button id="btn-add-ingredient-db" class="btn primary" type="button" title="Ajouter cet aliment à la base de données">+ Ajouter à la base</button>
        </div>
      </div>

      <p id="ingredient-db-feedback" class="muted-label" style="margin:6px 0 0;min-height:1.1em;"></p>

      <div class="quick-exclusions" id="quick-exclusions" aria-label="Exclusions rapides">
        <button type="button" class="quick-chip" data-ing="coriandre"><span aria-hidden="true">🌿</span> Coriandre</button>
        <button type="button" class="quick-chip" data-ing="champignons"><span aria-hidden="true">🍄</span> Champignons</button>
        <button type="button" class="quick-chip" data-ing="poivron"><span aria-hidden="true">🫑</span> Poivron</button>
        <button type="button" class="quick-chip" data-ing="chèvre"><span aria-hidden="true">🧀</span> Chèvre</button>
        <button type="button" class="quick-chip" data-ing="cacahuète"><span aria-hidden="true">🥜</span> Arachides</button>
        <button type="button" class="quick-chip quick-chip-add" id="btn-quick-other">+ Autre</button>
      </div>

      <div id="excluded-chips" class="chips"></div>

      <div class="home-cta">
        <h3 class="home-section-title">Votre régime alimentaire</h3>
        <div class="diet-bar" id="home-diet-bar" aria-label="Régimes alimentaires">
          <button class="diet-btn active" data-diet="tous">Tous</button>
          <button class="diet-btn" data-diet="vegetarien">Végétarien</button>
          <button class="diet-btn" data-diet="vegetalien">Végétalien</button>
          <button class="diet-btn" data-diet="sans-gluten">Sans gluten</button>
        </div>
        <button id="btn-validate-home" class="btn primary btn-lg btn-full">Valider et générer mes repas (3 jours) →</button>
      </div>
    </section>

    <!-- ONGLET MES REPAS (3 JOURS : MIDI & SOIR) -->
    <section id="tab-week" class="panel">
      <div class="diet-bar" id="week-diet-bar" aria-label="Régimes alimentaires">
        <button class="diet-btn active" data-diet="tous">Tous</button>
        <button class="diet-btn" data-diet="vegetarien">Végétarien</button>
        <button class="diet-btn" data-diet="vegetalien">Végétalien</button>
        <button class="diet-btn" data-diet="sans-gluten">Sans gluten</button>
        <button class="diet-btn" data-diet="rapide">Rapide</button>
      </div>
      <div class="panel-header">
        <h2>Mes repas (3 jours — midi &amp; soir)</h2>
        <div class="actions">
          <button id="btn-generate-week" class="btn primary">Régénérer 3 jours</button>
        </div>
      </div>
      <div id="week-grid" class="week-grid"></div>
    </section>

    <!-- ONGLET CATALOGUE -->
    <section id="tab-catalog" class="panel">
      <div class="diet-bar" id="catalog-diet-bar" aria-label="Régimes alimentaires">
        <button class="diet-btn active" data-diet="tous">Tous</button>
        <button class="diet-btn" data-diet="vegetarien">Végétarien</button>
        <button class="diet-btn" data-diet="vegetalien">Végétalien</button>
        <button class="diet-btn" data-diet="sans-gluten">Sans gluten</button>
        <button class="diet-btn" data-diet="rapide">Rapide</button>
      </div>
<div class="collections-bar" id="collections-bar" aria-label="Collections personnalisées"></div>
      <div class="catalog-search-wrap hidden" id="catalog-search-wrap">
        <input type="search" id="catalog-search-input" placeholder="Rechercher une recette ou un ingrédient..." autocomplete="off" />
      </div>
      <div class="panel-header catalog-header">
        <div class="catalog-title-block">
          <div class="catalog-title-row">
            <h2 id="catalog-collection-title">Catalogue</h2>
            <button type="button" id="btn-sync-catalog" class="btn-sync-catalog" title="Synchroniser le catalogue en ligne" aria-label="Synchroniser le catalogue en ligne">
              <svg class="sync-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                <path d="M3 3v5h5"/>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
                <path d="M16 16h5v5"/>
              </svg>
              <span class="sync-label">Synchroniser le catalogue en ligne</span>
            </button>
          </div>
          <p id="catalog-collection-meta" class="muted-label"></p>
        </div>
        <div class="actions catalog-actions">
          <button id="btn-open-add-recipe" class="btn primary btn-compact">+ Ajouter</button>
          <button id="btn-toggle-select" class="btn btn-compact btn-soft" type="button">Sélectionner</button>
</div>
      </div>
      <div id="selection-bar" class="selection-bar hidden">
        <span id="selection-count">0 sélectionnée</span>
        <div class="actions">
          <button id="btn-bulk-assign" class="btn" type="button">Ranger dans une collection</button>
<button id="btn-bulk-cancel" class="btn" type="button">Annuler</button>
        </div>
      </div>
      <div id="catalog-grid" class="catalog-grid"></div>
    </section>


    <!-- ONGLET MES COLLECTIONS -->
    <section id="tab-collections" class="panel">
      <div class="panel-header">
        <div>
          <h2>Mes Collections</h2>
          <p class="muted-label">Organisez vos recettes dans des listes personnalisées.</p>
        </div>
        <button id="btn-create-collection-page" class="btn primary" type="button">+ Nouvelle collection</button>
      </div>
      <div id="collections-page-list" class="collections-page-grid"></div>
    </section>

    <!-- ONGLET COURSES -->
    <section id="tab-shopping" class="panel">
      <div class="panel-header">
        <div>
          <h2>Liste de courses (3 jours)</h2>
          <p id="shopping-summary" class="muted-label">Cliquez sur un ingrédient déjà à la maison pour le barrer (recliquez pour le remettre).</p>
        </div>
        <div class="actions">
          <button id="btn-reset-shopping" class="btn">Tout décocher</button>
          <button id="btn-copy-shopping" class="btn">Copier</button>
          <button id="btn-share-shopping" class="btn primary">Envoyer</button>
          <button id="btn-wa-shopping" class="btn" type="button">WhatsApp</button>
          <button id="btn-sms-shopping" class="btn" type="button">SMS</button>
          <button id="btn-mail-shopping" class="btn" type="button">Mail</button>
        </div>
      </div>
      <div id="shopping-list" class="shopping-list"></div>
    </section>
  </main>

  <!-- MODALE FICHE RECETTE -->
  <div id="recipe-modal" class="modal hidden" role="dialog" aria-modal="true">
    <div class="modal-backdrop" data-close="recipe-modal"></div>
    <div class="modal-card recipe-sheet">
      <button class="modal-close" data-close="recipe-modal" aria-label="Fermer">✕</button>
      <div id="recipe-sheet-content"></div>
    </div>
  </div>

  <!-- MODALE AJOUTER UNE RECETTE -->
  <div id="add-recipe-modal" class="modal hidden" role="dialog" aria-modal="true">
    <div class="modal-backdrop" data-close="add-recipe-modal"></div>
    <div class="modal-card">
      <button class="modal-close" data-close="add-recipe-modal" aria-label="Fermer">✕</button>
      <h3>Ajouter une recette</h3>
      <form id="add-recipe-form" class="form-grid">
        <label>Titre de la recette
          <input type="text" id="new-title" required placeholder="Ex. Gratin de blettes au chèvre" />
        </label>

        <div class="row-3">
          <fieldset class="time-group">
            <legend>Préparation</legend>
            <div class="time-pair">
              <input type="number" id="new-prep-h" value="0" min="0" max="24" aria-label="Heures préparation" /><span>H</span>
              <input type="number" id="new-prep-m" value="15" min="0" max="59" aria-label="Minutes préparation" /><span>min</span>
            </div>
          </fieldset>
          <fieldset class="time-group">
            <legend>Repos</legend>
            <div class="time-pair">
              <input type="number" id="new-rest-h" value="0" min="0" max="48" aria-label="Heures repos" /><span>H</span>
              <input type="number" id="new-rest-m" value="0" min="0" max="59" aria-label="Minutes repos" /><span>min</span>
            </div>
          </fieldset>
          <fieldset class="time-group">
            <legend>Cuisson</legend>
            <div class="time-pair">
              <input type="number" id="new-cook-h" value="0" min="0" max="24" aria-label="Heures cuisson" /><span>H</span>
              <input type="number" id="new-cook-m" value="20" min="0" max="59" aria-label="Minutes cuisson" /><span>min</span>
            </div>
          </fieldset>
        </div>

        <label>Image de la recette (fichier local)
          <input type="file" id="new-image-file" accept="image/*" />
        </label>
        <label>Ingrédients (1 ligne = quantité | unité | aliment)
          <textarea id="new-ingredients" rows="4" required placeholder="200 | g | blettes&#10;120 | g | fromage de chèvre&#10;100 | ml | crème"></textarea>
        </label>
        <label>Préparation (1 étape par ligne)
          <textarea id="new-steps" rows="5" required placeholder="Laver et couper les blettes.&#10;Disposer dans un plat avec le fromage.&#10;Enfourner 20 min à 190 °C."></textarea>
        </label>
        <label>Visibilité de la recette
          <select id="new-visibility">
            <option value="public">🌍 Publique (catalogue commun)</option>
            <option value="private">🔒 Privée (visible uniquement par moi)</option>
          </select>
        </label>
        <div class="form-actions">
          <button type="submit" class="btn primary">Enregistrer</button>
        </div>
      </form>
    </div>
  </div>

  <!-- MODALE CONFIRMATION SUPPRESSION RECETTE -->
  <div id="delete-recipe-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
    <div class="modal-backdrop" data-close="delete-recipe-modal"></div>
    <div class="modal-card delete-modal-card">
      <h3 id="delete-modal-title">Supprimer la recette</h3>
      <p id="delete-modal-text">Êtes-vous sûr de vouloir supprimer cette recette du catalogue ?</p>
      <div class="delete-modal-actions">
        <button type="button" id="btn-delete-no" class="btn">Non</button>
        <button type="button" id="btn-delete-yes" class="btn btn-danger">Oui</button>
      </div>
    </div>
  </div>


  <!-- MODALE ÉDITER UNE RECETTE -->
  <div id="edit-recipe-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="edit-modal-title">
    <div class="modal-backdrop" data-close="edit-recipe-modal"></div>
    <div class="modal-card">
      <button class="modal-close" data-close="edit-recipe-modal" aria-label="Fermer">✕</button>
      <h3 id="edit-modal-title">Modifier la recette</h3>
      <form id="edit-recipe-form" class="form-grid">
        <input type="hidden" id="edit-id" />
        <label>Titre de la recette
          <input type="text" id="edit-title" required />
        </label>
        <div class="row-2">
          <label>Niveau
            <input type="text" id="edit-level" placeholder="Facile, Moyen, Maison..." />
          </label>
          <label>Portions
            <input type="text" id="edit-servings" placeholder="2 personnes" />
          </label>
        </div>

        <div class="row-3">
          <fieldset class="time-group">
            <legend>Préparation</legend>
            <div class="time-pair">
              <input type="number" id="edit-prep-h" value="0" min="0" max="24" aria-label="Heures préparation" /><span>H</span>
              <input type="number" id="edit-prep-m" value="15" min="0" max="59" aria-label="Minutes préparation" /><span>min</span>
            </div>
          </fieldset>
          <fieldset class="time-group">
            <legend>Repos</legend>
            <div class="time-pair">
              <input type="number" id="edit-rest-h" value="0" min="0" max="48" aria-label="Heures repos" /><span>H</span>
              <input type="number" id="edit-rest-m" value="0" min="0" max="59" aria-label="Minutes repos" /><span>min</span>
            </div>
          </fieldset>
          <fieldset class="time-group">
            <legend>Cuisson</legend>
            <div class="time-pair">
              <input type="number" id="edit-cook-h" value="0" min="0" max="24" aria-label="Heures cuisson" /><span>H</span>
              <input type="number" id="edit-cook-m" value="20" min="0" max="59" aria-label="Minutes cuisson" /><span>min</span>
            </div>
          </fieldset>
        </div>

        <div class="crop-section">
          <label>Photo de la recette (changer et recadrer)
            <input type="file" id="edit-image-file" accept="image/*" />
          </label>
          <div class="cropper-box">
            <canvas id="edit-crop-canvas" width="480" height="288"></canvas>
          </div>
          <div class="cropper-controls">
            <label class="zoom-label">Zoom
              <input type="range" id="edit-crop-zoom" min="1" max="3" step="0.05" value="1" />
            </label>
            <button type="button" id="btn-reset-crop" class="btn">Recentrer</button>
            <span class="muted-label" style="margin:0;">Glissez l'image pour recadrer</span>
          </div>
        </div>

        <label>Ingrédients (1 ligne = quantité | unité | aliment)
          <textarea id="edit-ingredients" rows="5" required></textarea>
        </label>
        <label>Préparation (1 étape par ligne)
          <textarea id="edit-steps" rows="5" required></textarea>
        </label>
        <label>Visibilité de la recette
          <select id="edit-visibility">
            <option value="public">🌍 Publique (catalogue commun)</option>
            <option value="private">🔒 Privée (visible uniquement par moi)</option>
          </select>
        </label>
        <div class="form-actions">
          <button type="button" class="btn" data-close="edit-recipe-modal">Annuler</button>
          <button type="submit" class="btn primary">Enregistrer les modifications</button>
        </div>
      </form>
    </div>
  </div>


  <!-- MODALE RANGER DANS DES COLLECTIONS -->
  <div id="collection-assign-modal" class="modal hidden" role="dialog" aria-modal="true">
    <div class="modal-backdrop" data-close="collection-assign-modal"></div>
    <div class="modal-card delete-modal-card" style="text-align:left;max-width:440px;">
      <button class="modal-close" data-close="collection-assign-modal" aria-label="Fermer">✕</button>
      <h3 id="assign-modal-title">Collections</h3>
      <p id="assign-modal-subtitle" class="muted-label" style="margin-bottom:12px;"></p>
      <div id="assign-checkboxes" class="assign-list"></div>
      <div class="assign-new-row">
        <input type="text" id="assign-new-name" placeholder="Nouvelle collection (ex. Océane)" />
        <button type="button" id="btn-assign-create-col" class="btn">Créer</button>
      </div>
      <div class="form-actions" style="margin-top:16px;">
        <button type="button" id="btn-save-assign" class="btn primary">Enregistrer</button>
      </div>
    </div>
  </div>
</div>
  </div>



  <!-- MODALE COMPTE / CONNEXION SUPABASE -->
  <div id="auth-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
    <div class="modal-backdrop" data-close="auth-modal"></div>
    <div class="modal-card delete-modal-card" style="text-align:left;max-width:400px;">
      <button class="modal-close" data-close="auth-modal" aria-label="Fermer">✕</button>
      <h3 id="auth-modal-title">Mon compte</h3>
      <div id="auth-logged-out">
        <p class="muted-label" style="margin-bottom:12px;">Connectez-vous pour synchroniser vos recettes et gérer votre visibilité Publique / Privée.</p>
        <form id="auth-form" class="form-grid">
          <label>Email
            <input type="email" id="auth-email" required placeholder="vous@exemple.com" autocomplete="email" />
          </label>
          <label>Mot de passe
            <input type="password" id="auth-password" required minlength="6" placeholder="••••••••" autocomplete="current-password" />
          </label>
          <p id="auth-feedback" class="muted-label" style="min-height:1.1em;margin:0;"></p>
          <div class="form-actions" style="justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <button type="button" id="btn-auth-signup" class="btn">Créer un compte</button>
            <button type="submit" id="btn-auth-login" class="btn primary">Se connecter</button>
          </div>
        </form>
      </div>
      <div id="auth-logged-in" class="hidden">
        <p style="margin:0 0 8px;">Connecté en tant que :</p>
        <p><strong id="auth-user-email"></strong></p>
        <p class="muted-label" style="margin-bottom:14px;">Vos recettes privées restent strictement personnelles.</p>
        <div class="form-actions" style="justify-content:space-between;">
          <button type="button" id="btn-auth-sync" class="btn">↻ Synchroniser</button>
          <button type="button" id="btn-auth-logout" class="btn btn-danger">Se déconnecter</button>
        </div>
      </div>
    </div>
  </div>

  <nav class="bottom-nav" id="bottom-nav" aria-label="Navigation rapide">
    <button class="bottom-tab active" data-tab="exclusions" type="button">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
      <span>Exclusions</span>
    </button>
    <button class="bottom-tab" data-tab="week" type="button">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
      <span>3 Jours</span>
    </button>
    <button class="bottom-tab" data-tab="catalog" type="button">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
      <span>Catalogue</span>
    </button>
    <button class="bottom-tab" data-tab="collections" type="button">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
      <span>Collections</span>
    </button>
    <button class="bottom-tab" data-tab="shopping" type="button">
      <span class="nav-icon-wrap">
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        <span class="nav-badge hidden" id="shopping-nav-badge">0</span>
      </span>
      <span>Courses</span>
    </button>
  </nav>

      </div><!-- /.device-screen -->
      <div class="device-home-bar" aria-hidden="true"></div>
    </div><!-- /.device-frame -->
  </div><!-- /.device-shell-outer -->
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <script src="app.js"></script>
</body>
</html>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 96" role="img" aria-label="OMQ - On Mange Quoi ?">
  <!-- O: Plate with Fork in Terracotta (#C85A32) -->
  <g transform="translate(8, 6)">
    <!-- Outer plate ring -->
    <circle cx="42" cy="42" r="34" fill="none" stroke="#C85A32" stroke-width="11"/>
    <!-- Inner plate rim -->
    <circle cx="42" cy="42" r="19" fill="none" stroke="#C85A32" stroke-width="3.2" opacity="0.55"/>
    <!-- Fork superimposed on top-left -->
    <g transform="rotate(-40 42 42)">
      <path d="M42 -2 L42 32" stroke="#C85A32" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M34 -3 L34 10 C34 15 50 15 50 10 L50 -3" fill="none" stroke="#C85A32" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="39.3" y1="-3" x2="39.3" y2="9" stroke="#C85A32" stroke-width="3" stroke-linecap="round"/>
      <line x1="44.7" y1="-3" x2="44.7" y2="9" stroke="#C85A32" stroke-width="3" stroke-linecap="round"/>
      <!-- Clean gap cutout around fork handle inside ring -->
      <circle cx="42" cy="24" r="3.5" fill="#fffdf9"/>
    </g>
  </g>

  <!-- M: Editorial culinary M in Ochre (#E09F3E) -->
  <path d="M98 82 L98 20 Q98 12 106 16 L138 56 Q140 59 142 56 L174 16 Q182 12 182 20 L182 82"
        fill="none" stroke="#E09F3E" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Small serif feet on M -->
  <line x1="90" y1="82" x2="106" y2="82" stroke="#E09F3E" stroke-width="5.5" stroke-linecap="round"/>
  <line x1="174" y1="82" x2="190" y2="82" stroke="#E09F3E" stroke-width="5.5" stroke-linecap="round"/>

  <!-- Q: Frying pan with handle & rivet in Basil Dark Green (#2C4C3B) -->
  <g transform="translate(190, 6)">
    <!-- Pan body -->
    <circle cx="38" cy="40" r="30" fill="none" stroke="#2C4C3B" stroke-width="11"/>
    <!-- Inner subtle pan rim -->
    <circle cx="38" cy="40" r="18" fill="none" stroke="#2C4C3B" stroke-width="2.5" opacity="0.28"/>
    <!-- Frying pan handle (queue du Q) -->
    <g transform="rotate(42 38 40)">
      <rect x="64" y="34" width="30" height="12" rx="6" fill="#2C4C3B"/>
      <!-- Rivet hole -->
      <circle cx="86" cy="40" r="2.8" fill="#fffdf9"/>
    </g>
  </g>
</svg>
# On Mange Quoi ? — V6 (Végétarien)

Pack prêt pour GitHub Pages :
- **100 % végétarien** : aucun ingrédient viande, poisson ou fruits de mer (filtrage + garde-fou à l'ajout).
- **Exclusions avec autocomplétion + produits rares** : suggestion automatique pour éviter les fautes d'orthographe + prise en charge des aliments hors base (filtrage + alerte visuelle sur les recettes contenant l'aliment exclu).
- **Fiche recette détaillée** : clic sur n'importe quelle recette pour afficher la fiche (niveau, quantités, préparation, repos, cuisson/total, ingrédients, étapes).
- **Liste de courses avec doses** : agrégation automatique des quantités et unités depuis les 14 repas de la semaine (midi & soir).
- **Catalogue évolutif** : bouton « + Ajouter une recette » avec import d'image, ingrédients dosés et étapes qui alimentent directement la liste de courses.
- **Semaine midi & soir sans doublons** : génération de 14 repas distincts + bouton rafraîchir `↻` par créneau excluant les autres recettes déjà présentes dans la semaine.

/* On Mange Quoi ? — V9.6 Editorial Mobile-First Design */
:root {
  --bg: #f6f3ed;
  --paper: #fffdf9;
  --soft-pill: #eee9e0;
  --ink: #1e1c18;
  --muted: #6c665d;
  --accent: #2c4c3b;
  --accent-hover: #213a2d;
  --accent-soft: #e6eee8;
  --border: #e4ddd1;
  --warn: #9c4221;
  --warn-bg: #fff2ea;
  --shadow-sm: 0 2px 12px rgba(30, 28, 24, 0.045);
  --shadow-md: 0 12px 28px rgba(30, 28, 24, 0.09);
  --radius-lg: 18px;
  --radius-md: 13px;
  --radius-sm: 10px;
}

* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  background: var(--bg);
  color: var(--ink);
  -webkit-font-smoothing: antialiased;
  padding-bottom: 24px;
}

/* Header */
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 13px 20px;
  background: rgba(246, 243, 237, 0.94);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid rgba(228, 221, 209, 0.7);
}
.topbar .brand { display: flex; align-items: center; gap: 10px; }
.topbar h1 {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.32rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  display: flex;
  align-items: center;
  gap: 8px;
}
.badge {
  background: #ece8df;
  color: #5c564e;
  font-family: system-ui, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 999px;
}
.topbar-actions { display: flex; align-items: center; gap: 6px; }
.icon-btn {
  border: none;
  background: transparent;
  color: var(--ink);
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s ease;
}
.icon-btn:hover { background: var(--soft-pill); }

.tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.tab {
  border: 1px solid var(--border);
  background: var(--paper);
  color: var(--ink);
  padding: 8px 14px;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.86rem;
  transition: all 0.15s ease;
}
.tab:hover { background: var(--accent-soft); border-color: var(--accent); }
.tab.active { background: var(--accent); color: #fff; border-color: var(--accent); }

.bottom-nav { display: none; }

.container {
  max-width: 1180px;
  margin: 14px auto 48px;
  padding: 0 18px;
}
.panel { display: none; }
.panel.active { display: block; }

.panel-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}
.panel-header h2, .panel-header h3 {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.32rem;
}
.muted-label { margin: 2px 0 0; font-size: 0.84rem; color: var(--muted); }
.actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

/* Barre de régimes sur 1 ligne (scroll horizontal fluide sur mobile) */
.diet-bar {
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  gap: 8px;
  margin-bottom: 14px;
  padding-bottom: 2px;
}
.diet-bar::-webkit-scrollbar { display: none; }
.diet-btn {
  flex: 0 0 auto;
  border: 1px solid var(--border);
  background: var(--paper);
  color: var(--ink);
  padding: 7px 14px;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.84rem;
  transition: all 0.15s ease;
}
.diet-btn:hover { background: var(--accent-soft); }
.diet-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); }

/* Section Collections */
.collections-section {
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  padding: 12px 0;
  margin-bottom: 14px;
}
.section-label {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 8px;
  letter-spacing: 0.01em;
}
.collections-bar {
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  gap: 8px;
  align-items: center;
}
.collections-bar::-webkit-scrollbar { display: none; }
.col-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--border);
  background: var(--soft-pill);
  color: var(--ink);
  padding: 6px 13px;
  border-radius: 999px;
  font-weight: 600;
  font-size: 0.83rem;
  cursor: pointer;
  transition: all 0.15s ease;
}
.col-pill.active {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
}
.col-pill.col-add {
  background: transparent;
  border: 1.5px dashed #c8bfb0;
  color: #4f4942;
}
.col-pill.col-add:hover { border-color: var(--accent); color: var(--accent); }
.col-pill-actions { display: inline-flex; gap: 3px; }
.col-mini-btn {
  border: none;
  background: rgba(0, 0, 0, 0.08);
  color: inherit;
  border-radius: 999px;
  width: 20px;
  height: 20px;
  font-size: 0.72rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* Recherche catalogue */
.catalog-search-wrap { margin-bottom: 12px; }
.catalog-search-wrap.hidden { display: none; }
.catalog-search-wrap input {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--paper);
  font-size: 0.92rem;
  color: var(--ink);
}

/* En-tête Catalogue compact */
.catalog-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 14px;
}
.catalog-title-block h2 { margin: 0; font-size: 1.28rem; }
.catalog-actions {
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  gap: 7px;
  max-width: 100%;
}
.catalog-actions::-webkit-scrollbar { display: none; }

/* Boutons */
.btn {
  border: 1px solid var(--border);
  background: var(--paper);
  color: var(--ink);
  padding: 8px 14px;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.85rem;
  transition: all 0.15s ease;
  white-space: nowrap;
}
.btn:hover { background: var(--accent-soft); border-color: #c5d4ca; }
.btn.btn-soft { background: var(--soft-pill); border-color: transparent; }
.btn.btn-compact { padding: 7px 13px; font-size: 0.82rem; }
.btn.primary {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
}
.btn.primary:hover { background: var(--accent-hover); }
.btn-lg { padding: 12px 20px; font-size: 0.95rem; }

.welcome-card {
  background: var(--paper);
  border: 1px solid var(--border);
  border-left: 5px solid var(--accent);
  border-radius: var(--radius-lg);
  padding: 20px 22px;
  margin-bottom: 16px;
  box-shadow: var(--shadow-sm);
}
.welcome-card h2 { margin: 0 0 6px; font-family: Georgia, serif; font-size: 1.3rem; }
.welcome-card p { margin: 0; color: var(--muted); line-height: 1.5; }

.home-cta {
  margin-top: 20px;
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 16px 18px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  box-shadow: var(--shadow-sm);
}
.home-cta .diet-bar { margin-bottom: 0; }

.selection-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  background: var(--accent-soft);
  border: 1px solid var(--accent);
  border-radius: var(--radius-md);
  padding: 10px 14px;
  margin-bottom: 14px;
  font-weight: 600;
}
.selection-bar.hidden { display: none; }

/* Grille catalogue */
.catalog-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 18px;
}
.recipe-card {
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-sm);
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.recipe-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
.recipe-card.selected { outline: 2.5px solid var(--accent); }

.recipe-img-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: #ece7de;
}
.recipe-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Pilule + Collection en haut à gauche comme la maquette */
.recipe-col-btn {
  position: absolute;
  top: 10px;
  left: 10px;
  border: none;
  border-radius: 999px;
  padding: 5px 11px;
  background: rgba(255, 253, 249, 0.9);
  color: var(--ink);
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
  z-index: 2;
  backdrop-filter: blur(6px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}
.recipe-col-btn:hover { background: var(--accent); color: #fff; }

.recipe-select-check {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 22px;
  height: 22px;
  accent-color: var(--accent);
  cursor: pointer;
  z-index: 3;
}

.recipe-card-body {
  padding: 14px 16px 15px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.recipe-card-body h3 {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.08rem;
  line-height: 1.3;
  color: var(--ink);
}
.recipe-meta-line {
  margin: 0;
  font-size: 0.83rem;
  color: var(--muted);
  display: flex;
  align-items: center;
  gap: 6px;
}
.recipe-footer-row {
  margin-top: 6px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.protein-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 0.77rem;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 999px;
}
.card-actions-inline {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.card-icon-btn {
  border: none;
  background: transparent;
  color: var(--muted);
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 0.95rem;
  transition: background 0.15s ease, color 0.15s ease;
}
.card-icon-btn:hover { background: var(--soft-pill); color: var(--ink); }
.card-icon-btn.danger:hover { background: #fee2e2; color: #b91c1c; }

/* Semaine 3 jours */
.week-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(295px, 1fr));
  gap: 16px;
}
.day-card {
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: var(--shadow-sm);
}
.day-card h3 {
  margin: 0;
  font-family: Georgia, serif;
  font-size: 1.08rem;
  border-bottom: 1px solid var(--border);
  padding-bottom: 8px;
}
.slot-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 10px;
  background: #fcfaf6;
  display: flex;
  align-items: center;
  gap: 12px;
}
.slot-thumb {
  width: 68px;
  height: 68px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
  background: #ece7de;
  border: 1px solid var(--border);
  cursor: pointer;
}
.slot-info { flex: 1; min-width: 0; }
.slot-meta { font-size: 0.72rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; }
.slot-title { font-weight: 700; cursor: pointer; margin-top: 2px; line-height: 1.3; }
.slot-title:hover { text-decoration: underline; }
.slot-time { font-size: 0.78rem; color: var(--muted); margin-top: 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.refresh-btn {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 10px;
  width: 36px;
  height: 36px;
  cursor: pointer;
  font-size: 1.05rem;
  flex-shrink: 0;
}
.refresh-btn:hover { background: var(--accent-soft); }

/* Courses */
.shopping-list {
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 10px 16px;
  box-shadow: var(--shadow-sm);
}
.shopping-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 8px;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  border-radius: 8px;
}
.shopping-item:last-child { border-bottom: none; }
.shopping-left { display: flex; align-items: center; gap: 10px; }
.shopping-check { width: 18px; height: 18px; accent-color: var(--accent); cursor: pointer; }
.shopping-dose { font-weight: 700; color: var(--accent); }
.shopping-sources { font-size: 0.8rem; color: var(--muted); text-align: right; }
.shopping-item.checked { opacity: 0.5; }
.shopping-item.checked .shopping-label { text-decoration: line-through; }

/* Exclusions */
.exclusion-box {
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  box-shadow: var(--shadow-sm);
}
.autocomplete-wrap { position: relative; flex: 1 1 280px; }
.autocomplete-wrap input {
  width: 100%;
  padding: 10px 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 0.95rem;
  background: #fff;
}
.autocomplete-list {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  margin-top: 4px;
  max-height: 260px;
  overflow-y: auto;
  z-index: 20;
  box-shadow: var(--shadow-md);
}
.autocomplete-list.hidden { display: none; }
.autocomplete-item { padding: 9px 12px; cursor: pointer; display: flex; justify-content: space-between; }
.autocomplete-item:hover { background: var(--accent-soft); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.chip {
  background: var(--warn-bg);
  color: var(--warn);
  border: 1px solid #f0c9b5;
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 0.85rem;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.chip button { border: none; background: none; cursor: pointer; font-weight: 700; color: inherit; }

/* Modales */
.modal { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 16px; }
.modal.hidden { display: none; }
.modal-backdrop { position: fixed; inset: 0; background: rgba(20, 18, 15, 0.54); backdrop-filter: blur(3px); }
.modal-card {
  position: relative;
  z-index: 2;
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  max-width: 720px;
  width: 100%;
  max-height: 90vh;
  overflow-y: auto;
  padding: 24px;
  box-shadow: var(--shadow-md);
}
.modal-close {
  position: sticky;
  float: right;
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 9px;
  width: 34px;
  height: 34px;
  cursor: pointer;
}

.sheet-header { display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; border-bottom: 2px solid var(--ink); padding-bottom: 16px; }
.sheet-level { display: inline-block; background: #3b2f26; color: #fff; font-size: 0.72rem; letter-spacing: 0.12em; padding: 4px 10px; text-transform: uppercase; }
.sheet-title { font-family: Georgia, serif; font-size: 1.85rem; margin: 10px 0 0; }
.sheet-img { width: 100%; height: 180px; object-fit: cover; border: 1px solid var(--ink); border-radius: 8px; }
.sheet-times { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); text-align: center; border-bottom: 2px solid var(--ink); padding: 12px 0; gap: 8px; }
.sheet-times strong { display: block; font-size: 0.72rem; letter-spacing: 0.08em; color: var(--muted); }
.sheet-section { border-bottom: 1px solid var(--ink); padding: 14px 0; }
.sheet-section:last-child { border-bottom: none; }
.sheet-section h4 { font-family: Georgia, serif; letter-spacing: 0.12em; margin: 0 0 10px; text-transform: uppercase; }
.sheet-ing-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 6px 16px; }
.sheet-footer { text-align: center; font-family: Georgia, serif; letter-spacing: 0.18em; margin-top: 14px; font-weight: 700; }

.form-grid { display: flex; flex-direction: column; gap: 12px; }
.form-grid label { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 0.9rem; }
.form-grid input, .form-grid textarea { padding: 9px 11px; border: 1px solid var(--border); border-radius: var(--radius-sm); font-family: inherit; background: #fff; }
.row-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
.row-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.time-group { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 8px 10px; margin: 0; }
.time-group legend { font-size: 0.85rem; font-weight: 600; padding: 0 4px; }
.time-pair { display: flex; align-items: center; gap: 4px; }
.time-pair input { width: 58px; padding: 6px; text-align: center; }
.time-pair span { font-size: 0.82rem; color: var(--muted); font-weight: 600; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }

.delete-modal-card { max-width: 420px; text-align: center; }
.delete-modal-actions { display: flex; justify-content: center; gap: 12px; margin-top: 20px; }
.btn-danger { background: #b91c1c; color: #fff; border-color: #b91c1c; }
.btn-danger:hover { background: #991b1b; }

.crop-section { border: 1px solid var(--border); border-radius: var(--radius-md); padding: 12px; background: #fcfaf6; display: flex; flex-direction: column; gap: 10px; }
.cropper-box { width: 100%; display: flex; justify-content: center; background: #e9e4dc; border-radius: 8px; overflow: hidden; border: 1px solid var(--border); }
#edit-crop-canvas { width: 100%; max-width: 480px; height: auto; aspect-ratio: 480 / 288; cursor: grab; display: block; touch-action: none; }
.cropper-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.zoom-label { display: flex; flex-direction: row !important; align-items: center; gap: 8px; flex: 1 1 160px; }
.zoom-label input[type="range"] { flex: 1; padding: 0; border: none; }

.assign-list { display: flex; flex-direction: column; gap: 8px; max-height: 220px; overflow-y: auto; }
.assign-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: #fcfaf6; cursor: pointer; }
.assign-new-row { display: flex; gap: 8px; margin-top: 10px; }
.assign-new-row input { flex: 1; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; }
.import-preview-list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; margin-top: 10px; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: #fcfaf6; }

.share-warning {
  background: var(--warn-bg);
  color: var(--warn);
  border: 1px solid #f0c9b5;
  border-radius: 8px;
  padding: 9px 12px;
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1.4;
}
.share-warning.hidden { display: none; }

@media (max-width: 680px) {
  body { padding-bottom: 84px; }
  .topbar { padding: 12px 14px; }
  .topbar h1 { font-size: 1.2rem; }
  .topbar .tabs { display: none; }
  .container { padding: 0 14px; }

  .bottom-nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 45;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    background: rgba(255, 253, 249, 0.96);
    backdrop-filter: blur(14px);
    border-top: 1px solid var(--border);
    box-shadow: 0 -4px 18px rgba(30, 28, 24, 0.06);
    padding: 7px 6px calc(7px + env(safe-area-inset-bottom));
  }
  .bottom-tab {
    border: none;
    background: transparent;
    color: var(--muted);
    font-weight: 600;
    font-size: 0.7rem;
    padding: 4px 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    position: relative;
  }
  .bottom-tab.active {
    color: var(--accent);
    font-weight: 700;
  }
  .bottom-tab.active::after {
    content: "";
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--accent);
    margin-top: 1px;
  }
  .nav-icon-wrap { position: relative; display: inline-flex; }
  .nav-badge {
    position: absolute;
    top: -4px;
    right: -8px;
    background: var(--accent);
    color: #fff;
    font-size: 0.62rem;
    font-weight: 700;
    min-width: 16px;
    height: 16px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
  }
  .nav-badge.hidden { display: none; }

  .sheet-header { grid-template-columns: 1fr; }
  .catalog-grid { grid-template-columns: 1fr; }
}


/* --- V9.7 Fixes & Mockup Polish (Accueil & Exclusions) --- */
.welcome-card {
  border-left: 4px solid var(--accent);
  border-radius: 16px;
  padding: 18px 18px 18px 16px;
}
.welcome-card-inner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.welcome-text { flex: 1; min-width: 0; }
.welcome-card h2 {
  font-size: 1.24rem;
  line-height: 1.25;
  margin-bottom: 8px;
}
.welcome-card p {
  font-size: 0.9rem;
  line-height: 1.48;
}
.welcome-illus {
  flex-shrink: 0;
  opacity: 0.9;
  margin-top: 2px;
}

.exclusion-header {
  display: flex;
  flex-wrap: nowrap;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.exclusion-header h3 {
  font-size: 1.15rem;
}
.count-pill {
  background: var(--soft-pill);
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  white-space: nowrap;
}

.exclusion-box {
  background: transparent;
  border: none;
  box-shadow: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
}
.autocomplete-wrap {
  position: relative;
  width: 100%;
  flex: none;
}
.input-search-icon {
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted);
  pointer-events: none;
}
.autocomplete-wrap input {
  width: 100%;
  padding: 11px 14px 11px 38px;
  border: 1px solid var(--border);
  border-radius: 12px;
  font-size: 0.9rem;
  background: var(--paper);
  color: var(--ink);
  box-shadow: var(--shadow-sm);
}
.exclusion-btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.btn-soft-outline {
  background: var(--paper);
  border: 1px solid var(--border);
  color: var(--ink);
}

/* Quick exclusion chips */
.quick-exclusions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.quick-chip {
  border: 1px solid var(--border);
  background: var(--soft-pill);
  color: var(--ink);
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}
.quick-chip:hover {
  background: var(--accent-soft);
  border-color: var(--accent);
}
.quick-chip.active {
  background: var(--warn-bg);
  color: var(--warn);
  border-color: #e6b89c;
}
.quick-chip-add {
  background: transparent;
  border: 1.5px dashed #c8bfb0;
  color: var(--muted);
}

.chips:empty { display: none; }

/* Home CTA card — clean full-width button, zero overflow */
.home-cta {
  margin-top: 18px;
  background: transparent;
  border: none;
  border-top: 1px solid var(--border);
  border-radius: 0;
  box-shadow: none;
  padding: 16px 0 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}
.home-section-title {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.12rem;
  color: var(--ink);
}
.home-cta .diet-bar {
  margin-bottom: 4px;
  width: 100%;
}
.btn-full {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 13px 16px;
  font-size: 0.92rem;
  white-space: normal;
  text-align: center;
  box-sizing: border-box;
}


/* --- V9.8 Desktop Faux-Phone Frame (PC locked to mobile preview) --- */
.device-shell-outer {
  width: 100%;
  min-height: 100dvh;
}
.device-frame {
  width: 100%;
  min-height: 100dvh;
  position: relative;
}
.device-screen {
  width: 100%;
  min-height: 100dvh;
  position: relative;
}
.device-island,
.device-home-bar {
  display: none;
}

@media (min-width: 681px) {
  body.desktop-phone-mode {
    background: #ebe6dd;
    padding: 24px 16px;
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .device-shell-outer {
    min-height: auto;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .device-frame {
    width: 430px;
    max-width: calc(100vw - 32px);
    height: min(880px, calc(100dvh - 48px));
    min-height: 640px;
    background: #1a1917;
    border-radius: 50px;
    padding: 13px;
    box-shadow:
      0 28px 70px rgba(24, 21, 17, 0.26),
      0 0 0 2px #3b3833,
      inset 0 0 0 2px #0d0c0b;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  /* Dynamic Island */
  .device-island {
    display: block;
    position: absolute;
    top: 23px;
    left: 50%;
    transform: translateX(-50%);
    width: 112px;
    height: 28px;
    background: #0e0d0c;
    border-radius: 999px;
    z-index: 80;
    pointer-events: none;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  }
  .device-island::after {
    content: "";
    position: absolute;
    right: 10px;
    top: 50%;
    transform: translateY(-50%);
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #2b4560, #0c131c 70%);
  }

  .device-screen {
    flex: 1;
    min-height: 0;
    background: var(--bg);
    border-radius: 38px;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: thin;
    position: relative;
    display: flex;
    flex-direction: column;
  }

  /* Lock header, tabs, container & bottom-nav to mobile layout inside the phone */
  .device-screen .topbar {
    position: sticky;
    top: 0;
    padding: 52px 16px 12px;
    z-index: 30;
  }
  .device-screen .topbar h1 {
    font-size: 1.2rem;
  }
  .device-screen .topbar .tabs {
    display: none;
  }

  .device-screen .container {
    flex: 1 0 auto;
    width: 100%;
    max-width: none;
    margin: 12px 0 0;
    padding: 0 14px 86px;
  }

  .device-screen .catalog-grid {
    grid-template-columns: 1fr;
  }
  .device-screen .week-grid {
    grid-template-columns: 1fr;
  }
  .device-screen .sheet-header {
    grid-template-columns: 1fr;
  }

  .device-screen .bottom-nav {
    position: sticky;
    bottom: 0;
    left: 0;
    right: 0;
    margin-top: auto;
    z-index: 45;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    background: rgba(255, 253, 249, 0.96);
    backdrop-filter: blur(14px);
    border-top: 1px solid var(--border);
    box-shadow: 0 -4px 18px rgba(30, 28, 24, 0.06);
    padding: 7px 8px 18px;
  }
  .device-screen .bottom-tab {
    border: none;
    background: transparent;
    color: var(--muted);
    font-weight: 600;
    font-size: 0.7rem;
    padding: 4px 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    position: relative;
  }
  .device-screen .bottom-tab.active {
    color: var(--accent);
    font-weight: 700;
  }
  .device-screen .bottom-tab.active::after {
    content: "";
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--accent);
    margin-top: 1px;
  }
  .device-screen .nav-icon-wrap { position: relative; display: inline-flex; }
  .device-screen .nav-badge {
    position: absolute;
    top: -4px;
    right: -8px;
    background: var(--accent);
    color: #fff;
    font-size: 0.62rem;
    font-weight: 700;
    min-width: 16px;
    height: 16px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
  }
  .device-screen .nav-badge.hidden { display: none; }

  /* Modals stay inside the phone viewport on desktop */
  .device-screen .modal {
    position: absolute;
    inset: 0;
    border-radius: 38px;
    overflow: hidden;
  }
  .device-screen .modal-backdrop {
    position: absolute;
    inset: 0;
  }

  .device-home-bar {
    display: block;
    position: absolute;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    width: 120px;
    height: 4px;
    border-radius: 999px;
    background: rgba(30, 28, 24, 0.25);
    z-index: 80;
    pointer-events: none;
  }
}


/* --- V9.9 Fix: Clip rounded screen corners cleanly & hide scrollbar --- */
@media (min-width: 681px) {
  .device-frame {
    isolation: isolate;
  }

  .device-screen {
    border-radius: 38px;
    overflow-y: auto;
    overflow-x: hidden;
    clip-path: inset(0 round 38px);
    -webkit-mask-image: -webkit-radial-gradient(white, black);
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .device-screen::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }

  .device-screen .topbar {
    border-top-left-radius: 38px;
    border-top-right-radius: 38px;
    overflow: hidden;
  }

  .device-screen .bottom-nav {
    border-bottom-left-radius: 38px;
    border-bottom-right-radius: 38px;
    overflow: hidden;
  }
}


/* --- V10.0 Fix: Lock topbar & bottom-nav outside scroll area on desktop phone frame --- */
@media (min-width: 681px) {
  .device-screen {
    display: flex;
    flex-direction: column;
    overflow: hidden; /* The screen itself no longer scrolls! */
    height: 100%;
    min-height: 0;
  }

  .device-screen .topbar {
    position: relative;
    top: auto;
    flex: 0 0 auto;
    width: 100%;
    border-top-left-radius: 38px;
    border-top-right-radius: 38px;
    z-index: 30;
  }

  .device-screen .container {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: none;
    -ms-overflow-style: none;
    width: 100%;
    max-width: none;
    margin: 0;
    padding: 14px 14px 24px;
  }

  .device-screen .container::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }

  .device-screen .bottom-nav {
    position: relative;
    bottom: auto;
    left: auto;
    right: auto;
    margin-top: 0;
    flex: 0 0 auto;
    width: 100%;
    border-bottom-left-radius: 38px;
    border-bottom-right-radius: 38px;
    z-index: 45;
  }
}


/* --- V10.1 Fixes: Dedicated Collections tab, no clipped buttons, Public/Private badge --- */
.catalog-actions {
  flex-wrap: wrap !important;
  overflow-x: visible !important;
  gap: 8px;
}

.form-grid select {
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-family: inherit;
  background: #fff;
  color: var(--ink);
}

.collections-page-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.collection-row-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.collection-row-card:hover {
  transform: translateY(-1px);
  border-color: var(--accent);
}
.collection-row-card.active {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.collection-row-info {
  flex: 1;
  min-width: 0;
}
.collection-row-info h3 {
  margin: 0;
  font-family: Georgia, serif;
  font-size: 1.05rem;
}
.collection-row-info p {
  margin: 2px 0 0;
  font-size: 0.82rem;
  color: var(--muted);
}
.collection-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.visibility-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.74rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
}
.visibility-badge.private {
  background: #fef3c7;
  color: #92400e;
}

.bottom-nav,
.device-screen .bottom-nav {
  grid-template-columns: repeat(5, 1fr) !important;
}
.device-screen .bottom-tab {
  font-size: 0.63rem !important;
}


/* --- V10.2: Auth button state & hidden helper --- */
.hidden { display: none !important; }
#btn-header-auth.logged-in {
  background: var(--accent-soft);
  color: var(--accent);
}

/* --- V10.3: Auth Gate (écran Connexion / Inscription au démarrage) & Bottom Nav Fix --- */
.auth-gate {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: var(--bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px 18px;
}
.auth-gate.hidden {
  display: none !important;
}
.device-screen .auth-gate {
  position: absolute;
  inset: 0;
  border-radius: 38px;
  z-index: 70;
}
.auth-gate-card {
  width: 100%;
  max-width: 360px;
  background: var(--paper);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 24px 20px;
  box-shadow: var(--shadow-md);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.auth-gate-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.auth-gate-brand h1 {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.45rem;
  color: var(--ink);
}
.auth-gate-sub {
  margin: 0;
  text-align: center;
  font-size: 0.86rem;
  color: var(--muted);
  line-height: 1.45;
}
.auth-gate-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--soft-pill);
  border-radius: 999px;
  padding: 3px;
  gap: 3px;
}
.auth-gate-tab {
  border: none;
  background: transparent;
  color: var(--muted);
  font-weight: 600;
  font-size: 0.84rem;
  padding: 8px 10px;
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.auth-gate-tab.active {
  background: var(--paper);
  color: var(--accent);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}
.auth-gate-skip {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 0.82rem;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
  padding: 4px 0 0;
  text-align: center;
}
.auth-gate-skip:hover {
  color: var(--accent);
}

/* Keep bottom-nav cleanly locked inside .device-screen on desktop */
@media (min-width: 681px) {
  .device-screen .bottom-nav {
    display: grid !important;
    grid-template-columns: repeat(5, 1fr) !important;
    position: relative !important;
    bottom: auto !important;
    left: auto !important;
    right: auto !important;
    flex: 0 0 auto !important;
    width: 100% !important;
    background: rgba(255, 253, 249, 0.98) !important;
    border-top: 1px solid var(--border) !important;
    border-bottom-left-radius: 38px !important;
    border-bottom-right-radius: 38px !important;
    z-index: 45 !important;
  }
}


/* =====================================================================
   CONCEPT 1C — GOURMAND & MARCHÉ (Terracotta, Ocre, Basilic & Lin)
   + Logo OMQ & Titre Tricolore "On mange quoi ?"
   ===================================================================== */
:root {
  --bg: #faf5ec;
  --paper: #fffdf9;
  --soft-pill: #f3e9d8;
  --ink: #241f1a;
  --muted: #6f6457;
  --accent: #c85a32;        /* Terracotta / Corail chaud */
  --accent-hover: #a84824;
  --accent-soft: #faeae2;
  --ochre: #e09f3e;         /* Orange ocre */
  --basil: #2c4c3b;         /* Vert basilic profond */
  --border: #e9decb;
  --warn: #b84426;
  --warn-bg: #fff0e8;
  --shadow-sm: 0 3px 14px rgba(105, 62, 32, 0.06);
  --shadow-md: 0 12px 28px rgba(105, 62, 32, 0.11);
}

body {
  background: var(--bg);
  color: var(--ink);
}

/* Bannière Logo OMQ (bulle en haut) */
.omq-logo-banner {
  display: flex;
  justify-content: center;
  padding: 12px 16px 2px;
  background: var(--bg);
}
.omq-logo-card {
  position: relative;
  background: #fffdf9;
  border: 1.5px solid #ede2cf;
  border-radius: 20px;
  padding: 10px 26px 8px;
  box-shadow: 0 6px 18px rgba(105, 62, 32, 0.08);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.omq-logo-card::after {
  content: "";
  position: absolute;
  bottom: -8px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
  width: 14px;
  height: 14px;
  background: #fffdf9;
  border-right: 1.5px solid #ede2cf;
  border-bottom: 1.5px solid #ede2cf;
}
.omq-logo-img {
  height: 52px;
  width: auto;
  display: block;
}
.auth-gate-logo {
  display: flex;
  justify-content: center;
  margin-bottom: 8px;
}
.omq-logo-img-sm {
  height: 46px;
  width: auto;
}

/* Topbar & Titre Tricolore "On mange quoi ?" */
.topbar {
  background: rgba(250, 245, 236, 0.96);
  border-bottom: 1px solid #e7dac3;
  padding: 12px 18px;
}
.brand-tricolor {
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.28rem !important;
  font-weight: 700;
  letter-spacing: -0.02em;
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  flex-wrap: nowrap;
}
.brand-word-1 { color: var(--accent); }   /* Corail / Terracotta */
.brand-word-2 { color: var(--ochre); }    /* Orange / Ocre */
.brand-word-3 { color: var(--basil); }    /* Vert basilic */

.badge {
  background: #f0e6d6;
  color: #6b5e4f;
  font-size: 0.66rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  vertical-align: middle;
}

/* Carte de bienvenue chaleureuse (style 1C Gourmand) */
.hero, .welcome-card, .card {
  border-color: var(--border);
  background: var(--paper);
  box-shadow: var(--shadow-sm);
}
.hero {
  border-left: 4px solid var(--basil) !important;
  border-radius: 18px;
}

/* Boutons & Pastilles */
.btn.primary,
button[type="submit"].primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fffdf9;
  box-shadow: 0 6px 16px rgba(200, 90, 50, 0.25);
  border-radius: 999px;
}
.btn.primary:hover,
button[type="submit"].primary:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}
.btn.dark,
.btn-add-base {
  background: var(--basil);
  border-color: var(--basil);
  color: #fffdf9;
}

.chip, .pill, .quick-chip {
  background: #f5eee2;
  border: 1px solid #e6d8c3;
  color: #3a3127;
  border-radius: 999px;
  transition: all 0.16s ease;
}
.chip:hover, .pill:hover, .quick-chip:hover {
  background: #efe2cf;
  border-color: var(--ochre);
}
.chip.active, .pill.active, .diet-btn.active {
  background: var(--basil);
  border-color: var(--basil);
  color: #fffdf9;
}

/* Barre de navigation basse */
.bottom-nav {
  background: rgba(255, 253, 249, 0.98);
  border-top: 1px solid var(--border);
}
.bottom-nav-btn.active,
.bottom-nav .nav-item.active {
  color: var(--accent);
}
.bottom-nav-btn.active::after {
  background: var(--accent);
}
.nav-badge, .cart-badge {
  background: var(--accent) !important;
  color: #fff !important;
}


/* ===== EXACT MOCKUP OVERRIDES (OPTION 2 — QUEUE MANCHE DE POÊLE) ===== */
.omq-logo-card {
  background: #fdfcf7 !important;
  border-radius: 22px !important;
  padding: 6px 14px !important;
  box-shadow: 0 6px 20px rgba(45, 74, 58, 0.08) !important;
  position: relative;
}
.omq-logo-img {
  display: block;
  width: 210px !important;
  max-width: 100%;
  height: auto !important;
  object-fit: contain;
  border-radius: 12px;
}
.omq-logo-img-sm {
  display: block;
  width: 150px !important;
  max-width: 100%;
  height: auto !important;
  object-fit: contain;
  border-radius: 10px;
  margin: 0 auto;
}

/* Keep topbar on a single crisp horizontal line */
.topbar {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  justify-content: space-between !important;
  flex-wrap: nowrap !important;
  gap: 8px !important;
  padding: 10px 14px !important;
}
.topbar .brand {
  min-width: 0;
  flex: 1 1 auto;
}
.brand-tricolor {
  font-size: 1.32rem !important;
  line-height: 1.15 !important;
  white-space: nowrap !important;
  display: flex !important;
  align-items: center !important;
  gap: 5px !important;
  margin: 0 !important;
}
.topbar-actions {
  display: flex !important;
  align-items: center !important;
  gap: 4px !important;
  flex-shrink: 0 !important;
}
.topbar-actions .icon-btn {
  width: 34px !important;
  height: 34px !important;
  padding: 0 !important;
}

/* Dark forest green "+ Ajouter à la base" button matching the mockup */
#btn-add-ingredient-db {
  background: #2d4a3a !important;
  border-color: #2d4a3a !important;
  color: #ffffff !important;
  border-radius: 999px !important;
}
#btn-add-ingredient-db:hover {
  background: #233a2d !important;
}
#btn-add-exclusion {
  border-radius: 999px !important;
}

/* Warm soft pill chips with icons */
.quick-exclusions {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 8px !important;
}
.quick-chip {
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  background: #f5efe4 !important;
  border: 1px solid #e5dac8 !important;
  color: #2c2621 !important;
  border-radius: 999px !important;
  padding: 7px 12px !important;
  font-size: 0.86rem !important;
  font-weight: 500 !important;
}
.quick-chip-add {
  background: #ffffff !important;
  border: 1px dashed #c8bcae !important;
}

/* 4 diet pills fitting cleanly on one row */
#home-diet-bar {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 6px !important;
  overflow: visible !important;
}
#home-diet-bar .diet-btn {
  padding: 8px 4px !important;
  font-size: 0.78rem !important;
  text-align: center !important;
  white-space: nowrap !important;
  border-radius: 999px !important;
}
#home-diet-bar .diet-btn.active {
  background: #2d4a3a !important;
  border-color: #2d4a3a !important;
  color: #ffffff !important;
}

/* Main CTA terracotta pill */
#btn-validate-home {
  background: #c85a32 !important;
  border-color: #c85a32 !important;
  border-radius: 999px !important;
  margin-top: 12px !important;
}


/* === Anti-zoom lock (except crop canvas) === */
html, body {
  touch-action: manipulation;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
  overscroll-behavior: none;
}

button, a, input, select, textarea, label, [role="button"] {
  touch-action: manipulation;
}

input, select, textarea {
  font-size: max(16px, 1em);
}

#edit-crop-canvas {
  touch-action: none !important;
}

/* === Breathing & Anti-Overlap Polish (v10.4-v3) === */
.omq-logo-banner {
  padding: 14px 16px 6px !important;
}

.omq-logo-card {
  padding: 8px 20px !important;
  border-radius: 18px !important;
  box-shadow: 0 4px 14px rgba(45, 74, 58, 0.07) !important;
}

.omq-logo-card::after {
  display: none !important;
}

.omq-logo-img {
  width: 176px !important;
  max-width: 62vw !important;
  height: auto !important;
}

.diet-bar {
  display: flex !important;
  flex-wrap: nowrap !important;
  overflow-x: auto !important;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  gap: 10px !important;
  margin: 10px 0 14px !important;
  padding: 2px 4px 6px !important;
  mask-image: linear-gradient(to right, #000 90%, transparent 100%);
  -webkit-mask-image: linear-gradient(to right, #000 90%, transparent 100%);
}

.diet-bar::-webkit-scrollbar {
  display: none;
}

.diet-btn {
  flex: 0 0 auto !important;
  padding: 8px 16px !important;
  font-size: 0.84rem !important;
  line-height: 1.2 !important;
  white-space: nowrap !important;
  border-radius: 999px !important;
}

.collections-bar {
  display: flex !important;
  flex-wrap: nowrap !important;
  overflow-x: auto !important;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  gap: 10px !important;
  margin: 0 0 16px !important;
  padding: 2px 4px 6px !important;
}

.collections-bar::-webkit-scrollbar {
  display: none;
}

.collections-bar .pill,
.collections-bar .btn {
  flex: 0 0 auto !important;
  padding: 7px 14px !important;
  font-size: 0.82rem !important;
  white-space: nowrap !important;
}

.catalog-header {
  display: flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 12px 14px !important;
  margin: 6px 0 16px !important;
}

.catalog-title-block {
  min-width: 0;
  flex: 1 1 180px;
}

.catalog-title-block h2 {
  margin: 0 0 4px !important;
  line-height: 1.2 !important;
}

.catalog-actions {
  display: flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 10px !important;
  overflow-x: visible !important;
}

.catalog-actions .btn {
  padding: 8px 15px !important;
  font-size: 0.84rem !important;
}

.chips {
  gap: 10px !important;
  margin-top: 12px !important;
  margin-bottom: 14px !important;
}


/* Bouton Synchroniser le catalogue en ligne */
.catalog-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}
.btn-sync-catalog {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--paper);
  color: var(--ink);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
  white-space: nowrap;
}
.btn-sync-catalog:hover:not(:disabled) {
  background: var(--accent-soft);
  border-color: #c5d4ca;
}
.btn-sync-catalog:disabled {
  opacity: 0.7;
  cursor: wait;
}
.btn-sync-catalog.is-syncing .sync-icon {
  animation: omq-spin 0.9s linear infinite;
}
@keyframes omq-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}


/* === v10.4-fix: Centrage fiche recette & Liste de courses groupée par recette === */
.recipe-sheet,
#recipe-sheet-content {
  text-align: center;
}
.recipe-sheet .sheet-header {
  grid-template-columns: 1fr !important;
  justify-items: center;
  text-align: center;
}
.recipe-sheet .sheet-img {
  max-width: 360px;
  margin: 0 auto;
}
.recipe-sheet .sheet-section {
  max-width: 560px;
  margin-inline: auto;
  text-align: center;
}
.recipe-sheet .sheet-ing-grid {
  display: flex !important;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin: 0 auto;
  text-align: center;
}
.recipe-sheet .sheet-ing-item {
  width: fit-content;
  max-width: 100%;
  text-align: center;
}
.recipe-sheet .sheet-section ol {
  display: inline-block;
  text-align: left;
  margin: 0 auto;
  padding-left: 1.4rem;
}

.shopping-recipe-group {
  border-bottom: 2px solid var(--border);
  padding: 12px 0;
}
.shopping-recipe-group:last-child {
  border-bottom: none;
}
.shopping-recipe-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 4px 6px 10px;
}
.shopping-recipe-title {
  font-family: Georgia, serif;
  font-weight: 700;
  font-size: 1rem;
  color: var(--ink);
}
.shopping-recipe-slots {
  font-size: 0.76rem;
  color: var(--muted);
}
.shopping-recipe-group.all-checked .shopping-recipe-title {
  text-decoration: line-through;
  opacity: 0.55;
}

/* Accordéon liste de courses par recette */
.shopping-accordion-toolbar {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding: 4px 0 10px;
  border-bottom: 1px solid var(--border);
}
.shopping-accordion-trigger {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  background: transparent;
  border: none;
  padding: 4px 2px;
  text-align: left;
  cursor: pointer;
  color: inherit;
}
.shopping-chevron {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--soft-pill);
  color: var(--accent);
  font-size: 0.9rem;
  flex-shrink: 0;
  transition: transform 0.18s ease;
}
.shopping-recipe-group.is-collapsed .shopping-chevron {
  transform: rotate(-90deg);
}
.shopping-header-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.shopping-recipe-items.hidden {
  display: none;
}
