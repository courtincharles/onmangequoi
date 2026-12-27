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

if (sb?.auth?.onAuthStateChange) {
  sb.auth.onAuthStateChange((event, session) => {
    currentUser = session?.user || null;
    if (typeof refreshAuthUI === "function") {
      Promise.resolve(refreshAuthUI()).catch(() => {});
    }
    if (event === "SIGNED_IN" && currentUser) {
      setTimeout(() => {
        if (typeof syncFromSupabase === "function") {
          syncFromSupabase({ forceRetry: true }).catch(() => {});
        }
      }, 50);
    }
  });
}


function resolveRecipeImageUrl(rawUrl) {
  const val = String(rawUrl || "").trim();
  if (!val) return "./assets/recipes/01.svg";
  if (val.startsWith("data:") || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("./")) {
    return val;
  }
  if (val.startsWith("/")) return "." + val;
  return "./" + val;
}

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
    image: resolveRecipeImageUrl(row.image_url || "assets/recipes/01.svg"),
    category: row.category || row.course || "plat",
    authorAvatar: row.author_avatar || row.avatar_url || "",
    authorName: row.author_name || "",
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

  if (!currentUser && sb?.auth?.getSession) {
    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) currentUser = data.session.user;
    } catch (_) {}
  }

  const isLoggedIn = Boolean(currentUser);
  if (authBtn) {
    authBtn.classList.toggle("logged-in", isLoggedIn);
    authBtn.classList.toggle("logged-out", !isLoggedIn);
    authBtn.dataset.authState = isLoggedIn ? "online" : "local";
    authBtn.title = isLoggedIn
      ? `Connecté au catalogue (${currentUser.email || "compte actif"})`
      : "Mode local (non connecté au catalogue)";
    authBtn.setAttribute("aria-label", authBtn.title);
  }

  if (outEl) outEl.classList.toggle("hidden", isLoggedIn);
  if (inEl) inEl.classList.toggle("hidden", !isLoggedIn);
  if (emailEl && isLoggedIn) emailEl.textContent = currentUser.email || "";
  const avatarPreview = document.getElementById("auth-avatar-preview");
  const avatarEmpty = document.getElementById("auth-avatar-empty");
  const curAvatar = getUserAvatarUrl(currentUser?.id);
  if (avatarPreview) {
    if (curAvatar) {
      avatarPreview.src = curAvatar;
      avatarPreview.classList.remove("hidden");
      if (avatarEmpty) avatarEmpty.classList.add("hidden");
    } else {
      avatarPreview.removeAttribute("src");
      avatarPreview.classList.add("hidden");
      if (avatarEmpty) avatarEmpty.classList.remove("hidden");
    }
  }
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
    await syncFromSupabase({ forceRetry: true });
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

let supabaseAuthBlocked = false;

async function syncFromSupabase(options = {}) {
  const { allowUnauth = false, forceRetry = false } = options;
  if (!sb) return;
  if (supabaseAuthBlocked && !forceRetry) return;
  try {
    const { data: sessionData } = await sb.auth.getSession();
    currentUser = sessionData?.session?.user || null;
    await refreshAuthUI();

    if (!currentUser && !allowUnauth) {
      return;
    }

    const { data, error } = await sb.from("recipes").select("*").order("created_at", { ascending: false });
    if (error) {
      if (error.status === 401 || /unauthorized|jwt|api key/i.test(error.message || "")) {
        supabaseAuthBlocked = true;
      }
      return;
    }
    if (!Array.isArray(data)) return;

    supabaseAuthBlocked = false;
    const remoteRecipes = data.map(row => {
      const mapped = mapDbRecipeToLocal(row);
      const localEdit = state.editedRecipes?.[mapped.id];
      const hasDbCategory = Boolean(row.category || row.course);
      if (!hasDbCategory && localEdit?.category) {
        return { ...mapped, category: localEdit.category };
      }
      if (localEdit && localEdit._categoryUpdatedAt && (!row.updated_at || localEdit._categoryUpdatedAt > Date.parse(row.updated_at))) {
        return { ...mapped, category: localEdit.category || mapped.category };
      }
      return mapped;
    }).filter(r => isVegetarianRecipe(r));
    const remoteIds = new Set(remoteRecipes.map(r => r.id));
    const localOnly = state.recipes.filter(r => !r.isRemote && !remoteIds.has(r.id)).map(r => {
      const localEdit = state.editedRecipes?.[r.id];
      return localEdit?.category ? { ...r, category: localEdit.category } : r;
    });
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
let sugarMode = "ajoutes"; // "ajoutes" | "low-sugar" | "strict"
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


// --- TABLE CACHÉE DE PROTÉINES (table_2_FR_France.pdf -> data/proteins.json) ---
let HIDDEN_PROTEIN_TABLE = [];
let HIDDEN_PROTEIN_INDEX = null;

function buildHiddenProteinIndex(entries) {
  const idx = [];
  for (const row of (entries || [])) {
    const p100 = Number(row.protein_per_100g);
    if (isNaN(p100)) continue;
    const names = [row.name, ...(Array.isArray(row.aliases) ? row.aliases : [])]
      .map(s => normalize(s))
      .filter(Boolean);
    for (const n of names) {
      idx.push({
        key: n,
        proteinPer100g: p100,
        portionG: row.portion_g ? Number(row.portion_g) : null,
        canonicalName: row.name
      });
    }
  }
  idx.sort((a, b) => b.key.length - a.key.length);
  return idx;
}

async function loadHiddenProteinTable() {
  try {
    const res = await fetch("data/proteins.json", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data) && data.length) {
      HIDDEN_PROTEIN_TABLE = data;
      HIDDEN_PROTEIN_INDEX = buildHiddenProteinIndex(data);
      if (typeof renderAll === "function") renderAll();
    }
  } catch (_) {}
}

function matchHiddenProtein(ingredientName) {
  if (!HIDDEN_PROTEIN_INDEX || !HIDDEN_PROTEIN_INDEX.length) return null;
  const norm = normalize(ingredientName).replace(/\b(bio|frais|fraiche|de france|en boite)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!norm) return null;
  // 1. Exact match
  for (const item of HIDDEN_PROTEIN_INDEX) {
    if (item.key === norm) return item;
  }
  // 2. Word-boundary match on longest alias
  for (const item of HIDDEN_PROTEIN_INDEX) {
    const escaped = item.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp("(^|\\s)" + escaped + "(\\s|$)");
    if (re.test(norm)) return item;
  }
  return null;
}

function getProteinPer100g(ingredientName) {
  const hidden = matchHiddenProtein(ingredientName);
  if (hidden) return hidden.proteinPer100g;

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
  let recognized = 0;
  const list = recipe.ingredients || [];
  for (const ing of list) {
    if (matchHiddenProtein(ing.name) || PROTEIN_PER_100G[normalize(ing.name)] !== undefined) {
      recognized++;
    }
  }
  return { total: totalRounded, perServing, servings, recognized, totalIngredients: list.length };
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


const GLUTEN_TERMS = [
  // Base & gluten explicite
  "gluten", "ble", "blé", "farine", "farine de ble", "farine de blé", "amidon de ble", "amidon de blé",
  "son de ble", "son de blé", "germe de ble", "germe de blé", "gluten de ble", "gluten de blé",

  // Pâtes alimentaires & dérivés
  "pate", "pâte", "pates", "pâtes", "spaghetti", "spaghettis", "tagliatelle", "tagliatelles",
  "penne", "fusilli", "macaroni", "macaronis", "coquillette", "coquillettes", "rigatoni", "farfalle",
  "linguine", "pappardelle", "fettuccine", "lasagne", "lasagnes", "cannelloni", "ravioli", "raviolis",
  "tortellini", "tortellinis", "vermicelle", "vermicelles", "orzo", "reginette", "nouille", "nouilles",
  "ramen", "udon", "soba", "gnocchi", "gnocchis",

  // Pains, viennoiseries & boulangerie
  "pain", "pains", "baguette", "baguettes", "pain de mie", "pain complet", "pain blanc", "pain campagne",
  "pain de campagne", "pain suedois", "pain suédois", "pain pita", "pain burger", "pain a burger", "pain à burger",
  "pain hot dog", "pain a hot dog", "pain à hot dog", "pain d'epices", "pain d'épices", "pain perdu",
  "bagel", "bagels", "bun", "buns", "focaccia", "ciabatta", "chapelure", "panko", "crouton", "croutons",
  "toast", "toasts", "brioche", "brioches", "croissant", "croissants", "pain au chocolat", "chocolatine",
  "pain aux raisins", "viennoiserie", "viennoiseries", "feuilletage", "pate feuilletee", "pâte feuilletée",
  "pate brisee", "pâte brisée", "pate sucree", "pâte sucrée", "pate sablee", "pâte sablée",
  "pate a choux", "pâte à choux", "pate a pizza", "pâte à pizza", "fond de tarte", "pate a tarte", "pâte à tarte",
  "tortilla", "tortillas", "wrap", "wraps", "naan", "naans", "pita", "pitas", "gaufre", "gaufres", "crepe", "crêpe",
  "crepes", "crêpes", "pancake", "pancakes", "beignet", "beignets", "donut", "donuts", "muffin", "muffins",
  "cookie", "cookies", "biscuit", "biscuits", "sable", "sablés", "sablier", "gateau", "gâteau", "gateaux", "gâteaux",
  "tarte", "tartes", "tartelette", "tartelettes", "génoise", "genoise", "financiers", "madeleine", "madeleines",
  "chouquette", "chouquettes", "eclair", "éclair", "mille-feuille", "cake", "cakes", "brownie", "brownies",
  "crumbles", "crumble",

  // Céréales à gluten & dérivés
  "couscous", "semoule", "semoule de ble", "semoule de blé", "boulgour", "bulgur", "freekeh",
  "orge", "orge perle", "orge perlé", "seigle", "farine de seigle", "epeautre", "épeautre",
  "grand epeautre", "grand épeautre", "petit epeautre", "petit épeautre", "engrain", "kamut",
  "triticale", "avoine", "flocons d'avoine", "son d'avoine", "farine d'avoine",

  // Malt, boissons & sauces
  "malt", "extrait de malt", "orge maltee", "orge maltée", "biere", "bière", "bieres", "bières",
  "vinaigre de malt", "sauce soja", "soja sauce", "shoyu", "teriyaki", "sauce hoisin", "sauce huitre", "sauce huître",
  "roux", "veloute", "velouté", "bechamel", "béchamel",

  // Substituts protéinés à base de gluten
  "seitan", "simili carne", "simili-carne", "steak de soja", "proteines de ble", "protéines de blé",
  "proteines texturees de ble", "protéines texturées de blé"
];

const FISH_SEAFOOD_TERMS = [
  "poisson", "saumon", "thon", "cabillaud", "morue", "sardine", "sardines",
  "maquereau", "anchois", "truite", "bar", "loup", "dorade", "daurade",
  "lieu", "colin", "merlu", "sole", "flétan", "fletan", "hareng", "espadon",
  "crevette", "crevettes", "Gambas", "moule", "moules", "huitre", "huître", "huîtres",
  "calamar", "calamars", "encornet", "poulpe", "seiche", "crabe", "homard",
  "langoustine", "saint-jacques", "fruits de mer", "surimi"
];

const MEAT_TERMS = [
  "viande", "poulet", "boeuf", "bœuf", "porc", "veau", "agneau", "mouton",
  "jambon", "lard", "lardon", "lardons", "bacon", "saucisse", "saucisses",
  "merguez", "chipolata", "chorizo", "canard", "magret", "dinde", "lapin",
  "charcuterie", "steak", "hache", "haché", "rôti", "roti", "côtelette", "cotelelettes"
];

const DAIRY_EGG_ANIMAL_TERMS = [
  "oeuf", "œuf", "oeufs", "œufs", "fromage", "parmesan", "mozzarella",
  "chevre", "chèvre", "brie", "burrata", "camembert", "cheddar", "comte", "comté",
  "emmental", "feta", "gorgonzola", "gouda", "gruyere", "gruyère", "halloumi",
  "mascarpone", "pecorino", "reblochon", "ricotta", "roquefort", "yaourt", "yogourt",
  "beurre", "creme", "crème", "lait", "petit-suisse", "faisselle", "cancoillotte",
  "miel", "gelatine", "gélatine"
];

function recipeTextHaystack(recipe) {
  return normalize(
    (recipe?.title || "") + " " + (recipe?.ingredients || []).map(i => i?.name || "").join(" ")
  );
}

function hasNormalizedTerm(hay, term) {
  const cleanTerm = normalize(term);
  if (!cleanTerm) return false;
  const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`);
  return rx.test(hay);
}

function hasFishOrSeafood(recipe) {
  const hay = recipeTextHaystack(recipe);
  return FISH_SEAFOOD_TERMS.some(t => hasNormalizedTerm(hay, t));
}

function hasMeat(recipe) {
  const hay = recipeTextHaystack(recipe);
  return MEAT_TERMS.some(t => hasNormalizedTerm(hay, t));
}

function isGlutenFreeRecipe(recipe) {
  if (!isVegetarianRecipe(recipe)) return false;
  const hay = recipeTextHaystack(recipe);
  // Neutralise les mentions explicitement sans gluten avant l'analyse
  const cleaned = hay
    .replace(/\b(avoine|flocons?\s+d['\s]?avoine|farine\s+d['\s]?avoine)\s+(certifie[e]?\s+)?sans\s+gluten\b/g, " ")
    .replace(/\bsans\s+gluten\b/g, " ")
    .replace(/\bfarine\s+d[e'\s]+(riz|pois\s+chiche|mais|sarrasin|amande|amandes|coco|chataigne|lupin|manioc|tapioca|quinoa|millet|sorgho|teff)\b/g, " ")
    .replace(/\bpates?\s+de\s+(riz|sarrasin|lentilles?|pois\s+chiches?|mais)\b/g, " ")
    .replace(/\bnouilles?\s+de\s+(riz|konjac|patate\s+douce)\b/g, " ")
    .replace(/\bsoba\s+100%\s+sarrasin\b/g, " ")
    .replace(/\bsauce\s+soja\s+tamari\b/g, "tamari");
  return !GLUTEN_TERMS.some(term => hasNormalizedTerm(cleaned, term));
}

function isVeganRecipe(recipe) {
  if (!isVegetarianRecipe(recipe)) return false;
  const hay = recipeTextHaystack(recipe);
  return !DAIRY_EGG_ANIMAL_TERMS.some(a => hasNormalizedTerm(hay, a));
}

function getRecipeSugarLevel(recipe) {
  const hay = recipeTextHaystack(recipe);
  const strictSugarTerms = [
    "sucre", "sucre roux", "sucre glace", "cassonade", "vergeoise",
    "miel", "sirop d'erable", "sirop d'érable", "sirop d'agave", "sirop",
    "caramel", "confiture", "chocolat", "cacao", "nutella", "pate a tartiner",
    "pâte à tartiner", "biscuit", "gateau", "gâteau", "brioche", "viennoiserie",
    "compote", "sorbet", "glace", "melasse", "mélasse", "jus de fruit", "nectar"
  ];
  const sweetFruitTerms = [
    "datte", "dattes", "figue", "figues", "raisin", "raisins", "pruneau", "pruneaux",
    "abricot", "banane", "mangue", "ananas", "cerise", "cerises", "cranberry", "pomme", "poire"
  ];
  if (strictSugarTerms.some(t => hasNormalizedTerm(hay, t))) {
    return "strict"; // Rouge : sucre ajouté / sucré
  }
  if (sweetFruitTerms.some(t => hasNormalizedTerm(hay, t))) {
    return "low"; // Orange : low sugar (sucres naturels de fruits)
  }
  return "added-free"; // Vert : no sucre ajouté
}


const OMQ_AVATAR_STORAGE_KEY = "omq_user_avatar_v1";

function getUserAvatarUrl(userId = null) {
  try {
    // 1. Priorité à l'avatar synchronisé sur le compte Supabase
    if ((!userId || userId === currentUser?.id) && currentUser?.user_metadata?.avatar_url) {
      return currentUser.user_metadata.avatar_url;
    }
    const raw = localStorage.getItem(OMQ_AVATAR_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    if (userId && map[userId]) return map[userId];
    if (currentUser?.id && map[currentUser.id]) return map[currentUser.id];
    if (map._default) return map._default;
  } catch (_) {}
  return "";
}

function setUserAvatarUrl(dataUrl, userId = null) {
  try {
    const raw = localStorage.getItem(OMQ_AVATAR_STORAGE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const key = userId || currentUser?.id || "_default";
    if (dataUrl) map[key] = dataUrl;
    else delete map[key];
    localStorage.setItem(OMQ_AVATAR_STORAGE_KEY, JSON.stringify(map));
  } catch (_) {}
}

function renderAuthorAvatarBadge(recipe) {
  const isDessert = inferRecipeCategory(recipe) === "dessert";
  const avatarUrl =
    recipe.authorAvatar ||
    (recipe.owner_id && recipe.owner_id === currentUser?.id ? getUserAvatarUrl(recipe.owner_id) : "") ||
    (!recipe.owner_id && recipe.isCustom ? getUserAvatarUrl() : "") ||
    (currentUser ? getUserAvatarUrl(currentUser.id) : "");
  const label = recipe.authorName || currentUser?.email || "Auteur";
  const initial = String(label).trim().charAt(0).toUpperCase() || "U";
  if (avatarUrl) {
    return `<img class="recipe-author-avatar${isDessert ? " is-dessert" : ""}" src="${avatarUrl}" alt="Photo de profil de ${label}" title="Posté par ${label}" />`;
  }
  return `<span class="recipe-author-avatar recipe-author-avatar--fallback" title="Posté par ${label}">${initial}</span>`;
}

function renderRecipeDietaryBadges(recipe) {
  const badges = [];
  const vegan = isVeganRecipe(recipe);
  const veggie = isVegetarianRecipe(recipe);
  const gf = isGlutenFreeRecipe(recipe);
  const fish = hasFishOrSeafood(recipe);
  const meat = hasMeat(recipe);
  const sugar = getRecipeSugarLevel(recipe);

  if (vegan) {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--vegan" data-tip="Vegan : sans produit animal (ni viande, ni poisson, ni œuf, ni lait)" aria-label="Vegan">🌱</button>`);
  } else if (veggie) {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--veggie" data-tip="Végétarien : sans viande ni poisson" aria-label="Végétarien">🥕</button>`);
  }

  if (meat) {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--meat" data-tip="Viande détectée dans la recette" aria-label="Viande">🥩</button>`);
  }
  if (fish) {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--fish" data-tip="Poisson ou fruits de mer détectés" aria-label="Poisson">🐟</button>`);
  }
  if (gf) {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--gf" data-tip="Sans gluten (gluten friendly)" aria-label="Sans gluten">🌾</button>`);
  }

  if (sugar === "added-free") {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--sugar-green" data-tip="No sucre ajouté (vert) : pas de sucre ajouté ni dessert détecté" aria-label="No sucre ajouté">🍬</button>`);
  } else if (sugar === "low") {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--sugar-orange" data-tip="Low sugar (orange) : sucres naturels de fruits uniquement" aria-label="Low sugar">🍬</button>`);
  } else {
    badges.push(`<button type="button" class="diet-icon-badge diet-badge--sugar-red" data-tip="No sucre strict : non conforme (sucre, miel ou dessert détecté)" aria-label="No sucre strict">🍬</button>`);
  }

  return `<div class="recipe-diet-badges" role="group" aria-label="Repères alimentaires">${badges.join("")}</div>`;
}

function isVegetarianRecipe(recipe) {
  const hay = recipeTextHaystack(recipe);
  return !FORBIDDEN_NON_VEG.some(term => hasNormalizedTerm(hay, term));
}

function matchesDiet(recipe, diet) {
  const hay = normalize(
    (recipe.title || "") + " " + (recipe.ingredients || []).map(i => i.name).join(" ")
  );
  if (diet === "tous" || diet === "vegetarien") return isVegetarianRecipe(recipe);
  if (diet === "vegetalien") {
    const animal = [
      "oeuf", "œuf", "fromage", "parmesan", "mozzarella", "chevre", "chèvre",
      "brie", "burrata", "camembert", "cheddar", "comte", "comté", "emmental",
      "feta", "gorgonzola", "gouda", "gruyere", "gruyère", "halloumi",
      "mascarpone", "pecorino", "reblochon", "ricotta", "roquefort", "yaourt",
      "beurre", "creme", "crème", "lait", "miel"
    ];
    return isVegetarianRecipe(recipe) && !animal.some(a => hay.includes(normalize(a)));
  }
  if (diet === "sans-gluten") {
    return isGlutenFreeRecipe(recipe);
  }
  if (diet === "rapide") {
    return isVegetarianRecipe(recipe) && parseMinutes(recipe.totalTime) <= 25;
  }
  if (diet === "no-sucre") {
    if (!isVegetarianRecipe(recipe)) return false;

    const addedSugarTerms = [
      "sucre", "sucre roux", "sucre glace", "cassonade", "vergeoise",
      "miel", "sirop d'erable", "sirop d'agave", "caramel", "confiture",
      "chocolat", "cacao", "nutella", "pate a tartiner", "biscuit", "gateau",
      "brioche", "viennoiserie", "compote", "sorbet", "glace", "melasse"
    ];
    const cleanedSugarHay = hay.replace(/\bsans\s+sucre(s)?(\s+ajoute(s)?)?\b/g, " ");
    if (addedSugarTerms.some(term => hasNormalizedTerm(cleanedSugarHay, term))) return false;

    const mode = sugarMode || "ajoutes";
    if (mode === "ajoutes") {
      // Garde les fruits frais (fructose naturel), exclut uniquement sucres ajoutés / desserts
      return true;
    }

    const driedOrSweetFruitTerms = [
      "datte", "figue seche", "figues seches", "raisin sec", "raisins secs",
      "pruneau", "abricot sec", "cranberry", "jus de fruit", "nectar",
      "banane", "mangue", "ananas", "raisin", "cerise", "figue"
    ];

    let sugarsPerServing = null;
    if (typeof CIQUAL_INDEX !== "undefined" && Array.isArray(CIQUAL_INDEX) && CIQUAL_INDEX.length && typeof calculateRecipeNutrition === "function") {
      const nut = calculateRecipeNutrition(recipe);
      if (nut && nut.perServing && typeof nut.perServing.sugars === "number") {
        sugarsPerServing = nut.perServing.sugars;
      }
    }

    if (mode === "low-sugar") {
      if (sugarsPerServing !== null && sugarsPerServing > 10) return false;
      return true;
    }

    if (mode === "strict") {
      if (driedOrSweetFruitTerms.some(term => hay.includes(normalize(term)))) return false;
      if (sugarsPerServing !== null && sugarsPerServing > 5) return false;
      return true;
    }

    return true;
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


const DESSERT_KEYWORDS = [
  "dessert", "gateau", "gâteau", "tarte", "tartelette", "fondant", "moelleux",
  "mousse", "creme brulee", "crème brûlée", "tiramisu", "panna cotta", "flan",
  "clafoutis", "crumbles", "crumble", "compote", "sorbet", "glace", "glacee",
  "cake", "cake au citron", "cookie", "cookies", "brownie", "macaron", "chouquette", "profiterole",
  "crepe", "crêpe", "gaufre", "brioche", "riz au lait", "ile flottante", "île flottante"
];

function inferRecipeCategory(recipe) {
  const explicit = normalize(recipe?.category || recipe?.course || "");
  if (explicit === "dessert" || explicit === "desserts") return "dessert";
  if (explicit === "plat" || explicit === "plats" || explicit === "meal" || explicit === "main") return "plat";
  const titleHay = normalize(recipe?.title || "");
  if (titleHay.includes("sale") || titleHay.includes("salé") || titleHay.includes("courgette") || titleHay.includes("saumon")) {
    if (DESSERT_KEYWORDS.some(k => titleHay.includes(normalize(k))) && !titleHay.includes("sale")) {
      return "dessert";
    }
    return "plat";
  }
  const hay = recipeTextHaystack(recipe);
  return DESSERT_KEYWORDS.some(k => hasNormalizedTerm(hay, k)) ? "dessert" : "plat";
}

function getAvailableDesserts(excludeIds = []) {
  return state.recipes.filter(r =>
    inferRecipeCategory(r) === "dessert" &&
    matchesDiet(r, activeDiet) &&
    !recipeHasExcluded(r) &&
    !excludeIds.includes(r.id)
  );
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
    sugarMode,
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
  if (saved.sugarMode) sugarMode = saved.sugarMode;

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

function syncSugarSubfilterUI() {
  const show = activeDiet === "no-sucre";
  document.querySelectorAll("[data-sugar-subbar]").forEach(bar => {
    bar.classList.toggle("hidden", !show);
    bar.querySelectorAll(".sugar-mode-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.sugarMode === sugarMode);
    });
  });
}

function syncDietButtons() {
  document.querySelectorAll(".diet-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.diet === activeDiet);
  });
  syncSugarSubfilterUI();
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
  document.querySelectorAll(".sugar-mode-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      sugarMode = btn.dataset.sugarMode || "ajoutes";
      syncDietButtons();
      saveState();
      renderCatalog();
      renderWeek();
    });
  });
  syncDietButtons();
}


function showDietToast(message) {
  let toast = document.getElementById("omq-diet-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "omq-diet-toast";
    toast.className = "omq-diet-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.remove("is-visible");
  void toast.offsetWidth;
  toast.classList.add("is-visible");
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 4200);
}

async function generateWeek(showAlert = true) {
  if (!state.recipes.length && typeof loadRecipes === "function") {
    try { await loadRecipes(); } catch (_) {}
  }
  if (sb && !state.recipes.length && typeof syncFromSupabase === "function") {
    try { await syncFromSupabase({ allowUnauth: true }); } catch (_) {}
  }
  const usedIds = [];
  let pool = getAvailableRecipes();
  if (!pool.length && state.recipes.length) {
    // Fallback si les exclusions ou le filtre actif vident temporairement le catalogue
    const dietOnly = state.recipes.filter(r => matchesDiet(r, activeDiet));
    pool = dietOnly.length ? dietOnly : state.recipes.slice();
  }
  if (!pool.length) {
    const emptyWeek = {};
    for (const day of DAYS) {
      emptyWeek[day] = {};
      for (const meal of MEALS) {
        emptyWeek[day][meal] = null;
      }
    }
    state.week = emptyWeek;
    saveState();
    renderAll();
    renderShopping();
    if (showAlert) {
      const dietLabels = {
        "vegetalien": "Végétalienne",
        "no-sucre": "No sucre",
        "sans-gluten": "Sans gluten",
        "vegetarien": "Végétarienne"
      };
      const msg = dietLabels[activeDiet]
        ? `Vous n'avez pas de recette ${dietLabels[activeDiet]} dans votre catalogue.`
        : "Aucune recette ne correspond au filtre actif et à vos exclusions.";
      showDietToast(msg);
    }
    return;
  }
  const dishPool = pool.filter(r => inferRecipeCategory(r) !== "dessert");
  const mealPool = dishPool.length ? dishPool : pool;
  const dessertPool = getAvailableDesserts();
  const usedDessertIds = [];
  const nextWeek = {};
  for (const day of DAYS) {
    nextWeek[day] = {};
    for (const meal of MEALS) {
      let candidates = mealPool.filter(r => !usedIds.includes(r.id));
      if (!candidates.length) candidates = mealPool;
      const pick = candidates[Math.floor(Math.random() * candidates.length)] || null;
      nextWeek[day][meal] = pick ? pick.id : null;
      if (pick && usedIds.length < mealPool.length) usedIds.push(pick.id);
    }
    let dCandidates = dessertPool.filter(r => !usedDessertIds.includes(r.id));
    if (!dCandidates.length) dCandidates = dessertPool;
    const dPick = dCandidates.length ? dCandidates[Math.floor(Math.random() * dCandidates.length)] : null;
    nextWeek[day].dessert = dPick ? dPick.id : null;
    if (dPick && usedDessertIds.length < dessertPool.length) usedDessertIds.push(dPick.id);
  }
  state.week = nextWeek;
  saveState();
  renderAll();
  if (showAlert) renderShopping();
}

function refreshSlot(day, meal) {
  const isDessert = meal === "dessert";
  const currentWeekIds = [];
  for (const d of DAYS) {
    for (const m of [...MEALS, "dessert"]) {
      if (d === day && m === meal) continue;
      const id = state.week[d]?.[m];
      if (id) currentWeekIds.push(id);
    }
  }
  const currentId = state.week[day]?.[meal];
  const basePool = isDessert ? getAvailableDesserts : getAvailableRecipes;
  let candidates = basePool([...currentWeekIds, currentId]);
  if (!candidates.length) {
    candidates = basePool(currentWeekIds);
  }
  if (!candidates.length) {
    if (typeof showDietToast === "function") {
      showDietToast(isDessert ? "Aucun dessert compatible dans votre catalogue." : "Aucune autre recette compatible sans doublon pour ce régime.");
    }
    return;
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  state.week[day][meal] = pick.id;
  saveState();
  renderAll();
}

function renderWeek() {
  const grid = document.getElementById("week-grid");
  grid.innerHTML = "";
  for (const day of DAYS) {
    const card = document.createElement("div");
    card.className = "day-card";
    card.innerHTML = `<h3>${day}</h3>`;
    for (const meal of [...MEALS, "dessert"]) {
      const isDessert = meal === "dessert";
      const id = state.week[day]?.[meal];
      const rawRecipe = state.recipes.find(r => r.id === id);
      const matchesCat = rawRecipe ? (isDessert ? inferRecipeCategory(rawRecipe) === "dessert" : true) : false;
      const recipe = rawRecipe && matchesCat && matchesDiet(rawRecipe, activeDiet) && !recipeHasExcluded(rawRecipe) ? rawRecipe : null;
      const warn = recipe && recipeHasExcluded(recipe) ? ` <span style="color:#9c4221">⚠ exclu</span>` : "";
      const totalLabel = recipe ? formatTimeString(recipe.totalTime) : "";
      const prot = recipe ? calculateRecipeProtein(recipe) : null;
      const slot = document.createElement("div");
      slot.className = `slot-card${isDessert ? " slot-card--dessert" : ""}`;
      const imgSrc = recipe ? resolveRecipeImageUrl(recipe.image) : "";
      const slotLabel = meal === "midi" ? "Midi" : (meal === "soir" ? "Soir" : "🍰 Dessert");
      slot.innerHTML = `
        ${recipe ? `<img class="slot-thumb" src="${imgSrc}" alt="${recipe.title}" />` : ""}
        <div class="slot-info">
          <div class="slot-meta">${slotLabel}${warn}</div>
          <div class="slot-title" data-id="${recipe?.id || ""}">${recipe ? recipe.title : (isDessert ? "Aucun dessert compatible" : "Aucune recette")}</div>
          ${totalLabel ? `<div class="slot-sub">${totalLabel}${prot ? ` · ${prot.perServing} g prot.` : ""}</div>` : ""}
        </div>
        <button type="button" class="slot-refresh" title="${isDessert ? "Changer ce dessert" : "Changer ce repas"}">↻</button>
      `;
      slot.querySelector(".slot-refresh").addEventListener("click", (e) => {
        e.stopPropagation();
        refreshSlot(day, meal);
      });
      slot.addEventListener("click", () => {
        if (recipe) openRecipeSheet(recipe.id);
      });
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


  document.querySelectorAll(".catalog-cat-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      activeCategoryFilter = btn.dataset.catFilter || "all";
      document.querySelectorAll(".catalog-cat-btn").forEach(b => b.classList.toggle("active", b === btn));
      renderCatalog();
    });
  });

let activeCategoryFilter = "all";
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
  const _catFilter = (typeof activeCategoryFilter !== "undefined" ? activeCategoryFilter : "all");
  if (_catFilter === "plat") {
    list = list.filter(r => inferRecipeCategory(r) !== "dessert");
  } else if (_catFilter === "dessert") {
    list = list.filter(r => inferRecipeCategory(r) === "dessert");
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
        <img src="${resolveRecipeImageUrl(r.image)}" alt="${r.title}" loading="lazy" onerror="this.onerror=null;this.src='./assets/recipes/01.svg';" />
        <button type="button" class="recipe-col-btn" title="Ranger dans une collection">+ Collection${colNames.length ? ` (${colNames.length})` : ""}</button>
        ${selectMode ? `<input type="checkbox" class="recipe-select-check" ${isSel ? "checked" : ""} aria-label="Sélectionner ${r.title}" />` : ""}
        ${renderAuthorAvatarBadge(r)}
      </div>
      <div class="recipe-card-body">
        <h3>${r.title}</h3>
        <div class="recipe-meta-row">
          <p class="recipe-meta-line">⏱ ${totalLabel} · ${r.servings || "2 pers."}${excludedFlag ? " · ⚠ Exclu" : ""}</p>
          ${renderRecipeDietaryBadges(r)}
        </div>
        <div class="recipe-footer-row">
          <button type="button" class="protein-pill" data-nut-id="${r.id}" title="Voir les informations nutritionnelles (CIQUAL 2025)">💪 ${prot.perServing} g prot. / pers.</button>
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
    card.querySelector("[data-nut-id]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openNutritionModal(r.id);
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
      <div><strong>Protéines (est.)</strong>${prot.perServing} g / pers. (${prot.total} g total${prot.totalIngredients ? ` · ${prot.recognized}/${prot.totalIngredients} réf.` : ``})</div>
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
      category: document.getElementById("new-category")?.value || "plat",
      authorAvatar: getUserAvatarUrl(currentUser?.id),
      authorName: currentUser?.email || "",
      visibility: document.getElementById("new-visibility")?.value || "public",
      steps,
      isCustom: true
    };

    // Fermer la modale et afficher immédiatement la recette en tête du catalogue (même si Supabase est lent ou échoue)
    const addRecipeToStateAndRender = () => {
      const existingIdx = state.recipes.findIndex(r => r.id === newRecipe.id);
      if (existingIdx >= 0) state.recipes[existingIdx] = newRecipe;
      else state.recipes.unshift(newRecipe);
      state.activeCollectionId = "all";
      if (typeof activeDiet !== "undefined" && !matchesDiet(newRecipe, activeDiet)) {
        activeDiet = "tous";
        if (typeof syncDietButtons === "function") syncDietButtons();
      }
      saveState();
      renderAll();
    };

    addRecipeToStateAndRender();
    if (modal) modal.classList.add("hidden");
    e.target.reset();
    const scanStatus = document.getElementById("scan-status");
    const scanPreview = document.getElementById("scan-preview");
    if (scanStatus) scanStatus.textContent = "";
    if (scanPreview) { scanPreview.src = ""; scanPreview.classList.add("hidden"); }

    if (sb && currentUser) {
      try {
        const prevId = newRecipe.id;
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
          const mapped = mapDbRecipeToLocal(data);
          const idx = state.recipes.findIndex(r => r.id === prevId || r.id === mapped.id);
          if (idx >= 0) state.recipes[idx] = mapped;
          saveState();
          renderCatalog();
        }
      } catch (_) {}
    }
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

  const btnValidateHome = document.getElementById("btn-validate-home");
  if (btnValidateHome) {
    btnValidateHome.addEventListener("click", async () => {
      try {
        await Promise.race([
          generateWeek(true),
          new Promise((resolve) => setTimeout(resolve, 15000))
        ]);
      } catch (err) {
        console.warn("generateWeek error:", err);
      } finally {
        switchTab("week");
      }
    });
  }

  document.getElementById("btn-generate-week").addEventListener("click", async () => {
    await generateWeek(true);
  });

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
  await Promise.all([loadRecipes(), loadHiddenProteinTable(), loadCiqualTable()]);
  renderAll();
  if (sb) {
    try {
      const { data: sData } = await sb.auth.getSession();
      if (sData?.session?.user) await syncFromSupabase({ forceRetry: true });
    } catch (_) {}
  }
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
  const catVal = inferRecipeCategory(r) === "dessert" ? "dessert" : "plat";
  const catEl = document.getElementById("edit-category");
  if (catEl) catEl.value = catVal;
  document.querySelectorAll(".edit-cat-choice-btn").forEach(b => {
    b.classList.toggle("active", (b.dataset.editCat || "plat") === catVal);
  });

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
      category: document.getElementById("edit-category")?.value || "plat",
      visibility: document.getElementById("edit-visibility")?.value || "public",
      ingredients,
      steps
    };

    if (!isVegetarianRecipe(updated)) {
      alert("Cette recette contient de la viande, du poisson ou des fruits de mer : refusée en mode végétarien.");
      return;
    }

    const updatedWithMeta = { ...updated, _categoryUpdatedAt: Date.now() };
    state.recipes[idx] = updatedWithMeta;
    state.editedRecipes[id] = {
      ...(state.editedRecipes[id] || {}),
      id,
      category: updatedWithMeta.category,
      _categoryUpdatedAt: updatedWithMeta._categoryUpdatedAt,
      ...(updatedWithMeta.isCustom ? {} : {
        title: updatedWithMeta.title,
        level: updatedWithMeta.level,
        servings: updatedWithMeta.servings,
        prepTime: updatedWithMeta.prepTime,
        restTime: updatedWithMeta.restTime,
        cookTime: updatedWithMeta.cookTime,
        totalTime: updatedWithMeta.totalTime,
        image: updatedWithMeta.image,
        visibility: updatedWithMeta.visibility,
        ingredients: updatedWithMeta.ingredients,
        steps: updatedWithMeta.steps
      })
    };
    if (sb && currentUser && updatedWithMeta.isRemote && updatedWithMeta.owner_id === currentUser.id) {
      const payload = {
        title: updatedWithMeta.title,
        level: updatedWithMeta.level,
        servings: updatedWithMeta.servings,
        prep_time: updatedWithMeta.prepTime,
        rest_time: updatedWithMeta.restTime,
        cook_time: updatedWithMeta.cookTime,
        total_time: updatedWithMeta.totalTime,
        image_url: updatedWithMeta.image,
        category: updatedWithMeta.category,
        visibility: updatedWithMeta.visibility,
        ingredients: updatedWithMeta.ingredients,
        steps: updatedWithMeta.steps
      };
      sb.from("recipes").update(payload).eq("id", updatedWithMeta.id).then(({ error }) => {
        if (error && /category/i.test(error.message || "")) {
          const fallbackPayload = { ...payload };
          delete fallbackPayload.category;
          sb.from("recipes").update(fallbackPayload).eq("id", updatedWithMeta.id).then(() => {});
        }
      });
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
    currentUser = data?.session?.user || data?.user || null;
    await refreshAuthUI();
    setFeedback("Connecté !");
    modal?.classList.add("hidden");
    await syncFromSupabase({ forceRetry: true });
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
    await syncFromSupabase({ forceRetry: true });
  });

  
  const avatarInput = document.getElementById("auth-avatar-input");
  const avatarClearBtn = document.getElementById("btn-auth-avatar-clear");
  async function compressAvatarBlob(file, maxSize = 256, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          let w = img.naturalWidth || maxSize;
          let h = img.naturalHeight || maxSize;
          const scale = Math.min(1, maxSize / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob((blob) => {
            if (blob) resolve({ blob, dataUrl: canvas.toDataURL("image/jpeg", quality) });
            else reject(new Error("Compression impossible"));
          }, "image/jpeg", quality);
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  async function uploadAvatarToStorage(blob, userId) {
    if (!sb?.storage || !userId) return null;
    const path = `${userId}/avatar.jpg`;
    const { error: upErr } = await sb.storage
      .from("avatars")
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });
    if (upErr) throw upErr;
    const { data } = sb.storage.from("avatars").getPublicUrl(path);
    const publicUrl = data?.publicUrl ? `${data.publicUrl}?t=${Date.now()}` : "";
    return publicUrl || null;
  }

  avatarInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { blob, dataUrl } = await compressAvatarBlob(file, 256, 0.82);
      let finalUrl = dataUrl;
      let uploadedToCloud = false;

      if (sb && currentUser?.id) {
        try {
          const storageUrl = await uploadAvatarToStorage(blob, currentUser.id);
          if (storageUrl) {
            finalUrl = storageUrl;
            uploadedToCloud = true;
          }
        } catch (err) {
          console.warn("Upload avatars bucket échoué, repli metadata:", err?.message || err);
        }
        try {
          const { data, error } = await sb.auth.updateUser({ data: { avatar_url: finalUrl } });
          if (!error && data?.user) {
            currentUser = data.user;
          }
        } catch (_) {}
      }

      setUserAvatarUrl(finalUrl, currentUser?.id);
      await refreshAuthUI();
      renderCatalog();
      if (typeof showDietToast === "function") {
        showDietToast(uploadedToCloud ? "Photo envoyée sur Supabase Storage." : "Photo de profil mise à jour.");
      }
    } catch (_) {
      if (typeof showDietToast === "function") showDietToast("Impossible de lire cette image.");
    }
  });
  avatarClearBtn?.addEventListener("click", async () => {
    setUserAvatarUrl("", currentUser?.id);
    if (avatarInput) avatarInput.value = "";
    if (sb && currentUser?.id) {
      try {
        await sb.storage.from("avatars").remove([`${currentUser.id}/avatar.jpg`]);
      } catch (_) {}
      try {
        const { data, error } = await sb.auth.updateUser({ data: { avatar_url: "" } });
        if (!error && data?.user) {
          currentUser = data.user;
        }
      } catch (_) {}
    }
    await refreshAuthUI();
    renderCatalog();
  });

  document.getElementById("btn-sync-catalog")?.addEventListener("click", (e) => syncCatalogOnline(e.currentTarget));
  document.getElementById("btn-auth-sync")?.addEventListener("click", async () => {
    await syncFromSupabase({ forceRetry: true });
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

  guestBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    try { sessionStorage.setItem("omq_guest_mode", "1"); } catch (_) {}
    try { localStorage.setItem("omq_guest_mode", "1"); } catch (_) {}
    gate.style.pointerEvents = "none";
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

    const withTimeout = (promise, ms = 30000) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error("Délai dépassé (réseau ou Supabase lent).")), ms))
    ]);

    try {
      const res = await withTimeout(
        gateMode === "signup"
          ? sb.auth.signUp({ email, password })
          : sb.auth.signInWithPassword({ email, password }),
        12000
      );

      if (res?.error) {
        if (feedback) feedback.textContent = res.error.message;
      } else if (gateMode === "signup") {
        if (res?.data?.session) {
          try { await withTimeout(sb.auth.signOut(), 5000); } catch (_) {}
        }
        currentUser = null;
        if (typeof refreshAuthUI === "function") {
          try { await withTimeout(refreshAuthUI(), 5000); } catch (_) {}
        }
        if (feedback) feedback.textContent = "Compte créé. Connectez-vous maintenant.";
        const loginTab = document.querySelector('.auth-gate-tab[data-auth-mode="login"]');
        loginTab?.click();
      } else {
        currentUser = res?.data?.user || res?.data?.session?.user || null;
        try { sessionStorage.removeItem("omq_guest_mode"); } catch (_) {}
        try { localStorage.removeItem("omq_guest_mode"); } catch (_) {}
        if (typeof refreshAuthUI === "function") {
          try { await withTimeout(refreshAuthUI(), 5000); } catch (_) {}
        }
        hideGate();
        if (typeof syncFromSupabase === "function") {
          syncFromSupabase({ forceRetry: true }).catch(() => {});
        }
      }
    } catch (err) {
      if (feedback) {
        feedback.textContent = (err && err.message) ? err.message : "Connexion impossible. Réessayez.";
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
})();


// --- V10.10 CIQUAL 2025 COMPLETE NUTRITION TABLE (FIXED) ---
var CIQUAL_DATA = [];
var CIQUAL_INDEX = null;
var CIQUAL_LOAD_ERROR = null;
var CIQUAL_LOADING_PROMISE = null;

function ciqualSingularizeWord(w) {
  if (!w || w.length < 4) return w;
  if (w.endsWith("eaux")) return w.slice(0, -1); // poireaux -> poireau
  if (w.endsWith("aux")) return w.slice(0, -3) + "al";
  if (w.endsWith("s") && !w.endsWith("us") && !w.endsWith("is") && !w.endsWith("os")) return w.slice(0, -1);
  if (w.endsWith("x") && w.length >= 5) return w.slice(0, -1);
  return w;
}

function cleanCiqualQuery(name) {
  const raw = normalize(name || "")
    .replace(/['’]/g, "'")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(bio|frais|fraiche|fraiches|de france|en boite|emince|emincee|eminces|emincees|cisele|ciselee|rape|rapee|hache|hachee|coupe|coupee|coupes|coupees|tranche|tranchee|ecrase|ecrasee|grille|grillee|roti|rotie|rotis|roties|moulu|moulue|entier|entiere|sec|seche|sechee|surgele|surgelee|cuit|cuite|cru|crue|nature|doux|douce|fort|forte|petit|petite|petits|petites|gros|grosse|grosses|moyen|moyenne|belle|beau|jeune|jeunes|noir|noire|blanc|blanche|rouge|vert|verte|verts|vertes|jaune|jaunes|d|de|du|des|le|la|les|au|aux|a|et|en|avec|sans)\b/g, " ")
    .replace(/[,;:.\/\-+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return raw;
}

async function loadCiqualTable() {
  if (typeof CIQUAL_INDEX !== "undefined" && Array.isArray(CIQUAL_INDEX) && CIQUAL_INDEX.length) return true;
  if (CIQUAL_LOADING_PROMISE) return CIQUAL_LOADING_PROMISE;

  CIQUAL_LOADING_PROMISE = (async () => {
    try {
      CIQUAL_LOAD_ERROR = null;
      const res = await fetch("./data/ciqual_nutrition.json?v=10.10", { cache: "no-store" });
      if (!res.ok) {
        CIQUAL_LOAD_ERROR = `HTTP ${res.status} lors du chargement de data/ciqual_nutrition.json`;
        return false;
      }
      const data = await res.json();
      if (Array.isArray(data) && data.length) {
        CIQUAL_DATA = data;
        CIQUAL_INDEX = data.map(row => {
          const norm = normalize(row.n);
          const head = norm.split(",")[0].trim();
          const headWords = head.split(/\s+/).map(ciqualSingularizeWord);
          return { norm, head, headWords, row };
        });
        if (typeof renderAll === "function") renderAll();
        return true;
      }
      CIQUAL_LOAD_ERROR = "Le fichier data/ciqual_nutrition.json est vide ou invalide.";
      return false;
    } catch (err) {
      CIQUAL_LOAD_ERROR = "Impossible de charger data/ciqual_nutrition.json (vérifiez que le fichier est bien présent sur le serveur / GitHub Pages).";
      return false;
    } finally {
      CIQUAL_LOADING_PROMISE = null;
    }
  })();

  return CIQUAL_LOADING_PROMISE;
}

function matchCiqualFood(ingredientName) {
  if (!CIQUAL_INDEX || !CIQUAL_INDEX.length) return null;
  const fullNorm = normalize(ingredientName).replace(/['’]/g, "'").replace(/\s+/g, " ").trim();
  const q = cleanCiqualQuery(ingredientName);
  const candidates = [];
  if (fullNorm) candidates.push(fullNorm);
  if (q && q !== fullNorm) candidates.push(q);
  const singQ = q.split(" ").map(ciqualSingularizeWord).join(" ").trim();
  if (singQ && !candidates.includes(singQ)) candidates.push(singQ);

  for (const cand of candidates) {
    if (!cand) continue;
    // 1. Exact match on full name or head (before comma)
    let exact = CIQUAL_INDEX.find(it => it.norm === cand || it.head === cand);
    if (exact) return exact.row;

    // 2. Starts with ingredient name (prefer shorter CIQUAL names, e.g. "Aubergine, crue")
    const starts = CIQUAL_INDEX.filter(it =>
      it.head.startsWith(cand + " ") || it.norm.startsWith(cand + ",") || it.norm.startsWith(cand + " ")
    );
    if (starts.length) {
      starts.sort((a, b) => a.norm.length - b.norm.length);
      return starts[0].row;
    }
  }

  // 3. Contains query (prefer head match, then shortest name)
  const qWords = singQ.split(" ").filter(w => w.length >= 3);
  if (qWords.length) {
    const allInHead = CIQUAL_INDEX.filter(it =>
      qWords.every(w => it.headWords.includes(w) || it.head.includes(w))
    );
    if (allInHead.length) {
      allInHead.sort((a, b) => a.norm.length - b.norm.length);
      return allInHead[0].row;
    }

    // 4. First meaningful word fallback (prefer exact head word match)
    const fw = qWords[0];
    if (fw && fw.length >= 3) {
      const fwHead = CIQUAL_INDEX.filter(it => it.headWords[0] === fw || it.head.startsWith(fw + " ") || it.head === fw);
      if (fwHead.length) {
        fwHead.sort((a, b) => a.norm.length - b.norm.length);
        return fwHead[0].row;
      }
      const fwAny = CIQUAL_INDEX.filter(it => it.norm.includes(fw));
      if (fwAny.length) {
        fwAny.sort((a, b) => a.norm.length - b.norm.length);
        return fwAny[0].row;
      }
    }
  }
  return null;
}

function calculateRecipeNutrition(recipe) {
  const totals = {
    kcal: 0, carbs: 0, prot: 0, fat: 0, sat_fat: 0,
    poly_fat: 0, mono_fat: 0, chol: 0, sodium: 0,
    potassium: 0, fiber: 0, sugars: 0,
    vit_a: 0, vit_c: 0, vit_d: 0, vit_e: 0,
    calcium: 0, iron: 0
  };
  let matchedCount = 0;
  const list = recipe.ingredients || [];
  for (const ing of list) {
    const grams = estimateGrams(ing.qty, ing.unit, ing.name);
    if (!grams) continue;
    const row = matchCiqualFood(ing.name);
    if (row) {
      matchedCount++;
      const factor = grams / 100;
      totals.kcal += (row.k || 0) * factor;
      totals.carbs += (row.c || 0) * factor;
      totals.prot += (row.p || 0) * factor;
      totals.fat += (row.f || 0) * factor;
      totals.sat_fat += (row.sa || 0) * factor;
      totals.poly_fat += (row.po || 0) * factor;
      totals.mono_fat += (row.mo || 0) * factor;
      totals.chol += (row.ch || 0) * factor;
      totals.sodium += (row.na || 0) * factor;
      totals.potassium += (row.ka || 0) * factor;
      totals.fiber += (row.fi || 0) * factor;
      totals.sugars += (row.su || 0) * factor;
      totals.vit_a += (row.va || 0) * factor;
      totals.vit_c += (row.vc || 0) * factor;
      totals.vit_d += (row.vd || 0) * factor;
      totals.vit_e += (row.ve || 0) * factor;
      totals.calcium += (row.ca || 0) * factor;
      totals.iron += (row.fe || 0) * factor;
    } else {
      const p100 = getProteinPer100g(ing.name);
      totals.prot += (grams * p100) / 100;
    }
  }
  const servings = getServingsCount(recipe.servings);
  const per = {};
  for (const k of Object.keys(totals)) {
    per[k] = totals[k] / servings;
  }
  return { total: totals, perServing: per, servings, matchedCount, totalIngredients: list.length };
}

async function openNutritionModal(recipeId) {
  const recipe = state.recipes.find(r => r.id === recipeId);
  if (!recipe) return;
  const modal = document.getElementById("nutrition-modal");
  const titleEl = document.getElementById("nutrition-modal-title");
  const subEl = document.getElementById("nutrition-modal-subtitle");
  const rowsEl = document.getElementById("nutrition-rows");
  if (!modal || !rowsEl) return;

  if (!CIQUAL_INDEX || !CIQUAL_INDEX.length) {
    if (subEl) subEl.textContent = "Chargement de la base CIQUAL 2025...";
    await loadCiqualTable();
  }

  const nut = calculateRecipeNutrition(recipe);
  const p = nut.perServing;
  if (titleEl) titleEl.textContent = recipe.title;
  if (subEl) {
    if (CIQUAL_LOAD_ERROR && nut.matchedCount === 0) {
      subEl.textContent = `Par personne (${nut.servings} pers.) · ⚠️ ${CIQUAL_LOAD_ERROR}`;
    } else {
      subEl.textContent = `Par personne (${nut.servings} pers.) · ${nut.matchedCount}/${nut.totalIngredients} ingrédient(s) trouvés dans CIQUAL 2025`;
    }
  }

  const fmt = (v, d = 0) => {
    if (!v || isNaN(v)) return "0";
    return d > 0 ? v.toFixed(d).replace(".", ",") : String(Math.round(v));
  };
  const pct = (v, ref) => (ref > 0 ? ` <span class="nutrition-pct">(${Math.round((v / ref) * 100)}%)</span>` : "");

  const rows = [
    { label: "Calories", val: `${fmt(p.kcal)} kcal`, pct: pct(p.kcal, 2000) },
    { label: "Glucides", val: `${fmt(p.carbs, 1)} g`, pct: pct(p.carbs, 260) },
    { label: "Protéines", val: `${fmt(p.prot, 1)} g`, pct: pct(p.prot, 50) },
    { label: "Lipides", val: `${fmt(p.fat, 1)} g`, pct: pct(p.fat, 70) },
    { label: "Lipides saturés", val: `${fmt(p.sat_fat, 1)} g`, pct: pct(p.sat_fat, 20), sub: true },
    { label: "Graisses polyinsaturées", val: `${fmt(p.poly_fat, 1)} g`, pct: "", sub: true },
    { label: "Graisses monoinsaturées", val: `${fmt(p.mono_fat, 1)} g`, pct: "", sub: true },
    { label: "Cholestérol", val: `${fmt(p.chol)} mg`, pct: pct(p.chol, 300) },
    { label: "Sodium", val: `${fmt(p.sodium)} mg`, pct: pct(p.sodium, 2400) },
    { label: "Potassium", val: `${fmt(p.potassium)} mg`, pct: pct(p.potassium, 3500) },
    { label: "Fibres", val: `${fmt(p.fiber, 1)} g`, pct: pct(p.fiber, 25) },
    { label: "Sucres", val: `${fmt(p.sugars, 1)} g`, pct: pct(p.sugars, 90) },
    { label: "Vitamine A", val: `${fmt(p.vit_a)} µg`, pct: pct(p.vit_a, 800) },
    { label: "Vitamine C", val: `${fmt(p.vit_c, 1)} mg`, pct: pct(p.vit_c, 80) },
    { label: "Vitamine D", val: `${fmt(p.vit_d, 1)} µg`, pct: pct(p.vit_d, 5) },
    { label: "Vitamine E", val: `${fmt(p.vit_e, 1)} mg`, pct: pct(p.vit_e, 12) },
    { label: "Calcium", val: `${fmt(p.calcium)} mg`, pct: pct(p.calcium, 800) },
    { label: "Fer", val: `${fmt(p.iron, 1)} mg`, pct: pct(p.iron, 14) },
  ];

  rowsEl.innerHTML = rows.map(r => `
    <div class="nutrition-row${r.sub ? " is-sub" : ""}">
      <span class="nutrition-label">${r.label}</span>
      <span class="nutrition-val">${r.val}${r.pct}</span>
    </div>
  `).join("");

  modal.classList.remove("hidden");
}


// --- SCAN PHOTO DE RECETTE (V10.15) ---
function compressRecipeImageFile(file, maxSide = 1400, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({ dataUrl, base64: dataUrl.split(",")[1] || "" });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function applyParsedRecipeToForm(data) {
  if (!data || typeof data !== "object") return;
  const titleEl = document.getElementById("new-title");
  if (titleEl && data.title) titleEl.value = String(data.title).trim();

  const prepTotal = Number(data.prep_minutes || 0);
  const cookTotal = Number(data.cook_minutes || 0);
  const prepH = document.getElementById("new-prep-h");
  const prepM = document.getElementById("new-prep-m");
  const cookH = document.getElementById("new-cook-h");
  const cookM = document.getElementById("new-cook-m");
  if (prepH && prepM && prepTotal > 0) {
    prepH.value = Math.floor(prepTotal / 60);
    prepM.value = prepTotal % 60;
  }
  if (cookH && cookM && cookTotal > 0) {
    cookH.value = Math.floor(cookTotal / 60);
    cookM.value = cookTotal % 60;
  }

  const ingEl = document.getElementById("new-ingredients");
  if (ingEl && Array.isArray(data.ingredients) && data.ingredients.length) {
    ingEl.value = data.ingredients.map(item => {
      if (typeof item === "string") return item;
      const qty = item.quantity ?? item.qty ?? "1";
      const unit = item.unit ?? "portion";
      const name = item.name ?? "";
      return `${qty} | ${unit} | ${name}`;
    }).join("\n");
  }

  const stepsEl = document.getElementById("new-steps");
  if (stepsEl && Array.isArray(data.steps) && data.steps.length) {
    stepsEl.value = data.steps.map(s => String(s).trim()).filter(Boolean).join("\n");
  }
}

function parseRawRecipeTextLocal(rawText) {
  const lines = String(rawText || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  const title = lines[0].replace(/^#+\s*/, "").slice(0, 120);
  const prepMatch = rawText.match(/pr[ée]paration[^0-9]*(\d+)\s*min/i);
  const cookMatch = rawText.match(/cuisson[^0-9]*(\d+)\s*min/i);
  const ingredients = [];
  const steps = [];
  for (const line of lines.slice(1)) {
    const stepMatch = line.match(/^(\d+)[.)\s]+(.+)/);
    if (stepMatch) {
      steps.push(stepMatch[2].trim());
      continue;
    }
    const qtyMatch = line.match(/^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|cl|l|cuill[èe]res?[^\s]*|pi[èe]ces?|carr[ée]s?|gousses?|botte|bouquet)?\s+(?:de |d'|du |des )?(.+)$/i);
    if (qtyMatch) {
      ingredients.push({
        quantity: qtyMatch[1].replace(",", "."),
        unit: (qtyMatch[2] || "pièce").trim(),
        name: qtyMatch[3].trim()
      });
    } else if (line.length < 90) {
      ingredients.push({ quantity: "1", unit: "portion", name: line });
    } else {
      steps.push(line);
    }
  }
  return {
    title,
    prep_minutes: prepMatch ? Number(prepMatch[1]) : 0,
    cook_minutes: cookMatch ? Number(cookMatch[1]) : 0,
    ingredients,
    steps
  };
}

(function initRecipePhotoScanner() {
  const SCAN_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/scan-recipe`;

  const setup = () => {
    const fileInput = document.getElementById("scan-recipe-file");
    const runBtn = document.getElementById("btn-scan-recipe-run");
    const parseBtn = document.getElementById("btn-parse-raw-text");
    const previewWrap = document.getElementById("scan-recipe-preview-wrap");
    const previewImg = document.getElementById("scan-recipe-preview");
    const rawTextEl = document.getElementById("scan-raw-text");
    const statusEl = document.getElementById("scan-recipe-status");
    if (!fileInput || !runBtn) return;

    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    let scannedPayload = null;

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      setStatus("Compression de l'image...");
      runBtn.disabled = true;
      try {
        scannedPayload = await compressRecipeImageFile(file);
        if (previewImg) previewImg.src = scannedPayload.dataUrl;
        if (previewWrap) previewWrap.classList.remove("hidden");
        runBtn.disabled = false;
        setStatus("Photo prête. Clique sur « Analyser la photo ».");
      } catch (err) {
        console.error("[OMQ scan] image read error:", err);
        setStatus("Impossible de lire cette photo (format non supporté ?).");
      }
    });

    parseBtn?.addEventListener("click", () => {
      const parsed = parseRawRecipeTextLocal(rawTextEl?.value || "");
      if (!parsed) {
        setStatus("Colle d'abord du texte à découper.");
        return;
      }
      applyParsedRecipeToForm(parsed);
      setStatus("Formulaire pré-rempli (vérifie avant d'enregistrer).");
    });

    runBtn.addEventListener("click", async () => {
      if (!scannedPayload?.base64) {
        setStatus("Prends ou choisis d'abord une photo.");
        return;
      }
      runBtn.disabled = true;
      setStatus("Analyse en cours...");
      try {
        const resp = await fetch(SCAN_FUNCTION_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": `Bearer ${SUPABASE_ANON_KEY}`
          },
          body: JSON.stringify({
            imageBase64: scannedPayload.base64,
            mimeType: "image/jpeg"
          })
        });
        const json = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          const apiMsg = json?.error || json?.message || `HTTP ${resp.status}`;
          setStatus(`Erreur serveur : ${apiMsg}`);
          return;
        }
        const parsed = json?.recipe && typeof json.recipe === "object" ? json.recipe : json;
        if (!parsed || typeof parsed !== "object") {
          setStatus("Réponse invalide du serveur.");
          return;
        }
        applyParsedRecipeToForm(parsed);
        setStatus("Recette extraite ! Vérifie et clique sur Enregistrer.");
      } catch (err) {
        console.error("[OMQ scan] proxy error:", err);
        setStatus("Service de scan indisponible (vérifie la Edge Function Supabase ou colle le texte).");
      } finally {
        runBtn.disabled = false;
      }
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();


(function setupDietBadgeTooltips() {
  let bubble = null;
  let hideTimer = null;

  function ensureBubble() {
    if (bubble) return bubble;
    bubble = document.createElement("div");
    bubble.id = "omq-badge-tooltip";
    bubble.className = "omq-badge-tooltip";
    bubble.setAttribute("role", "tooltip");
    document.body.appendChild(bubble);
    return bubble;
  }

  function showForBadge(btn) {
    const text = btn?.dataset?.tip;
    if (!text) return;
    const el = ensureBubble();
    el.textContent = text;
    el.classList.add("is-visible");

    const rect = btn.getBoundingClientRect();
    const pad = 8;
    el.style.left = "0px";
    el.style.top = "0px";
    const bRect = el.getBoundingClientRect();

    let left = rect.left + rect.width / 2 - bRect.width / 2;
    left = Math.max(pad, Math.min(window.innerWidth - bRect.width - pad, left));

    let top = rect.top - bRect.height - 8;
    if (top < pad) {
      top = rect.bottom + 8;
    }

    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      el.classList.remove("is-visible");
    }, 3200);
  }

  function hideBubble() {
    clearTimeout(hideTimer);
    bubble?.classList.remove("is-visible");
  }

  document.addEventListener("mouseover", (e) => {
    const btn = e.target.closest?.(".diet-icon-badge");
    if (btn) showForBadge(btn);
  });

  document.addEventListener("mouseout", (e) => {
    const btn = e.target.closest?.(".diet-icon-badge");
    if (btn && !btn.contains(e.relatedTarget)) hideBubble();
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest?.(".diet-icon-badge");
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      showForBadge(btn);
      return;
    }
    hideBubble();
  }, true);
})();
