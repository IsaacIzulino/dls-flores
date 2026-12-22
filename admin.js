const status = document.querySelector("#admin-status");
const login = document.querySelector("#admin-login");
const password = document.querySelector("#admin-password");
const catalog = document.querySelector("#admin-catalog");
const list = document.querySelector("#admin-list");
const editor = document.querySelector("#admin-editor");
const editorTitle = document.querySelector("#admin-editor-title");
const photo = document.querySelector("#admin-photo");
const preview = document.querySelector("#admin-photo-preview");
const saveStatus = document.querySelector("#admin-save-status");
const addFlower = document.querySelector("#admin-new");
const logout = document.querySelector("#admin-logout");
const welcome = document.querySelector("#welcome");
const search = document.querySelector("#search");
const reveal = document.querySelector("#reveal");
const cancel = document.querySelector("#cancel");
let dirty = false;
let lastIndex = 0;

function togglePassword(visible) {
  password.type = visible ? "text" : "password";
  reveal.setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
}
reveal.onclick = () => togglePassword(password.type === "password");

const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function filterFlowers() {
  const query = normalize(search.value.trim());
  for (const item of list.children) item.hidden = !normalize(item.textContent).includes(query);
  document.querySelector("#empty").hidden = !!list.querySelector("li:not([hidden])");
}
search.oninput = filterFlowers;
editor.oninput = () => {
  dirty = true;
  saveStatus.textContent = "";
};
function canLeave() {
  return !dirty || confirm("Descartar as alterações que ainda não foram salvas?");
}
window.addEventListener("beforeunload", event => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
});
cancel.onclick = () => {
  if (canLeave()) openEditor(lastIndex);
};

const priceFields = ["single", "trio", "quintet"];
const field = (name) => editor.elements.namedItem(name);
let flowers;
let version;
let selected;
let previewUrl;
// A nova foto ainda não está disponível no site enquanto a Vercel publica.
const pendingPhotos = new Map();
function photoSource(path) {
  return pendingPhotos.get(path) || path?.split("/").map(encodeURIComponent).join("/");
}

async function request(body) {
  const isLogin = body?.action === "login";
  const response = await fetch(isLogin ? "/api/login" : "/api/admin", body ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  } : { cache: "no-store" });
  if (isLogin && response.status === 429) {
    throw new Error("Limite de 5 tentativas de login atingido. Aguarde até 10 minutos e tente novamente.");
  }
  const data = await response.json().catch(() => {
    throw new Error("O painel está indisponível no momento. Tente novamente em instantes.");
  });
  if (!response.ok) {
    throw Object.assign(new Error(data.message), { status: response.status });
  }
  return data;
}

function showSessionError(error) {
  catalog.hidden = true;
  welcome.hidden = false;
  logout.hidden = true;
  login.hidden = false;
  status.textContent = error.message || "Não foi possível abrir o painel.";
}

function setPreview(file) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = file ? URL.createObjectURL(file) : undefined;
  const savedImage = flowers[selected]?.image;
  const source = previewUrl || photoSource(savedImage);
  preview.hidden = !source;
  document.querySelector("#photo-label").textContent = source ? "Trocar foto" : "Adicionar foto";
  if (source) preview.src = source;
  else preview.removeAttribute("src");
}

function openEditor(index) {
  selected = index;
  dirty = false;
  if (index !== null) lastIndex = index;
  document.querySelector("#mode").textContent = index === null ? "Adicionar ao catálogo" : "Editar flor";
  editor.reset();
  saveStatus.textContent = "";
  const flower = flowers[index];
  editorTitle.textContent = flower?.name || "Nova flor";
  field("name").value = flower?.name || "";
  field("alt").value = flower?.alt || "";
  field("illustrative").checked = Boolean(flower?.illustrative);
  priceFields.forEach((name) => { field(name).value = String(flower?.[name] ?? "").replace(".", ","); });
  photo.required = index === null;
  setPreview();
  [...list.querySelectorAll("button")].forEach((button, position) => {
    button.setAttribute("aria-pressed", String(position === index));
  });
}

function showCatalog(data, index = 0) {
  flowers = data.flowers;
  version = data.version;
  status.textContent = "";
  login.hidden = welcome.hidden = true;
  logout.hidden = false;
  search.value = "";
  togglePassword(false);
  catalog.hidden = false;
  list.replaceChildren(...flowers.map((flower, position) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const thumb = new Image();
    thumb.alt = "";
    thumb.src = photoSource(flower.image);
    button.append(thumb, flower.name);
    button.addEventListener("click", () => {
      if (position !== selected && !canLeave()) return;
      if (position !== selected) openEditor(position);
      if (matchMedia("(max-width: 900px)").matches) editor.scrollIntoView();
    });
    item.append(button);
    return item;
  }));
  filterFlowers();
  openEditor(index);
}

async function encodePhoto(file) {
  if (file.size > 20_000_000) throw new Error("Escolha uma foto de até 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("Não foi possível abrir a foto. Tente uma imagem JPG, PNG ou WebP.");
    }
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.84).split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

login.addEventListener("submit", async (event) => {
  event.preventDefault();
  event.submitter.disabled = true;
  status.textContent = "Entrando…";
  try {
    await request({ action: "login", password: password.value });
    password.value = "";
    showCatalog(await request());
  } catch (error) {
    showSessionError(error);
  } finally {
    event.submitter.disabled = false;
  }
});

logout.addEventListener("click", async () => {
  if (!canLeave()) return;
  logout.disabled = true;
  try {
    await request({ action: "logout" });
    dirty = false;
    editor.reset();
    list.replaceChildren();
    pendingPhotos.forEach(url => URL.revokeObjectURL(url));
    pendingPhotos.clear();
    flowers = [];
    version = undefined;
    setPreview();
    showSessionError({ status: 401, message: "Você saiu do painel." });
    password.focus();
  } catch (error) {
    saveStatus.textContent = error.message;
  } finally {
    logout.disabled = false;
  }
});

addFlower.addEventListener("click", () => {
  if (!canLeave()) return;
  openEditor(null);
  field("name").focus();
});

photo.addEventListener("change", () => {
  setPreview(photo.files[0]);
  if (photo.files.length) field("illustrative").checked = false;
});

editor.addEventListener("submit", async (event) => {
  event.preventDefault();
  const controls = [logout, ...catalog.querySelectorAll("button, input")];
  controls.forEach((control) => { control.disabled = true; });
  saveStatus.textContent = "Salvando no catálogo…";

  try {
    const flower = {
      name: field("name").value,
      alt: field("alt").value,
      illustrative: field("illustrative").checked,
    };
    priceFields.forEach((name) => { flower[name] = Number(field(name).value.replace(",", ".")); });
    if (photo.files.length) flower.photo = await encodePhoto(photo.files[0]);
    const data = await request({ action: "save", version, index: selected, flower });
    if (flower.photo) {
      const oldPath = flowers[selected]?.image;
      if (pendingPhotos.has(oldPath)) {
        URL.revokeObjectURL(pendingPhotos.get(oldPath));
        pendingPhotos.delete(oldPath);
      }
      pendingPhotos.set(data.flowers[data.index].image, previewUrl);
      previewUrl = undefined;
    }
    showCatalog(data, data.index);
    saveStatus.textContent = "Salvo. O site será atualizado após a publicação na Vercel.";
  } catch (error) {
    if (error.status === 401) showSessionError(error);
    else saveStatus.textContent = error.message;
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    if (!catalog.hidden) saveStatus.scrollIntoView({ block: "nearest" });
    else password.focus();
  }
});

request().then((data) => showCatalog(data)).catch(error => {
  showSessionError(error);
  if (error.status === 401) status.textContent = "";
});
