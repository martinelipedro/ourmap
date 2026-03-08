const configuracaoMapa = {
  focoInicial: {
    lat: -23.219245268552793,
    lng: -45.88897246372195,
    zoom: 12,
  },
};

const memoryList = document.getElementById("memory-list");
const markersById = new Map();
let map = null;
let memoriasTratadas = [];

const destaqueIcon = L.divIcon({
  className: "memory-marker-wrapper",
  html: '<span class="memory-marker-pulse"></span><span class="memory-marker-pin"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 13],
  popupAnchor: [0, -14],
});

function sanitizeField(value) {
  const text = String(value ?? "").trim();
  return text === "-" ? "" : text;
}

function parseCoordinate(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeMemory(memoria, index) {
  const lat = parseCoordinate(memoria.lat);
  const lng = parseCoordinate(memoria.lng);
  if (lat === null || lng === null) return null;

  return {
    id: Number(memoria.id) || index + 1,
    lugar: sanitizeField(memoria.lugar),
    titulo: sanitizeField(memoria.titulo),
    data: sanitizeField(memoria.data),
    descricao: sanitizeField(memoria.descricao),
    lat,
    lng,
    destaque: Boolean(memoria.destaque),
  };
}

async function loadMemoriasFromJson() {
  const response = await fetch("memorias.json");
  if (!response.ok) {
    throw new Error(`Falha ao carregar memorias.json (status ${response.status})`);
  }

  const json = await response.json();
  if (!Array.isArray(json)) {
    throw new Error("memorias.json precisa ser um array.");
  }

  return json.map(normalizeMemory).filter(Boolean);
}

function createBaseMap() {
  map = L.map("map").setView(
    [configuracaoMapa.focoInicial.lat, configuracaoMapa.focoInicial.lng],
    configuracaoMapa.focoInicial.zoom
  );

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
}

function createPopupContent(memoria) {
  const destaque = memoria.lugar || memoria.titulo || `Memoria ${memoria.id}`;
  const badgeHtml = memoria.destaque
    ? '<p class="popup-badge">Ponto em destaque</p>'
    : "";
  const tituloSecundario =
    memoria.titulo && memoria.titulo !== destaque
      ? `<p class="popup-place">${memoria.titulo}</p>`
      : "";
  const dataHtml = memoria.data ? `<p class="popup-date">${memoria.data}</p>` : "";
  const descricao = memoria.descricao || "Sem descricao.";

  return `
    <article>
      <h3 class="popup-title">${destaque}</h3>
      ${badgeHtml}
      ${tituloSecundario}
      ${dataHtml}
      <p class="popup-description">${descricao}</p>
    </article>
  `;
}

function setActiveMemory(activeId) {
  document.querySelectorAll(".memory-button").forEach((button) => {
    const isActive = Number(button.dataset.id) === activeId;
    button.classList.toggle("active", isActive);
  });
}

function focusMemory(memoryId) {
  const memoria = memoriasTratadas.find((item) => item.id === memoryId);
  const marker = markersById.get(memoryId);
  if (!memoria || !marker || !map) return;

  map.flyTo([memoria.lat, memoria.lng], 15, { duration: 1.6 });
  map.once("moveend", () => marker.openPopup());
  setActiveMemory(memoryId);
}

function renderMemorias() {
  memoryList.innerHTML = "";
  markersById.clear();

  memoriasTratadas.forEach((memoria) => {
    const markerOptions = memoria.destaque ? { icon: destaqueIcon } : undefined;
    const marker = L.marker([memoria.lat, memoria.lng], markerOptions)
      .addTo(map)
      .bindPopup(createPopupContent(memoria));

    marker.on("click", () => setActiveMemory(memoria.id));
    markersById.set(memoria.id, marker);

    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "memory-button";
    button.dataset.id = String(memoria.id);

    if (memoria.destaque) {
      button.classList.add("memory-button-highlight");
    }

    const listTitle = memoria.lugar || memoria.titulo || `Memoria ${memoria.id}`;
    const destaqueHtml = memoria.destaque
      ? '<span class="memory-badge">Destaque</span>'
      : "";
    const tituloSecundario = memoria.titulo && memoria.titulo !== listTitle;
    const tituloHtml = tituloSecundario
      ? `<span class="memory-place">${memoria.titulo}</span>`
      : "";
    const dataHtml = memoria.data ? `<span class="memory-date">${memoria.data}</span>` : "";

    button.innerHTML = `
      <span class="memory-title">${listTitle}</span>
      ${destaqueHtml}
      ${tituloHtml}
      ${dataHtml}
    `;

    button.addEventListener("click", () => focusMemory(memoria.id));
    item.appendChild(button);
    memoryList.appendChild(item);
  });
}

function showListMessage(message) {
  memoryList.innerHTML = `<li class="memory-empty">${message}</li>`;
}

async function init() {
  createBaseMap();

  try {
    memoriasTratadas = await loadMemoriasFromJson();
  } catch (error) {
    console.error(error);
    showListMessage("Nao foi possivel carregar as memorias.");
    return;
  }

  if (memoriasTratadas.length === 0) {
    showListMessage("Nenhuma memoria encontrada no arquivo JSON.");
    return;
  }

  renderMemorias();
  setActiveMemory(memoriasTratadas[0].id);
}

window.addEventListener("resize", () => {
  if (map) {
    map.invalidateSize();
  }
});

init();
