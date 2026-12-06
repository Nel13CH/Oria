const get = id => document.getElementById(id);
const views = [...document.querySelectorAll("[data-view]")];
const mobileLayout = window.matchMedia("(max-width: 860px)");
const pages = {
  aujourdhui: "Aujourd’hui",
  planning: "Planning",
  courses: "Liste de courses",
  foyer: "Foyer",
  bulle: "Mode Bulle",
  preferences: "Préférences",
};
const schoolItems = ["Papier cartonné", "Feutres"];
const startingItems = ["Lait", "Tomates", "Pâtes"];
const defaultSettings = { mode: "soir", morning: "07:30", evening: "20:00" };
const profileKey = "oria-maquette-profil-v1";
const householdTypes = {
  seul: "Je vis seul·e",
  couple: "Je vis en couple",
  "parent-solo": "Parent solo",
  partage: "Colocation ou foyer partagé",
  autre: "Autre foyer",
};
const familyPaths = { naissance: "Grossesse et naissance", bebe: "Premiers mois avec bébé" };
function readProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey));
    if (typeof saved?.profile?.name === "string" && typeof saved.settings?.mode === "string") return saved;
  } catch {
    // L’inscription reste utilisable quand le stockage du navigateur est indisponible.
  }
  return null;
}

const savedProfile = readProfile();
const state = {
  page: "aujourdhui",
  digest: "soir",
  plan: null,
  profile: savedProfile?.profile ?? null,
  settings: { ...defaultSettings, ...savedProfile?.settings },
  extraItems: [],
  checked: new Set(),
};

function markActivePage(page) {
  const insideFoyer = page === "courses" || (mobileLayout.matches && page === "bulle");
  const primaryPage = insideFoyer ? "foyer" : page;
  for (const button of document.querySelectorAll(".navigation [data-route]")) {
    if (button.dataset.route === primaryPage) button.setAttribute("aria-current", page === primaryPage ? "page" : "location");
    else button.removeAttribute("aria-current");
  }
}

function navigate(page) {
  if (state.page !== page) stopReading();
  if (state.page === "bulle" && page !== "bulle") stopBubble();
  if (mobileLayout.matches) setNotice(false);
  state.page = page;
  for (const view of views) view.hidden = view.dataset.view !== page;
  markActivePage(page);
  get("currentPage").textContent = pages[page];
  window.scrollTo(0, 0);
}

for (const button of document.querySelectorAll("[data-route]")) {
  button.addEventListener("click", () => {
    navigate(button.dataset.route);
    const target = button.dataset.focus;
    if (target) get(target).focus({ preventScroll: true });
  });
}

const timeLabel = time => time.replace(":", " h ");
function setNotice(open) {
  get("notice").hidden = !open;
  get("openNotice").setAttribute("aria-expanded", String(open));
  get("openMobileNotice").setAttribute("aria-expanded", String(open));
}
function setUnreadNotice(unread) {
  for (const dot of document.querySelectorAll("[data-notice-dot]")) dot.hidden = !unread;
  get("openMobileNotice").setAttribute("aria-label", unread ? "Notifications, 1 nouveau point" : "Notifications");
}

function showDigest(next, showNotice = true) {
  stopReading();
  state.digest = next;
  renderDigest();
  renderAgenda();
  const { mode, morning, evening } = state.settings;
  const isMorning = next === "matin";
  get("noticeText").textContent = isMorning
    ? "Les priorités de ta journée, récapitulées à " + timeLabel(morning) + "."
    : "Oria a préparé un ajustement pour demain à " + timeLabel(evening) + ".";
  setUnreadNotice(mode !== "ouverture");
  setNotice(showNotice && mode !== "ouverture" && !mobileLayout.matches);
}
get("openNotice").addEventListener("click", () => setNotice(get("notice").hidden));
get("openMobileNotice").addEventListener("click", () => {
  const open = get("notice").hidden;
  setNotice(open);
  if (open) get("readNotice").focus({ preventScroll: true });
});
get("closeMobileNotice").addEventListener("click", () => {
  setNotice(false);
  get("openMobileNotice").focus({ preventScroll: true });
});
get("readNotice").addEventListener("click", () => {
  setNotice(false);
  setUnreadNotice(false);
  navigate("aujourdhui");
  get("reviewPlan").focus({ preventScroll: true });
});
mobileLayout.addEventListener("change", () => {
  setNotice(false);
  markActivePage(state.page);
});

const settings = get("settingsForm");
function showTimeFields(form) {
  const { mode, morning, evening } = form.elements;
  morning.disabled = mode.value !== "matin" && mode.value !== "les-deux";
  evening.disabled = mode.value !== "soir" && mode.value !== "les-deux";
  form.querySelector('[data-time="morning"]').hidden = morning.disabled;
  form.querySelector('[data-time="evening"]').hidden = evening.disabled;
}
function readSettings(form) {
  return {
    mode: form.elements.mode.value,
    morning: form.elements.morning.value || state.settings.morning,
    evening: form.elements.evening.value || state.settings.evening,
  };
}
function fillSettings(form, values) {
  form.elements.mode.value = values.mode;
  form.elements.morning.value = values.morning;
  form.elements.evening.value = values.evening;
  showTimeFields(form);
}
function saveProfile() {
  try {
    localStorage.setItem(profileKey, JSON.stringify({ profile: state.profile, settings: state.settings }));
  } catch {
    // Les choix s’appliquent aussi à la session en cours.
  }
}
settings.addEventListener("change", () => showTimeFields(settings));
settings.addEventListener("submit", event => {
  event.preventDefault();
  state.settings = readSettings(settings);
  saveProfile();
  navigate("aujourdhui");
  showDigest(state.settings.mode === "matin" ? "matin" : "soir");
});
get("switchDigest").addEventListener("click", () => {
  showDigest(state.digest === "matin" ? "soir" : "matin");
});

function timeline(container, entries) {
  container.replaceChildren(...entries.map(([time, title, detail]) => {
    const row = document.createElement("li");
    const hour = document.createElement("time");
    hour.dateTime = time;
    hour.textContent = timeLabel(time);
    const text = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = title;
    text.append(name);
    if (detail) {
      const note = document.createElement("small");
      note.textContent = detail;
      text.append(note);
    }
    row.append(hour, text);
    return row;
  }));
}

function renderAgenda() {
  const added = state.plan?.addItems;
  const delayed = state.plan?.delayTask;
  const tonight = [
    ["19:30", "Dîner", ""],
    ["20:15", "Vérifier la liste de courses", added ? "Matériel pour l’école inclus" : ""],
  ];
  if (!delayed) tonight.push(["20:30", "Dossier administratif", "À traiter ce soir"]);
  const tomorrow = [
    ["08:30", "Matériel à l’école", "Papier cartonné et feutres"],
    ["10:30", "Rendez-vous de suivi", "Importé depuis l’agenda"],
  ];
  if (get("babyActivity").checked) tomorrow.push(["16:30", "Lire un livre d’images avec bébé", "Moment ajouté depuis Foyer"]);
  if (delayed) tomorrow.push(["18:00", "Dossier administratif", "Report validé"]);
  const isMorning = state.digest === "matin";
  get("topDate").textContent = isMorning ? "Mercredi 9 décembre" : "Mardi 8 décembre";
  get("agendaPeriod").textContent = isMorning ? "Mercredi 9 décembre" : "Ce soir et demain";
  get("appointmentDate").textContent = isMorning ? "Aujourd’hui · 10 h 30" : "Demain · 10 h 30";
  get("tonightPanel").hidden = isMorning;
  get("nextDayTitle").textContent = isMorning ? "Aujourd’hui" : "Demain";
  timeline(get("tonightSchedule"), tonight);
  timeline(get("tomorrowSchedule"), tomorrow);
  if (!delayed) tonight.pop();
  const summary = isMorning ? tomorrow : [...tonight, tomorrow[0], delayed ? tomorrow.at(-1) : tomorrow[1]];
  timeline(get("todayTimeline"), summary);
}
get("babyActivity").addEventListener("change", renderAgenda);
get("appointmentBag").addEventListener("change", renderDigest);

const itemKey = item => item.toLocaleLowerCase("fr").normalize("NFC");
function shoppingItems() {
  const list = [...startingItems, ...(state.plan?.addItems ? schoolItems : []), ...state.extraItems];
  return [...new Map(list.map(item => [itemKey(item), item])).values()];
}
function updateShoppingCount() {
  const remaining = shoppingItems().filter(item => !state.checked.has(itemKey(item))).length;
  const label = remaining === 0 ? "Tout est coché" : remaining === 1 ? "1 article à prévoir" : remaining + " articles à prévoir";
  get("shoppingCount").textContent = label;
  get("shoppingServiceCount").textContent = label;
}
function renderShopping() {
  const list = get("shoppingList");
  list.replaceChildren(...shoppingItems().map(item => {
    const row = document.createElement("li");
    const label = document.createElement("label");
    label.className = "check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = itemKey(item);
    checkbox.checked = state.checked.has(checkbox.value);
    const name = document.createElement("span");
    name.textContent = item;
    label.append(checkbox, name);
    if (state.plan?.addItems && schoolItems.some(name => itemKey(name) === itemKey(item))) {
      const source = document.createElement("small");
      source.textContent = "École";
      label.append(source);
    }
    row.append(label);
    return row;
  }));
  updateShoppingCount();
}
get("shoppingList").addEventListener("change", event => {
  const checkbox = event.target;
  if (checkbox.checked) state.checked.add(checkbox.value);
  else state.checked.delete(checkbox.value);
  updateShoppingCount();
});
get("addShopping").addEventListener("submit", event => {
  event.preventDefault();
  const field = get("newItem");
  const item = field.value.replace(/\s+/gu, " ").trim();
  if (!item) return;
  if (!shoppingItems().some(existing => itemKey(existing) === itemKey(item))) {
    state.extraItems.push(item);
    renderShopping();
  }
  field.value = "";
  field.focus();
});

const adjustment = get("adjustPlan");
const planActions = get("planActions");
const reviewActions = get("reviewActions");
function currentDigest() {
  if (state.digest === "matin") return dailyDigests.morning;
  const plan = state.plan;
  if (!plan) return dailyDigests.draft;
  if (plan.addItems && plan.delayTask) return dailyDigests.confirmed;
  if (plan.addItems) return dailyDigests.shopping;
  if (plan.delayTask) return dailyDigests.schedule;
  return dailyDigests.unchanged;
}

function showAvatar(speaking) {
  get("heroAvatar").src = speaking || !state.plan ? "assets/oria-accueil.webp" : "assets/oria-calme.webp";
}

function renderDigest() {
  const plan = state.plan;
  const { mode, morning, evening } = state.settings;
  const isMorning = state.digest === "matin";
  const heading = isMorning ? "Point du matin" : "Point du soir";
  const schedule = mode === "ouverture" ? "à l’ouverture" : timeLabel(isMorning ? morning : evening);
  get("digestTime").textContent = heading + " · " + schedule;
  get("todayTitle").textContent = isMorning ? "Ton point du matin" : "Ton point du soir";
  get("reviewLabel").textContent = isMorning ? "Voir les priorités" : "Voir le plan";
  get("switchDigest").hidden = mode !== "les-deux";
  get("switchDigest").textContent = isMorning ? "Revenir à la veille" : "Simuler le lendemain matin";
  get("proposal").hidden = isMorning;
  get("morningPriorities").hidden = !isMorning;
  get("morningSchool").textContent = plan?.addItems
    ? "Papier cartonné et feutres figurent dans ta liste de courses."
    : "Papier cartonné et feutres à préparer avant le départ.";
  get("morningAppointment").textContent = get("appointmentBag").checked
    ? "Le carnet et tes questions sont prêts."
    : "Pense au carnet et à tes questions.";

  get("digestLead").textContent = currentDigest().text;
  showAvatar(hero.classList.contains("is-speaking"));
  get("planStatus").textContent = plan ? "Ton choix a été enregistré" : "2 propositions à vérifier";
  const shoppingStatus = get("shoppingStatus");
  shoppingStatus.textContent = plan ? (plan.addItems ? "Ajouté" : "Liste conservée") : "Proposé";
  shoppingStatus.classList.toggle("done", Boolean(plan?.addItems));
  const taskStatus = get("taskStatus");
  taskStatus.textContent = plan ? (plan.delayTask ? "Report validé" : "Maintenu") : "Proposé";
  taskStatus.classList.toggle("done", Boolean(plan?.delayTask));
  planActions.hidden = Boolean(plan) || !adjustment.hidden;
  reviewActions.hidden = !plan || !adjustment.hidden;
  get("planShoppingLink").hidden = !plan?.addItems;
}

function applyPlan(addItems, delayTask) {
  stopReading();
  state.plan = { addItems, delayTask };
  adjustment.hidden = true;
  renderDigest();
  renderAgenda();
  renderShopping();
  reviewActions.querySelector("button").focus();
}
function editPlan() {
  adjustment.elements.addItems.checked = state.plan?.addItems ?? true;
  adjustment.elements.delayTask.checked = state.plan?.delayTask ?? true;
  adjustment.hidden = false;
  renderDigest();
  adjustment.elements.addItems.focus();
}
get("applyPlan").addEventListener("click", () => applyPlan(true, true));
get("editPlan").addEventListener("click", editPlan);
get("adjustAgain").addEventListener("click", editPlan);
get("cancelEdit").addEventListener("click", () => {
  adjustment.hidden = true;
  renderDigest();
  get(state.plan ? "adjustAgain" : "editPlan").focus();
});
adjustment.addEventListener("submit", event => {
  event.preventDefault();
  applyPlan(adjustment.elements.addItems.checked, adjustment.elements.delayTask.checked);
});
get("reviewPlan").addEventListener("click", () => {
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  const isMorning = state.digest === "matin";
  const card = get(isMorning ? "morningPriorities" : "proposal");
  card.scrollIntoView({ behavior, block: "nearest" });
  let control = card.querySelector("button");
  if (!isMorning) control = adjustment.hidden ? get(state.plan ? "adjustAgain" : "applyPlan") : adjustment.elements.addItems;
  control.focus({preventScroll: true});
});

let spokenPoint = null;
const hero = document.querySelector(".hero");
const heroMouth = get("heroMouth");
let mouthFrame = 0;

function pauseArticulation() {
  cancelAnimationFrame(mouthFrame);
  heroMouth.dataset.shape = "closed";
  hero.classList.remove("is-speaking");
  showAvatar(false);
}

function animateArticulation(point) {
  if (spokenPoint !== point) return;
  updateMouth(point, heroMouth);
  mouthFrame = requestAnimationFrame(() => animateArticulation(point));
}

function updateMouth(point, target) {
  const time = point.audio.currentTime * 1000;
  while (point.cursor + 1 < point.cues.length && point.cues[point.cursor + 1][0] <= time) {
    point.cursor += 1;
  }
  const shape = point.cues[point.cursor][1];
  if (target.dataset.shape !== shape) target.dataset.shape = shape;
  return shape;
}

function stopReading() {
  const point = spokenPoint;
  spokenPoint = null;
  if (point) point.audio.pause();
  pauseArticulation();
  get("listen").setAttribute("aria-pressed", "false");
  get("listenLabel").textContent = "Écouter Oria";
  get("voiceStatus").hidden = true;
}

get("listen").addEventListener("click", () => {
  if (spokenPoint) {
    stopReading();
    return;
  }
  const { file, cues } = currentDigest();
  const audio = new Audio(file);
  const point = { audio, cues, cursor: 0 };
  spokenPoint = point;
  get("listen").setAttribute("aria-pressed", "true");
  get("listenLabel").textContent = "Arrêter";
  get("voiceStatus").hidden = true;
  audio.onplaying = () => {
    if (spokenPoint !== point) return;
    cancelAnimationFrame(mouthFrame);
    hero.classList.add("is-speaking");
    showAvatar(true);
    animateArticulation(point);
  };
  audio.onwaiting = () => {
    if (spokenPoint === point) pauseArticulation();
  };
  audio.onended = () => {
    if (spokenPoint === point) stopReading();
  };
  const reportFailure = () => {
    if (spokenPoint !== point) return;
    stopReading();
    get("voiceStatus").textContent = "Impossible de lire la voix d’Oria. Tu peux réessayer.";
    get("voiceStatus").hidden = false;
  };
  audio.onerror = reportFailure;
  audio.play().catch(reportFailure);
});

const phonePreview = get("phonePreview");
const phoneFrame = get("phoneFrame");
for (const button of document.querySelectorAll("[data-open-phone-preview]")) {
  button.addEventListener("click", () => {
    stopReading();
    stopBubble();
    phoneFrame.src = get("enrollment").hidden ? "point-du-soir.html" : "point-du-soir.html?inscription=1";
    phonePreview.showModal();
  });
}
phonePreview.addEventListener("close", () => phoneFrame.removeAttribute("src"));

const bubble = get("bubble");
const bubbleMouth = get("bubbleMouth");
const bubbleIntro = {
  respiration: ["Respiration guidée", "Prends une minute pour souffler.", "Suis le rythme de la bulle et la voix d’Oria, ou respire à ton rythme."],
  detente: ["Détente guidée", "Relâche les épaules.", "Une pause de 50 secondes pour détendre le haut du corps avec Oria."],
  ancrage: ["Ancrage assis", "Reviens à tes appuis.", "Une courte pause pour sentir le contact de tes pieds avec le sol."],
};
const landscapes = {
  lac: { title: "Lac au crépuscule", alt: "Un lac alpin reflète des montagnes et un ciel lavande.", sound: "piano" },
  mer: { title: "Bord de mer", alt: "De petites vagues arrivent sur une plage au coucher du soleil.", sound: "vagues" },
};
let bubbleMode = "respiration";
let relaxExercise = "detente";
let guide = null;
let guideFrame = 0;
let ambience = null;

function selectedGuide() {
  return bubbleMode === "detente" ? relaxExercise : bubbleMode;
}

function showBubbleVoice(speaking) {
  bubble.classList.toggle("is-speaking", speaking);
}

function haltGuideAnimation() {
  cancelAnimationFrame(guideFrame);
  bubble.classList.remove("breathing");
  showBubbleVoice(false);
}

function resetGuide(finished = false) {
  const previous = guide;
  guide = null;
  previous?.audio.pause();
  haltGuideAnimation();
  const intro = bubbleIntro[selectedGuide()];
  if (!intro) return;
  get("bubbleCategory").textContent = intro[0];
  get("breathPhase").textContent = finished ? "Ta pause est terminée." : intro[1];
  get("breathDetail").textContent = finished ? "Reprends tranquillement à ton rythme." : intro[2];
  get("toggleBreathing").textContent = finished ? "Recommencer" : "Commencer";
  get("resetBubbleGuide").hidden = true;
  get("bubbleTime").hidden = true;
  get("bubbleAudioStatus").hidden = true;
}

function updateGuide(point) {
  if (guide !== point || point.audio.paused) return;
  const time = point.audio.currentTime;
  while (point.step + 1 < point.steps.length && point.steps[point.step + 1][0] <= time) {
    point.step += 1;
    get("breathDetail").textContent = point.steps[point.step][1];
  }
  const breathing = bubbleMode === "respiration" && time >= 8 && time < 57;
  if (breathing && !bubble.classList.contains("breathing")) {
    bubble.style.setProperty("--breath-offset", `-${(time - 8) % 10}s`);
  }
  bubble.classList.toggle("breathing", breathing);
  const shape = updateMouth(point, bubbleMouth);
  const next = point.cues[point.cursor + 1]?.[0] ?? Infinity;
  const isNarrating = shape !== "closed" || next - time * 1000 < 200;
  showBubbleVoice(!point.audio.muted && isNarrating);
  get("bubbleTime").textContent = `${Math.max(0, Math.ceil(point.duration - time))} s restantes`;
  guideFrame = requestAnimationFrame(() => updateGuide(point));
}

function showGuideError(point) {
  if (guide !== point) return;
  resetGuide();
  const status = get("bubbleAudioStatus");
  status.textContent = "La séance audio n’a pas pu démarrer. Tu peux réessayer.";
  status.hidden = false;
}

function prepareGuide() {
  const session = bubbleSessions[selectedGuide()];
  const audio = new Audio(session.file);
  audio.muted = !get("bubbleVoice").checked;
  const point = { ...session, audio, cursor: 0, step: 0 };
  audio.onplaying = () => {
    if (guide !== point) return;
    cancelAnimationFrame(guideFrame);
    get("toggleBreathing").textContent = "Mettre en pause";
    get("breathPhase").textContent = bubbleMode === "respiration" ? "Respire avec Oria" : bubbleIntro[selectedGuide()][1];
    get("breathDetail").textContent = point.steps[point.step][1];
    get("resetBubbleGuide").hidden = false;
    get("bubbleTime").hidden = false;
    updateGuide(point);
  };
  audio.onpause = () => {
    if (guide !== point || audio.ended) return;
    haltGuideAnimation();
    get("toggleBreathing").textContent = "Reprendre";
  };
  audio.onwaiting = () => {
    if (guide === point) haltGuideAnimation();
  };
  audio.onended = () => {
    if (guide === point) resetGuide(true);
  };
  audio.onerror = () => showGuideError(point);
  return point;
}

get("toggleBreathing").addEventListener("click", () => {
  if (guide && !guide.audio.paused) {
    guide.audio.pause();
    return;
  }
  const point = guide ?? prepareGuide();
  guide = point;
  point.audio.play().catch(error => {
    if (error.name !== "AbortError") showGuideError(point);
  });
});
get("resetBubbleGuide").addEventListener("click", () => resetGuide());
get("bubbleVoice").addEventListener("change", event => {
  if (guide) guide.audio.muted = !event.target.checked;
});
get("floatingView").addEventListener("change", event => bubble.classList.toggle("floating", event.target.checked));

function stopAmbience() {
  ambience?.pause();
  ambience = null;
  get("ambienceButtonLabel").textContent = "Écouter";
  get("ambienceStatus").hidden = true;
}
function stopBubble() {
  resetGuide();
  stopAmbience();
}

for (const button of document.querySelectorAll("[data-bubble-mode]")) {
  button.addEventListener("click", () => {
    if (bubbleMode === button.dataset.bubbleMode) return;
    stopBubble();
    bubbleMode = button.dataset.bubbleMode;
    bubble.hidden = bubbleMode === "paysages";
    get("bubbleLandscapes").hidden = !bubble.hidden;
    get("relaxExercises").hidden = bubbleMode !== "detente";
    for (const option of document.querySelectorAll("[data-bubble-mode]")) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    resetGuide();
  });
}
for (const button of document.querySelectorAll("[data-relax-exercise]")) {
  button.addEventListener("click", () => {
    if (relaxExercise === button.dataset.relaxExercise) return;
    relaxExercise = button.dataset.relaxExercise;
    resetGuide();
    for (const option of document.querySelectorAll("[data-relax-exercise]")) {
      option.setAttribute("aria-pressed", String(option === button));
    }
  });
}

for (const button of document.querySelectorAll("[data-landscape]")) {
  button.addEventListener("click", () => {
    const key = button.dataset.landscape;
    const landscape = landscapes[key];
    get("landscapeImage").src = `assets/bulle-${key}.webp`;
    get("landscapeImage").alt = landscape.alt;
    get("landscapeTitle").textContent = landscape.title;
    get("ambienceTrack").value = landscape.sound;
    get("toggleAmbience").disabled = false;
    stopAmbience();
    for (const option of document.querySelectorAll("[data-landscape]")) {
      option.setAttribute("aria-pressed", String(option === button));
    }
  });
}
get("ambienceTrack").addEventListener("change", event => {
  stopAmbience();
  get("toggleAmbience").disabled = !event.target.value;
});
get("toggleAmbience").addEventListener("click", () => {
  if (ambience && !ambience.paused) {
    ambience.pause();
    get("ambienceButtonLabel").textContent = "Reprendre";
    return;
  }
  const sound = ambience ?? new Audio(`assets/bulle-${get("ambienceTrack").value}.wav`);
  ambience = sound;
  sound.loop = true;
  get("ambienceStatus").hidden = true;
  get("ambienceButtonLabel").textContent = "Mettre en pause";
  sound.play().catch(error => {
    if (ambience !== sound || error.name === "AbortError") return;
    stopAmbience();
    const status = get("ambienceStatus");
    status.textContent = "Ce son n’a pas pu démarrer. Tu peux réessayer.";
    status.hidden = false;
  });
});

get("revision").addEventListener("submit", event => {
  event.preventDefault();
  const result = get("revisionResult");
  result.textContent = event.currentTarget.elements.answer.value === "56"
    ? "Bravo, 7 × 8 = 56."
    : "Essaie encore. Tu peux partir de 7 × 4 et doubler le résultat.";
  result.hidden = false;
});

const enrollment = get("enrollmentForm");
const enrollmentStages = [...enrollment.querySelectorAll("[data-enrollment-stage]")];
let enrollmentStage = 0;
let editingEnrollment = false;
const pointLabels = {
  soir: values => "Le soir à " + timeLabel(values.evening),
  matin: values => "Le matin à " + timeLabel(values.morning),
  "les-deux": values => "Le matin à " + timeLabel(values.morning) + " et le soir à " + timeLabel(values.evening),
  ouverture: () => "À l’ouverture de l’application",
};

function readEnrollment() {
  const { name, email, household, children, family } = enrollment.elements;
  return {
    name: name.value.trim(),
    email: email.value.trim(),
    household: household.value,
    children: Number(children.value),
    family: family.value,
  };
}
function childrenLabel(count) {
  if (!count) return "Sans enfant";
  if (count === 4) return "4 enfants ou plus";
  return count + (count === 1 ? " enfant" : " enfants");
}

function renderEnrollmentSummary() {
  const profile = readEnrollment();
  const values = readSettings(enrollment);
  const entries = [
    ["Prénom", profile.name],
    ["Adresse e-mail", profile.email],
    ["Foyer", householdTypes[profile.household]],
    ["Enfants à la maison", childrenLabel(profile.children)],
    ["Parcours", familyPaths[profile.family]],
    ["Point quotidien", pointLabels[values.mode](values)],
  ];
  get("enrollmentSummary").replaceChildren(...entries.filter(([, value]) => value).map(([label, value]) => {
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    const row = document.createElement("div");
    term.textContent = label;
    detail.textContent = value;
    row.append(term, detail);
    return row;
  }));
}

function showEnrollmentStage(index, focus = true) {
  enrollmentStage = index;
  const lastStage = index === enrollmentStages.length - 1;
  for (const [position, stage] of enrollmentStages.entries()) {
    stage.hidden = position !== index;
    stage.disabled = stage.hidden;
  }
  get("enrollmentProgress").value = index + 1;
  get("enrollmentStep").textContent = `${index + 1} sur ${enrollmentStages.length}`;
  get("enrollmentBack").hidden = index === 0;
  get("enrollmentContinue").textContent = lastStage ? "Entrer dans Oria" : "Continuer";
  if (lastStage) renderEnrollmentSummary();
  window.scrollTo(0, 0);
  if (focus) enrollmentStages[index].querySelector("h1").focus({ preventScroll: true });
}

function openEnrollment(editing = false, focus = true) {
  editingEnrollment = editing;
  stopReading();
  stopBubble();
  enrollment.reset();
  enrollment.elements.name.setCustomValidity("");
  const profile = state.profile;
  enrollment.elements.name.value = profile?.name ?? "";
  enrollment.elements.email.value = profile?.email ?? "";
  enrollment.elements.household.value = profile?.household ?? "";
  enrollment.elements.children.value = String(profile?.children ?? 0);
  enrollment.elements.family.value = profile?.family ?? "";
  fillSettings(enrollment, state.settings);
  get("enrollmentSkip").textContent = editing ? "Annuler" : "Voir la démo sans inscription";
  get("appWorkspace").hidden = true;
  get("enrollment").hidden = false;
  showEnrollmentStage(0, focus);
}

function renderProfile() {
  const profile = state.profile;
  get("houseTitle").textContent = profile?.name ? `Foyer de ${profile.name}` : "Foyer";
  get("houseProfile").textContent = profile?.household
    ? [householdTypes[profile.household], childrenLabel(profile.children), familyPaths[profile.family]].filter(Boolean).join(" · ")
    : "Les services d’Oria pour ton foyer.";
  get("birthJourney").open = profile?.family === "naissance";
  get("babyJourney").open = profile?.family === "bebe";
}

function revealApp(page) {
  get("enrollment").hidden = true;
  get("appWorkspace").hidden = false;
  navigate(page);
}

function finishEnrollment(profile, values) {
  state.profile = profile;
  state.settings = values;
  saveProfile();
  fillSettings(settings, values);
  renderProfile();
  revealApp("aujourdhui");
  showDigest(values.mode === "matin" ? "matin" : "soir", false);
  get("todayTitle").focus({ preventScroll: true });
}

enrollment.elements.name.addEventListener("input", () => enrollment.elements.name.setCustomValidity(""));
enrollment.addEventListener("change", () => showTimeFields(enrollment));
enrollment.addEventListener("submit", event => {
  event.preventDefault();
  if (enrollmentStage === 0 && !enrollment.elements.name.value.trim()) {
    enrollment.elements.name.setCustomValidity("Renseigne ton prénom pour continuer.");
    enrollment.elements.name.reportValidity();
    return;
  }
  if (enrollmentStage < enrollmentStages.length - 1) {
    showEnrollmentStage(enrollmentStage + 1);
    return;
  }
  finishEnrollment(readEnrollment(), readSettings(enrollment));
});
get("enrollmentBack").addEventListener("click", () => showEnrollmentStage(enrollmentStage - 1));
get("enrollmentSkip").addEventListener("click", () => {
  if (editingEnrollment) {
    revealApp("preferences");
    get("editEnrollment").focus({ preventScroll: true });
    return;
  }
  finishEnrollment(state.profile ?? { name: "", email: "", household: "", children: 0, family: "" }, state.settings);
});
get("editEnrollment").addEventListener("click", () => openEnrollment(true));

function restartDemo() {
  state.digest = "soir";
  state.plan = null;
  state.checked.clear();
  state.extraItems = [];
  adjustment.reset();
  adjustment.hidden = true;
  get("revision").reset();
  get("revisionResult").hidden = true;
  for (const field of document.querySelectorAll('[data-view="foyer"] input[type="checkbox"]')) field.checked = false;
  get("floatingView").checked = false;
  bubble.classList.remove("floating");
  get("noticeText").textContent = "Oria a préparé un ajustement pour demain.";
  setUnreadNotice(true);
  get("newItem").value = "";
  setNotice(false);
  renderDigest();
  renderAgenda();
  renderShopping();
  openEnrollment();
}
for (const button of document.querySelectorAll("[data-restart-demo]")) button.addEventListener("click", restartDemo);

fillSettings(settings, state.settings);
renderProfile();
renderDigest();
renderAgenda();
renderShopping();
resetGuide();
if (savedProfile && !new URLSearchParams(location.search).has("inscription")) {
  revealApp("aujourdhui");
  showDigest(state.settings.mode === "matin" ? "matin" : "soir", false);
} else {
  openEnrollment(false, false);
}
