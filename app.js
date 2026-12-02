(() => {
  const STORAGE_KEY = "pago_colaboradores_web_v1";

  const SERVICIOS_BASE = [
    "Camarógrafo", "Asistente de cámara", "Gaffer", "Grip", "Productor",
    "Director", "Editor", "Fotógrafo", "Maquillaje", "Utilería",
    "Chofer", "Sonidista", "Serv. de Vj", "Montaje Monolito",
    "Desmontaje Monolito", "Lumino-técnico", "Serv. Streaming"
  ];
  const TIPOS_BASE = ["Ahorro", "Corriente", "Nómina"];
  const BANCOS_BASE = [
    "Banco Popular", "Banco de Reservas", "Banco León", "Banco BHD",
    "Banco ADEMI", "Banco Promerica", "Banco Santa Cruz", "Banco Vimenca",
    "Scotiabank", "Banco Caribe"
  ];

  const defaultState = () => ({
    usuario: "",
    contrasena: "",
    recordarCredenciales: true,
    sesionActiva: false,
    colaboradores: {},
    registros: [],
    serviciosExtra: [],
    serviciosOcultos: [],
    actividadesLista: [],
    actividadesOcultas: [],
    tiposExtra: [],
    bancosExtra: [],
    empresas: ["Audiovisualia"],
    empresaActual: "Audiovisualia",
  });

  const COLORES_CAJA = [
    "#F0F8FF",
    "#FFE4E1",
    "#F0FFF0",
    "#FFF8F0",
    "#E6E6FA",
    "#E0F6FF",
    "#F5F5DC",
    "#B0E0E6",
  ];

  let state = load();
  let selectedServicios = [];
  let montosPorServicio = {};
  let fechasSeleccionadas = [];
  // Estado del diálogo editar registro
  let editSelectedServicios = [];
  let editMontosPorServicio = {};
  let editFechasSeleccionadas = [];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      const loaded = {
        ...base,
        ...parsed,
        empresas: [...new Set([...(base.empresas || []), ...((parsed && parsed.empresas) || [])])],
        empresaActual: parsed.empresaActual || base.empresaActual,
      };
      loaded.colaboradores = migrateColaboradoresMap(loaded.colaboradores || {});
      // Enlaza registros viejos al colaborador por cédula+nombre si falta colabId
      loaded.registros = (loaded.registros || []).map((r) => {
        if (r.colabId && loaded.colaboradores[r.colabId]) return r;
        const match = Object.values(loaded.colaboradores).find(
          (c) =>
            c.cedula === cleanCedula(r.cedula) &&
            String(c.colaborador || "").toLowerCase() ===
              String(r.colaborador || "").toLowerCase()
        );
        if (match) return { ...r, colabId: match.id };
        return r;
      });
      loaded.actividadesLista = Array.isArray(parsed.actividadesLista)
        ? parsed.actividadesLista.map((a) => String(a).trim()).filter(Boolean)
        : [];
      loaded.actividadesOcultas = Array.isArray(parsed.actividadesOcultas)
        ? parsed.actividadesOcultas.map((a) => String(a).trim()).filter(Boolean)
        : [];
      const ocultasAct = new Set(
        loaded.actividadesOcultas.map((a) => a.toLowerCase())
      );
      (loaded.registros || []).forEach((r) => {
        const n = String(r.actividad || "").trim();
        if (!n || ocultasAct.has(n.toLowerCase())) return;
        if (
          !loaded.actividadesLista.some(
            (a) => a.toLowerCase() === n.toLowerCase()
          )
        ) {
          loaded.actividadesLista.push(n);
        }
      });
      return loaded;
    } catch {
      return defaultState();
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function formatCedula(raw) {
    const d = String(raw || "").replace(/\D/g, "").slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 10) return `${d.slice(0, 3)}-${d.slice(3)}`;
    return `${d.slice(0, 3)}-${d.slice(3, 10)}-${d.slice(10)}`;
  }

  function cleanCedula(raw) {
    return String(raw || "").replace(/\D/g, "").slice(0, 11);
  }

  function formatMonto(n) {
    const v = Number(n) || 0;
    return `DOP $${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function parseMonto(s) {
    const n = Number(String(s || "").replace(/[^\d.]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }

  function showScreen(id) {
    $$(".screen").forEach((s) => s.classList.add("hidden"));
    const el = $(`#screen-${id}`);
    if (el) el.classList.remove("hidden");
    if (id === "menu") refreshMenu();
    if (id === "agregar") fillSelects("Add");
    if (id === "modificar") refreshModificar();
    if (id === "eliminar") refreshEliminar();
    if (id === "registro") refreshRegistro();
    if (id === "historial") refreshHistorial();
    if (id === "resumen") refreshResumen();
  }

  function tiposAll() {
    return [...new Set([...TIPOS_BASE, ...state.tiposExtra])].sort();
  }
  function bancosAll() {
    return [...new Set([...BANCOS_BASE, ...state.bancosExtra])].sort();
  }
  function serviciosAll() {
    const ocultos = new Set(state.serviciosOcultos || []);
    return [...new Set([...SERVICIOS_BASE, ...state.serviciosExtra])]
      .filter((s) => !ocultos.has(s))
      .sort();
  }

  function actividadesAll() {
    const ocultas = new Set(
      (state.actividadesOcultas || []).map((a) => String(a).trim().toLowerCase())
    );
    return [...new Set((state.actividadesLista || []).map((a) => String(a).trim()))]
      .filter((a) => a && !ocultas.has(a.toLowerCase()))
      .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  }

  function recordarActividad(nombre) {
    const n = String(nombre || "").trim();
    if (!n) return "";
    state.actividadesOcultas = (state.actividadesOcultas || []).filter(
      (a) => String(a).trim().toLowerCase() !== n.toLowerCase()
    );
    const existe = (state.actividadesLista || []).find(
      (a) => String(a).trim().toLowerCase() === n.toLowerCase()
    );
    if (existe) return existe;
    state.actividadesLista = [...(state.actividadesLista || []), n];
    return n;
  }

  function fillActividadSelect(select, current) {
    if (!select) return;
    const items = actividadesAll();
    fillSelect(
      select,
      items,
      items.length ? "Elegir actividad" : "Agrega una actividad"
    );
    const wanted = String(current || "").trim();
    const match = items.find(
      (a) => a === wanted || a.toLowerCase() === wanted.toLowerCase()
    );
    select.value = match || "";
  }

  function agregarActividadALista(select) {
    const t = prompt("Nueva actividad:");
    if (!t?.trim()) return;
    const nombre = recordarActividad(t);
    save();
    const reg = $("#registroActividad");
    const edit = $("#editActividad");
    fillActividadSelect(reg, select === reg ? nombre : reg?.value);
    fillActividadSelect(edit, select === edit ? nombre : edit?.value);
    toast("Actividad guardada en la lista");
  }

  function editarActividadDeLista(select) {
    const actual = String(select?.value || "").trim();
    if (!actual) return toast("Elige una actividad de la lista");
    const t = prompt("Editar actividad:", actual);
    if (t == null) return;
    const nuevo = t.trim();
    if (!nuevo || nuevo === actual) return;
    const repetida = actividadesAll().find(
      (a) => a.toLowerCase() === nuevo.toLowerCase() && a !== actual
    );
    if (repetida) return toast("Esa actividad ya está en la lista");
    state.actividadesLista = (state.actividadesLista || []).map((a) =>
      a === actual ? nuevo : a
    );
    state.registros = state.registros.map((r) =>
      r.actividad === actual ? { ...r, actividad: nuevo } : r
    );
    preparedPdfShare = null;
    save();
    const reg = $("#registroActividad");
    const edit = $("#editActividad");
    fillActividadSelect(reg, reg?.value === actual ? nuevo : reg?.value);
    fillActividadSelect(edit, edit?.value === actual ? nuevo : edit?.value);
    refreshResumen();
    toast("Actividad actualizada");
  }

  function borrarActividadDeLista(select) {
    const actual = String(select?.value || "").trim();
    if (!actual) return toast("Elige una actividad de la lista");
    if (
      !confirm(
        `¿Quitar “${actual}” de la lista? Los registros ya guardados no se borran.`
      )
    ) {
      return;
    }
    state.actividadesLista = (state.actividadesLista || []).filter(
      (a) => String(a).trim().toLowerCase() !== actual.toLowerCase()
    );
    state.actividadesOcultas = [
      ...new Set([...(state.actividadesOcultas || []), actual]),
    ];
    save();
    const reg = $("#registroActividad");
    const edit = $("#editActividad");
    fillActividadSelect(reg, reg?.value === actual ? "" : reg?.value);
    fillActividadSelect(edit, edit?.value === actual ? "" : edit?.value);
    toast("Actividad quitada de la lista");
  }

  function newColabId() {
    return `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function nextRegistroId() {
    let id = Date.now();
    const used = new Set(state.registros.map((r) => r.id));
    while (used.has(id)) id += 1;
    return id;
  }

  /** Colaboradores ordenados A→Z por nombre (listas desplegables). */
  function colaboradoresOrdenados() {
    return Object.values(state.colaboradores).sort((a, b) =>
      String(a.colaborador || "").localeCompare(String(b.colaborador || ""), "es", {
        sensitivity: "base",
        ignorePunctuation: true,
      })
    );
  }

  function labelColab(c) {
    return `${c.colaborador} · ${formatCedula(c.cedula)}`;
  }

  /** Migra mapa viejo (clave=cédula) a IDs únicos; permite cédulas repetidas. */
  function migrateColaboradoresMap(map) {
    const out = {};
    Object.entries(map || {}).forEach(([key, raw]) => {
      if (!raw || typeof raw !== "object") return;
      const id = raw.id || (key.startsWith("c_") ? key : newColabId());
      out[id] = {
        id,
        colaborador: raw.colaborador || "",
        cedula: cleanCedula(raw.cedula || key),
        cuenta: String(raw.cuenta || "").replace(/\D/g, ""),
        tipoCuenta: raw.tipoCuenta || "",
        banco: raw.banco || "",
        correoElectronico: raw.correoElectronico || "",
      };
    });
    return out;
  }

  function registroGroupKey(r) {
    if (r.colabId) return `id:${r.colabId}`;
    // Datos viejos: separar por nombre+cédula+cuenta para no mezclar "Otros gastos"
    return `legacy:${r.colaborador || ""}|${cleanCedula(r.cedula)}|${r.cuenta || ""}`;
  }

  function fillSelect(select, items, placeholder) {
    select.innerHTML = "";
    if (placeholder) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = placeholder;
      select.appendChild(opt);
    }
    items.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item;
      opt.textContent = item;
      select.appendChild(opt);
    });
  }

  function fillSelects(suffix) {
    fillSelect($(`#tipoCuenta${suffix}`), tiposAll(), "Seleccionar tipo");
    fillSelect($(`#banco${suffix}`), bancosAll(), "Seleccionar banco");
  }

  function bindCedulaInput(input) {
    input.addEventListener("input", () => {
      const clean = cleanCedula(input.value);
      input.dataset.raw = clean;
      input.value = formatCedula(clean);
    });
  }

  // ----- Auth -----
  function refreshLogin() {
    const first = !state.usuario;
    $("#loginHint").textContent = first
      ? "Primer uso: crea usuario y contraseña"
      : "Inicia sesión";
    $("#setupBtn").hidden = !first;
    $("#loginBtn").hidden = first;
    const remember = $("#rememberCreds");
    if (remember) remember.checked = state.recordarCredenciales !== false;
    if (state.recordarCredenciales && state.usuario) {
      $("#loginUser").value = state.usuario;
      $("#loginPass").value = state.contrasena || "";
    }
  }

  function applyRememberFlag() {
    state.recordarCredenciales = !!$("#rememberCreds")?.checked;
  }

  function tryLogin() {
    const u = $("#loginUser").value.trim();
    const p = $("#loginPass").value;
    if (!u || !p) return toast("Completa usuario y contraseña");
    if (u === state.usuario && p === state.contrasena) {
      applyRememberFlag();
      state.sesionActiva = true;
      if (!state.recordarCredenciales) {
        // no deja la contraseña en el formulario
        $("#loginPass").value = "";
      }
      save();
      showScreen("menu");
    } else {
      toast("Credenciales incorrectas");
    }
  }

  function setupAccess() {
    const u = $("#loginUser").value.trim();
    const p = $("#loginPass").value;
    if (!u || !p) return toast("Crea usuario y contraseña");
    if (p.length < 4) return toast("La contraseña debe tener al menos 4 caracteres");
    applyRememberFlag();
    state.usuario = u;
    state.contrasena = p;
    state.sesionActiva = true;
    save();
    toast(
      state.recordarCredenciales
        ? "Acceso creado y guardado en este iPhone"
        : "Acceso creado"
    );
    showScreen("menu");
  }

  function openSettingsDialog() {
    $("#settingsUser").value = state.usuario || "";
    $("#settingsPass").value = state.contrasena || "";
    $("#settingsRemember").checked = state.recordarCredenciales !== false;
    $("#settingsDialog").showModal();
  }

  function saveCredentialsFromSettings() {
    const u = $("#settingsUser").value.trim();
    const p = $("#settingsPass").value;
    if (!u || !p) return toast("Completa usuario y contraseña");
    if (p.length < 4) return toast("La contraseña debe tener al menos 4 caracteres");
    state.usuario = u;
    state.contrasena = p;
    state.recordarCredenciales = !!$("#settingsRemember")?.checked;
    save();
    refreshLogin();
    toast("Usuario y contraseña guardados");
    $("#settingsDialog").close();
  }

  function refreshMenu() {
    $("#welcomeUser").textContent = state.usuario ? `Bienvenido, ${state.usuario}` : "";
  }

  // ----- Colaboradores -----
  function readColabForm(form) {
    const fd = new FormData(form);
    const cedula = cleanCedula(fd.get("cedula"));
    return {
      colaborador: String(fd.get("colaborador") || "").trim(),
      cedula,
      cuenta: String(fd.get("cuenta") || "").replace(/\D/g, ""),
      tipoCuenta: String(fd.get("tipoCuenta") || ""),
      banco: String(fd.get("banco") || ""),
      correoElectronico: String(fd.get("correo") || "").trim(),
    };
  }

  function validateColab(data) {
    if (!data.colaborador) return "Nombre requerido";
    if (data.cedula.length !== 11) return "Cédula debe tener 11 dígitos";
    if (!data.cuenta) return "Cuenta requerida";
    if (!data.tipoCuenta) return "Tipo de cuenta requerido";
    if (!data.banco) return "Banco requerido";
    return "";
  }

  function onAgregar(e) {
    e.preventDefault();
    const data = readColabForm(e.target);
    const err = validateColab(data);
    if (err) return toast(err);
    // Se permite la misma cédula (ej. "Otros gastos")
    const id = newColabId();
    state.colaboradores[id] = { id, ...data };
    save();
    e.target.reset();
    toast("Colaborador guardado");
    showScreen("menu");
  }

  function refreshModificar() {
    fillSelects("Mod");
    const sel = $("#modificarSelect");
    const list = colaboradoresOrdenados();
    fillSelect(
      sel,
      list.map(labelColab),
      list.length ? "Seleccionar colaborador" : "No hay colaboradores"
    );
    sel._map = list;
    $("#formModificar").hidden = true;
  }

  function onModificarSelect() {
    const sel = $("#modificarSelect");
    const idx = sel.selectedIndex - 1;
    const form = $("#formModificar");
    if (idx < 0 || !sel._map?.[idx]) {
      form.hidden = true;
      return;
    }
    const c = sel._map[idx];
    form.hidden = false;
    form.colabIdOriginal.value = c.id;
    form.colaborador.value = c.colaborador;
    form.cedula.value = formatCedula(c.cedula);
    form.cedula.dataset.raw = c.cedula;
    form.cuenta.value = c.cuenta;
    form.tipoCuenta.value = c.tipoCuenta;
    form.banco.value = c.banco;
    form.correo.value = c.correoElectronico || "";
  }

  function onModificar(e) {
    e.preventDefault();
    const form = e.target;
    const id = form.colabIdOriginal.value;
    const data = readColabForm(form);
    const err = validateColab(data);
    if (err) return toast(err);
    if (!id || !state.colaboradores[id]) return toast("Colaborador no encontrado");
    state.colaboradores[id] = { id, ...data };
    state.registros = state.registros.map((r) =>
      r.colabId === id
        ? {
            ...r,
            colaborador: data.colaborador,
            cedula: data.cedula,
            cuenta: data.cuenta,
            tipoCuenta: data.tipoCuenta,
            banco: data.banco,
            correoElectronico: data.correoElectronico,
          }
        : r
    );
    save();
    toast("Colaborador actualizado");
    showScreen("menu");
  }

  function refreshEliminar() {
    const box = $("#listaEliminar");
    const list = colaboradoresOrdenados();
    if (!list.length) {
      box.innerHTML = `<p class="muted">No hay colaboradores.</p>`;
      return;
    }
    box.innerHTML = list
      .map(
        (c) => `
      <div class="card-item">
        <div>
          <h3>${escapeHtml(c.colaborador)}</h3>
          <p>${formatCedula(c.cedula)}</p>
          <p>${escapeHtml(c.banco)} · ${escapeHtml(c.cuenta)}</p>
        </div>
        <button type="button" class="btn danger mini" data-del="${escapeAttr(c.id)}">Eliminar</button>
      </div>`
      )
      .join("");
  }

  function refreshRegistro() {
    selectedServicios = [];
    montosPorServicio = {};
    fechasSeleccionadas = [];
    const list = colaboradoresOrdenados();
    const sel = $("#registroColab");
    fillSelect(
      sel,
      list.map(labelColab),
      list.length ? "Seleccionar colaborador" : "Agrega un colaborador primero"
    );
    sel._map = list;
    fillSelect($("#registroServicio"), serviciosAll(), "Elegir servicio");
    $("#colabInfo").hidden = true;
    fillActividadSelect($("#registroActividad"), "");
    renderServicios();
    renderFechas();
    limpiarCampoFecha($("#fechaPicker"));
    updateRegistroTotal();
  }

  function onRegistroColabChange() {
    const sel = $("#registroColab");
    const idx = sel.selectedIndex - 1;
    const info = $("#colabInfo");
    if (idx < 0 || !sel._map?.[idx]) {
      info.hidden = true;
      return;
    }
    const c = sel._map[idx];
    info.hidden = false;
    info.innerHTML = `
      <strong>${escapeHtml(c.colaborador)}</strong><br />
      Cédula: ${formatCedula(c.cedula)}<br />
      Banco: ${escapeHtml(c.banco)} · Cuenta: ${escapeHtml(c.cuenta)}
    `;
  }

  function addServicioSeleccionado() {
    const sel = $("#registroServicio");
    const v = sel.value;
    if (!v) return;
    if (selectedServicios.includes(v)) {
      sel.selectedIndex = 0;
      toast("Ese servicio ya está. Elige la otra fecha.");
      abrirSelectorFecha($("#fechaPicker"));
      return;
    }
    selectedServicios.push(v);
    montosPorServicio[v] = montosPorServicio[v] || "";
    renderServicios();
    updateRegistroTotal();
  }

  function renderServicios() {
    const box = $("#serviciosChips");
    if (!selectedServicios.length) {
      box.innerHTML = `<p class="muted" style="margin:0">Ningún servicio seleccionado.</p>`;
      return;
    }
    box.innerHTML = selectedServicios
      .map(
        (s) => `<div class="serv-row">
          <div class="serv-name">• ${escapeHtml(s)}</div>
          <input class="serv-monto" data-monto="${escapeAttr(s)}" inputmode="decimal" value="${escapeAttr(
          montosPorServicio[s] || ""
        )}" placeholder="Monto/día" aria-label="Monto de ${escapeAttr(s)}" />
          <button type="button" class="icon-btn del" data-rm-serv="${escapeAttr(
            s
          )}" title="Eliminar servicio" aria-label="Eliminar ${escapeAttr(s)}">🗑</button>
        </div>`
      )
      .join("");
  }

  function eliminarServicioDeLista() {
    const v = $("#registroServicio").value;
    if (!v) return toast("Elige un servicio de la lista");
    const esBase = SERVICIOS_BASE.includes(v);
    const esExtra = state.serviciosExtra.includes(v);
    if (!esExtra && esBase) {
      if (!confirm(`“${v}” es un servicio predeterminado. ¿Ocultarlo de la lista en este iPhone?`)) return;
      state.serviciosExtra = state.serviciosExtra.filter((s) => s !== v);
      state.serviciosOcultos = [...new Set([...(state.serviciosOcultos || []), v])];
    } else {
      if (!confirm(`¿Eliminar “${v}” de la lista de servicios?`)) return;
      state.serviciosExtra = state.serviciosExtra.filter((s) => s !== v);
    }
    selectedServicios = selectedServicios.filter((s) => s !== v);
    delete montosPorServicio[v];
    save();
    fillSelect($("#registroServicio"), serviciosAll(), "Elegir servicio");
    renderServicios();
    updateRegistroTotal();
    toast("Servicio eliminado de la lista");
  }

  function renombrarEnLista(list, actual, nuevo) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((s) => {
      const n = s === actual ? nuevo : s;
      if (seen.has(n)) return;
      seen.add(n);
      out.push(n);
    });
    return out;
  }

  function renombrarEnMapa(map, actual, nuevo) {
    const next = { ...(map || {}) };
    if (!Object.prototype.hasOwnProperty.call(next, actual)) return next;
    if (!Object.prototype.hasOwnProperty.call(next, nuevo)) next[nuevo] = next[actual];
    delete next[actual];
    return next;
  }

  function editarServicioDeLista(select) {
    const actual = String(select?.value || "").trim();
    if (!actual) return toast("Elige un servicio de la lista");
    const t = prompt("Editar servicio:", actual);
    if (t == null) return;
    const nuevo = t.trim();
    if (!nuevo || nuevo === actual) return;
    const repetida = serviciosAll().find(
      (s) => s.toLowerCase() === nuevo.toLowerCase() && s.toLowerCase() !== actual.toLowerCase()
    );
    if (repetida) return toast("Ese servicio ya está en la lista");

    state.serviciosOcultos = (state.serviciosOcultos || []).filter(
      (s) => String(s).toLowerCase() !== nuevo.toLowerCase()
    );
    if (SERVICIOS_BASE.includes(actual)) {
      state.serviciosOcultos = [...new Set([...(state.serviciosOcultos || []), actual])];
    }
    const teniaExtra = (state.serviciosExtra || []).some(
      (s) => String(s).toLowerCase() === actual.toLowerCase()
    );
    if (teniaExtra) {
      state.serviciosExtra = state.serviciosExtra.map((s) =>
        String(s).toLowerCase() === actual.toLowerCase() ? nuevo : s
      );
    } else {
      state.serviciosExtra = [...new Set([...(state.serviciosExtra || []), nuevo])];
    }

    state.registros = state.registros.map((r) => ({
      ...r,
      servicios: renombrarEnLista(r.servicios, actual, nuevo),
      montosPorServicio: renombrarEnMapa(r.montosPorServicio, actual, nuevo),
    }));
    selectedServicios = renombrarEnLista(selectedServicios, actual, nuevo);
    montosPorServicio = renombrarEnMapa(montosPorServicio, actual, nuevo);
    editSelectedServicios = renombrarEnLista(editSelectedServicios, actual, nuevo);
    editMontosPorServicio = renombrarEnMapa(editMontosPorServicio, actual, nuevo);

    preparedPdfShare = null;
    save();
    fillSelect($("#registroServicio"), serviciosAll(), "Elegir servicio");
    fillSelect($("#editServicioSelect"), serviciosAll(), "Elegir servicio");
    if (select) select.value = nuevo;
    renderServicios();
    if ($("#editServiciosList")) renderEditServicios();
    updateRegistroTotal();
    refreshResumen();
    toast("Servicio actualizado");
  }

  function syncFechaVacia(input) {
    if (!input) return;
    input.classList.toggle("fecha-vacia", !input.value);
  }

  function limpiarCampoFecha(input) {
    if (!input) return;
    input.value = "";
    syncFechaVacia(input);
  }

  function abrirSelectorFecha(input) {
    if (!input) return;
    input.focus();
    try {
      if (typeof input.showPicker === "function") input.showPicker();
    } catch (_) {}
  }

  function agregarFechaEn(input, list, render) {
    const f = input?.value || "";
    if (!f) {
      abrirSelectorFecha(input);
      return;
    }
    if (list.includes(f)) {
      toast("Esa fecha ya está. Elige otra.");
      input.value = "";
      syncFechaVacia(input);
      abrirSelectorFecha(input);
      return;
    }
    list.push(f);
    input.value = "";
    syncFechaVacia(input);
    render();
  }

  function renderFechas() {
    $("#fechasChips").innerHTML = fechasSeleccionadas
      .sort()
      .map(
        (f) =>
          `<span class="chip">${f} <button type="button" data-rm-fecha="${f}" aria-label="Eliminar fecha">🗑</button></span>`
      )
      .join("");
  }

  function calcTotal() {
    const montos = selectedServicios.map((s) => parseMonto(montosPorServicio[s]));
    const suma = montos.reduce((a, b) => a + b, 0);
    if (selectedServicios.length > 1) return suma;
    return suma * fechasSeleccionadas.length;
  }

  function updateRegistroTotal() {
    const dias = fechasSeleccionadas.length;
    const extra = dias > 1 ? ` · ${dias} fechas` : "";
    $("#registroTotal").textContent = `Total: ${formatMonto(calcTotal())}${extra}`;
  }

  function readRegistroForm() {
    const sel = $("#registroColab");
    const idx = sel.selectedIndex - 1;
    const colab = sel._map?.[idx];
    if (!colab) {
      toast("Selecciona un colaborador");
      return null;
    }
    const actividad = recordarActividad($("#registroActividad").value);
    if (!actividad) {
      toast("Elige o agrega una actividad");
      return null;
    }
    if (!selectedServicios.length) {
      toast("Agrega al menos un servicio");
      return null;
    }
    if (!fechasSeleccionadas.length) {
      toast("Agrega al menos una fecha");
      return null;
    }
    const montos = {};
    selectedServicios.forEach((s) => {
      montos[s] = parseMonto(montosPorServicio[s]);
    });
    if (Object.values(montos).every((n) => n <= 0)) {
      toast("Indica montos válidos");
      return null;
    }
    return {
      id: nextRegistroId(),
      colabId: colab.id,
      colaborador: colab.colaborador,
      cedula: colab.cedula,
      cuenta: colab.cuenta,
      tipoCuenta: colab.tipoCuenta,
      banco: colab.banco,
      correoElectronico: colab.correoElectronico || "",
      actividad,
      servicios: [...selectedServicios],
      montoPorActividad: Object.values(montos).reduce((a, b) => a + b, 0),
      montosPorServicio: montos,
      fechas: fechasSeleccionadas.map((f) => new Date(f + "T12:00:00").getTime()),
      montoTotal: calcTotal(),
    };
  }

  function resetRegistroActividad() {
    fillActividadSelect($("#registroActividad"), "");
    selectedServicios = [];
    montosPorServicio = {};
    fechasSeleccionadas = [];
    limpiarCampoFecha($("#fechaPicker"));
    const serv = $("#registroServicio");
    if (serv) serv.selectedIndex = 0;
    renderServicios();
    renderFechas();
    updateRegistroTotal();
    $("#registroActividad")?.focus();
  }

  function onGuardarRegistro(e) {
    e.preventDefault();
    const registro = readRegistroForm();
    if (!registro) return;
    state.registros.push(registro);
    preparedPdfShare = null;
    save();
    toast("Actividad guardada");
    showScreen("menu");
  }

  function onAgregarOtraActividad() {
    const registro = readRegistroForm();
    if (!registro) return;
    state.registros.push(registro);
    preparedPdfShare = null;
    save();
    resetRegistroActividad();
    toast("Actividad guardada. Agrega la siguiente.");
  }

  function refreshHistorial() {
    const box = $("#listaHistorial");
    const btn = $("#limpiarHistorial");
    if (!state.registros.length) {
      box.innerHTML = `<p class="muted">No hay registros.</p>`;
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    const sorted = [...state.registros].sort((a, b) => b.id - a.id);
    box.innerHTML = sorted
      .map((r) => {
        const fechas = (r.fechas || [])
          .map((t) => new Date(t).toLocaleDateString("es-DO"))
          .join(", ");
        return `<div class="card-item">
          <div>
            <h3>${escapeHtml(r.colaborador)}</h3>
            <p>${escapeHtml(r.actividad)}</p>
            <p>${escapeHtml((r.servicios || []).join(", "))}</p>
            <p>${fechas}</p>
          </div>
          <div class="amount">${formatMonto(r.montoTotal)}</div>
        </div>`;
      })
      .join("");
  }

  function resumenPorColaborador() {
    const map = new Map();
    state.registros.forEach((r) => {
      const key = registroGroupKey(r);
      const cur = map.get(key) || {
        colabId: r.colabId || "",
        colaborador: r.colaborador,
        cedula: r.cedula,
        banco: r.banco,
        cuenta: r.cuenta,
        tipoCuenta: r.tipoCuenta,
        correoElectronico: r.correoElectronico,
        total: 0,
        dias: 0,
        regs: [],
      };
      cur.total += Number(r.montoTotal) || 0;
      cur.dias += (r.fechas || []).length;
      cur.regs.push(r);
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) =>
      String(a.colaborador || "").localeCompare(String(b.colaborador || ""), "es", {
        sensitivity: "base",
      })
    );
  }

  function rememberEmpresa(nombre) {
    const n = String(nombre || "").trim();
    if (!n) return "";
    state.empresaActual = n;
    if (!state.empresas.includes(n)) state.empresas = [...state.empresas, n].sort();
    save();
    return n;
  }

  function fillEmpresasUI() {
    const input = $("#empresaReporte");
    const list = $("#empresasList");
    if (!input || !list) return;
    input.value = state.empresaActual || "";
    list.innerHTML = (state.empresas || [])
      .map((e) => `<option value="${escapeAttr(e)}"></option>`)
      .join("");
  }

  function refreshResumen() {
    fillEmpresasUI();
    const rows = resumenPorColaborador();
    const total = rows.reduce((a, r) => a + r.total, 0);
    $("#totalGeneral").innerHTML = `Total General<br /><strong>${formatMonto(total)}</strong>`;
    const box = $("#listaResumen");
    if (!rows.length) {
      box.innerHTML = `<p class="muted">No hay registros de pagos. Usa “+ Agregar registro”.</p>`;
      return;
    }
    box.innerHTML = rows
      .map((r) => {
        const regsHtml = r.regs
          .map((reg) => {
            const serv = (reg.servicios || [])
              .map((s) => {
                const m = Number(reg.montosPorServicio?.[s] || 0);
                return m > 0 ? `• ${s}: ${formatMonto(m)}` : `• ${s}`;
              })
              .join("<br />");
            return `<div class="reg-row" data-reg-id="${reg.id}">
              <div class="reg-main">
                <strong>${escapeHtml(reg.actividad || "Sin actividad")}</strong>
                <p>${serv || "Sin servicios"}</p>
                <p>${escapeHtml(formatFechas(reg.fechas) || "Sin fechas")} · ${
              (reg.fechas || []).length
            } día(s)</p>
              </div>
              <div class="reg-actions">
                <span class="amount">${formatMonto(reg.montoTotal)}</span>
                <div class="row" style="gap:6px;margin:0">
                  <button type="button" class="icon-btn edit" data-edit-reg="${reg.id}" title="Editar" aria-label="Editar">✎</button>
                  <button type="button" class="icon-btn del" data-del-reg="${reg.id}" title="Eliminar" aria-label="Eliminar">🗑</button>
                </div>
              </div>
            </div>`;
          })
          .join("");
        return `<div class="resumen-group">
          <div class="resumen-group-head">
            <div>
              <h3>${escapeHtml(r.colaborador)}</h3>
              <p>C.I.: ${formatCedula(r.cedula)}</p>
              <p>Banco: ${escapeHtml(r.banco)} · Días: ${r.dias}</p>
            </div>
            <div class="amount">${formatMonto(r.total)}</div>
          </div>
          ${regsHtml}
        </div>`;
      })
      .join("");
  }

  function fechasToInput(fechas) {
    return (fechas || [])
      .map((t) => {
        const d = new Date(Number(t));
        if (Number.isNaN(d.getTime())) return "";
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
      })
      .filter(Boolean)
      .join(",");
  }

  function calcEditTotal() {
    const montos = editSelectedServicios.map((s) =>
      parseMonto(editMontosPorServicio[s])
    );
    const suma = montos.reduce((a, b) => a + b, 0);
    if (editSelectedServicios.length > 1) return suma;
    return suma * editFechasSeleccionadas.length;
  }

  function updateEditTotal() {
    const el = $("#editRegistroTotal");
    if (!el) return;
    const dias = editFechasSeleccionadas.length;
    const extra = dias > 1 ? ` · ${dias} fechas` : "";
    el.textContent = `Total: ${formatMonto(calcEditTotal())}${extra}`;
  }

  function renderEditServicios() {
    const box = $("#editServiciosList");
    if (!box) return;
    if (!editSelectedServicios.length) {
      box.innerHTML = `<p class="muted" style="margin:0">Sin servicios. Agrega al menos uno.</p>`;
      updateEditTotal();
      return;
    }
    box.innerHTML = editSelectedServicios
      .map(
        (s) => `<div class="serv-row">
          <div class="serv-name">• ${escapeHtml(s)}</div>
          <input class="serv-monto" data-edit-monto="${escapeAttr(s)}" inputmode="decimal" value="${escapeAttr(
          editMontosPorServicio[s] || ""
        )}" placeholder="Monto/día" />
          <button type="button" class="icon-btn del" data-edit-rm-serv="${escapeAttr(
            s
          )}" title="Eliminar servicio" aria-label="Eliminar servicio">🗑</button>
        </div>`
      )
      .join("");
    updateEditTotal();
  }

  function renderEditFechas() {
    const box = $("#editFechasList");
    if (!box) return;
    box.innerHTML = editFechasSeleccionadas
      .sort()
      .map(
        (f) =>
          `<span class="chip">${f} <button type="button" data-edit-rm-fecha="${f}" aria-label="Quitar fecha">🗑</button></span>`
      )
      .join("");
    updateEditTotal();
  }

  function addEditServicioSeleccionado() {
    const sel = $("#editServicioSelect");
    const v = sel.value;
    if (!v) return;
    if (editSelectedServicios.includes(v)) {
      sel.selectedIndex = 0;
      toast("Ese servicio ya está. Elige la otra fecha.");
      abrirSelectorFecha($("#editFechaPicker"));
      return;
    }
    editSelectedServicios.push(v);
    editMontosPorServicio[v] = editMontosPorServicio[v] || "";
    renderEditServicios();
  }

  function openEditRegistro(id, isNew = false) {
    const list = colaboradoresOrdenados();
    fillSelect(
      $("#editColab"),
      list.map(labelColab),
      list.length ? "Seleccionar colaborador" : "No hay colaboradores"
    );
    $("#editColab")._map = list;
    fillSelect($("#editServicioSelect"), serviciosAll(), "Elegir servicio");

    $("#editRegistroTitle").textContent = isNew ? "Agregar registro" : "Editar registro";
    $("#editRegistroId").value = isNew ? "" : String(id);
    $("#deleteEditRegistro").hidden = isNew;

    if (!isNew) {
      const reg = state.registros.find((r) => String(r.id) === String(id));
      if (!reg) return toast("Registro no encontrado");
      const idx = list.findIndex(
        (c) =>
          (reg.colabId && c.id === reg.colabId) ||
          (!reg.colabId &&
            c.cedula === cleanCedula(reg.cedula) &&
            String(c.colaborador || "").toLowerCase() ===
              String(reg.colaborador || "").toLowerCase())
      );
      $("#editColab").selectedIndex = idx >= 0 ? idx + 1 : 0;
      fillActividadSelect($("#editActividad"), recordarActividad(reg.actividad || ""));
      editSelectedServicios = [...(reg.servicios || [])];
      editMontosPorServicio = { ...(reg.montosPorServicio || {}) };
      editSelectedServicios.forEach((s) => {
        if (editMontosPorServicio[s] == null) editMontosPorServicio[s] = "";
        else editMontosPorServicio[s] = String(editMontosPorServicio[s]);
      });
      editFechasSeleccionadas = fechasToInput(reg.fechas)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      $("#editColab").selectedIndex = 0;
      fillActividadSelect($("#editActividad"), "");
      editSelectedServicios = [];
      editMontosPorServicio = {};
      editFechasSeleccionadas = [];
    }
    renderEditServicios();
    renderEditFechas();
    limpiarCampoFecha($("#editFechaPicker"));
    $("#editRegistroDialog").showModal();
  }

  function readEditForm() {
    const sel = $("#editColab");
    const idx = sel.selectedIndex - 1;
    const colab = sel._map?.[idx];
    if (!colab) {
      toast("Selecciona un colaborador");
      return null;
    }
    const actividad = recordarActividad($("#editActividad").value);
    if (!actividad) {
      toast("Elige o agrega una actividad");
      return null;
    }
    if (!editSelectedServicios.length) {
      toast("Agrega al menos un servicio");
      return null;
    }
    if (!editFechasSeleccionadas.length) {
      toast("Agrega al menos una fecha");
      return null;
    }
    const montos = {};
    editSelectedServicios.forEach((s) => {
      montos[s] = parseMonto(editMontosPorServicio[s]);
    });
    if (Object.values(montos).every((n) => n <= 0)) {
      toast("Indica montos válidos en los servicios");
      return null;
    }
    return {
      colabId: colab.id,
      colaborador: colab.colaborador,
      cedula: colab.cedula,
      cuenta: colab.cuenta,
      tipoCuenta: colab.tipoCuenta,
      banco: colab.banco,
      correoElectronico: colab.correoElectronico || "",
      actividad,
      servicios: [...editSelectedServicios],
      montosPorServicio: montos,
      montoPorActividad: Object.values(montos).reduce((a, b) => a + b, 0),
      fechas: editFechasSeleccionadas.map((f) => new Date(f + "T12:00:00").getTime()),
      montoTotal: calcEditTotal(),
    };
  }

  function persistEditForm() {
    const base = readEditForm();
    if (!base) return false;
    const idVal = $("#editRegistroId").value;
    if (idVal) {
      state.registros = state.registros.map((r) =>
        String(r.id) === String(idVal) ? { ...r, ...base } : r
      );
    } else {
      state.registros.push({ id: nextRegistroId(), ...base });
    }
    preparedPdfShare = null;
    save();
    refreshResumen();
    return true;
  }

  function resetEditParaOtraActividad() {
    const colabIndex = $("#editColab").selectedIndex;
    $("#editRegistroId").value = "";
    $("#editRegistroTitle").textContent = "Agregar otra actividad";
    $("#deleteEditRegistro").hidden = true;
    $("#editColab").selectedIndex = colabIndex;
    fillActividadSelect($("#editActividad"), "");
    editSelectedServicios = [];
    editMontosPorServicio = {};
    editFechasSeleccionadas = [];
    limpiarCampoFecha($("#editFechaPicker"));
    const serv = $("#editServicioSelect");
    if (serv) serv.selectedIndex = 0;
    renderEditServicios();
    renderEditFechas();
    $("#editActividad")?.focus();
  }

  function saveEditRegistro(e) {
    e.preventDefault();
    const updating = Boolean($("#editRegistroId").value);
    if (!persistEditForm()) return;
    toast(updating ? "Registro actualizado" : "Registro agregado");
    $("#editRegistroDialog").close();
  }

  function onAgregarOtraActividadEdit() {
    if (!persistEditForm()) return;
    resetEditParaOtraActividad();
    toast("Actividad guardada. Agrega la siguiente.");
  }

  function deleteRegistro(id) {
    const reg = state.registros.find((r) => String(r.id) === String(id));
    if (!reg) return;
    if (!confirm(`¿Eliminar la actividad “${reg.actividad}”?`)) return;
    state.registros = state.registros.filter((r) => String(r.id) !== String(id));
    save();
    try {
      $("#editRegistroDialog")?.close();
    } catch (_) {}
    refreshResumen();
    toast("Registro eliminado");
  }

  function formatFechas(fechas) {
    return (fechas || [])
      .map((t) => {
        const d = new Date(Number(t));
        if (Number.isNaN(d.getTime())) return "";
        return d.toLocaleDateString("es-DO", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      })
      .filter(Boolean)
      .join(", ");
  }

  function buildPrintHtml() {
    const empresa =
      rememberEmpresa($("#empresaReporte")?.value || state.empresaActual) ||
      "Sin compañía";
    const rows = resumenPorColaborador();
    const total = rows.reduce((a, r) => a + r.total, 0);
    const totalServicios = new Set(
      state.registros.flatMap((r) => r.servicios || [])
    ).size;

    const blocks = rows
      .map((r, idx) => {
        const bg = COLORES_CAJA[idx % COLORES_CAJA.length];
        const body = r.regs
          .map((reg) => {
            const servicios = (reg.servicios || [])
              .map((s) => {
                const m = Number(reg.montosPorServicio?.[s] || 0);
                const label = m > 0 ? `${s} (${formatMonto(m)})` : s;
                return `<div class="bullet">- ${escapeHtml(label)}</div>`;
              })
              .join("");
            const fechasTxt = formatFechas(reg.fechas);
            return `
              <div class="sec-title act-title">ACTIVIDAD:</div>
              <div class="bullet">* ${escapeHtml(reg.actividad || "")}</div>
              <div class="sec-title">SERVICIOS:</div>
              ${servicios || `<div class="bullet">-</div>`}
              ${
                fechasTxt
                  ? `<div class="bullet" style="margin-top:4px">Fechas: ${escapeHtml(
                      fechasTxt
                    )}</div>`
                  : ""
              }
              <div class="subtotal">Sub-total: ${formatMonto(reg.montoTotal)}</div>
            `;
          })
          .join("");

        return `
          <div class="colab-block">
            <div class="colab-name">${escapeHtml(r.colaborador)}</div>
            <div class="colab-box" style="background:${bg}">
              <div class="meta-line">
                Cédula: ${formatCedula(r.cedula)} &nbsp;|&nbsp;
                Banco: ${escapeHtml(r.banco || "")} &nbsp;|&nbsp;
                Tipo: ${escapeHtml(r.tipoCuenta || "")} &nbsp;|&nbsp;
                Cuenta: ${escapeHtml(r.cuenta || "")}
              </div>
              ${body}
              <div class="colab-foot">${formatMonto(r.total)} | Días: ${r.dias}</div>
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="pdf-header">
        <h1 class="pdf-company">${escapeHtml(empresa)}</h1>
        <div class="pdf-totals">
          <div class="pay">TOTAL A PAGAR: ${formatMonto(total)}</div>
          <div>Colaboradores: ${rows.length}</div>
          <div>Registros: ${state.registros.length}</div>
          <div>Servicios: ${totalServicios}</div>
        </div>
      </div>
      ${blocks || "<p>Sin registros</p>"}
      <div class="footer">Creado por Eliezer Cruz</div>
    `;
  }

  function requireEmpresa() {
    if (!($("#empresaReporte")?.value || "").trim()) {
      toast("Escribe el nombre de la compañía");
      $("#empresaReporte")?.focus();
      return false;
    }
    return true;
  }

  function openPreview() {
    if (!requireEmpresa()) return;
    $("#previewContent").innerHTML = buildPrintHtml();
    $("#previewDialog").showModal();
  }

  function runPrint(html) {
    // Cierra la vista previa para que no se imprima encima
    try {
      $("#previewDialog")?.close();
    } catch (_) {}
    const area = $("#printArea");
    area.innerHTML = html;
    area.hidden = false;
    area.removeAttribute("hidden");
    area.setAttribute("aria-hidden", "false");
    // Pequeña espera para que Safari pinte solo #printArea
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        area.hidden = true;
        area.setAttribute("hidden", "");
        area.innerHTML = "";
        area.setAttribute("aria-hidden", "true");
      }, 400);
    }, 50);
  }

  async function printResumen() {
    if (!requireEmpresa()) return;
    try {
      $("#previewDialog")?.close();
    } catch (_) {}

    // En iPhone / PWA window.print() suele fallar: entregar PDF real
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

    if (isStandalone || isIOS || !window.print) {
      const empresa =
        rememberEmpresa($("#empresaReporte")?.value || state.empresaActual) ||
        "Reporte";
      toast("Generando PDF…");
      try {
        const file = await buildResumenPdfFile(empresa);
        preparedPdfShare = { key: resumenShareKey(empresa), file };
        const shareData = { files: [file], title: `Resumen ${empresa}` };
        if (navigator.share && navigator.canShare?.(shareData)) {
          if (
            navigator.userActivation &&
            navigator.userActivation.isActive === false
          ) {
            downloadPdfFile(file);
            toast("PDF listo — ábrelo para imprimir");
            return;
          }
          await navigator.share(shareData);
          toast("PDF listo");
          return;
        }
        downloadPdfFile(file);
        toast("PDF descargado — ábrelo para imprimir");
      } catch (err) {
        console.error(err);
        toast("No se pudo generar el PDF");
      }
      return;
    }

    runPrint(buildPrintHtml());
  }

  function buildShareText() {
    const empresa =
      rememberEmpresa($("#empresaReporte")?.value || state.empresaActual) ||
      "Sin compañía";
    const rows = resumenPorColaborador();
    const total = rows.reduce((a, r) => a + r.total, 0);
    const lines = [
      empresa,
      `TOTAL A PAGAR: ${formatMonto(total)}`,
      `Colaboradores: ${rows.length}`,
      "",
    ];
    rows.forEach((r) => {
      lines.push(r.colaborador);
      lines.push(
        `Cédula: ${formatCedula(r.cedula)} | Banco: ${r.banco} | Tipo: ${r.tipoCuenta} | Cuenta: ${r.cuenta}`
      );
      r.regs.forEach((reg) => {
        lines.push(`ACTIVIDAD: ${reg.actividad}`);
        (reg.servicios || []).forEach((s) => {
          const m = Number(reg.montosPorServicio?.[s] || 0);
          lines.push(m > 0 ? `- ${s} (${formatMonto(m)})` : `- ${s}`);
        });
        const fechasTxt = formatFechas(reg.fechas);
        if (fechasTxt) lines.push(`Fechas: ${fechasTxt}`);
        lines.push(`Sub-total: ${formatMonto(reg.montoTotal)}`);
      });
      lines.push(`${formatMonto(r.total)} | Días: ${r.dias}`);
      lines.push("");
    });
    return lines.join("\n");
  }

  let preparedPdfShare = null; // { key, file }

  function resumenShareKey(empresa) {
    return [
      empresa,
      state.registros.length,
      state.registros
        .map(
          (r) =>
            `${r.id || ""}:${r.montoTotal || 0}:${(r.servicios || []).join("+")}`
        )
        .join("|"),
    ].join("::");
  }

  function createPdfPageShell(widthPx) {
    const page = document.createElement("div");
    page.className = "print-doc pdf-page";
    // Altura automática y visible para el layout: si se fija la altura y
    // overflow:hidden, Safari infla scrollHeight y manda 1 colaborador por hoja.
    page.style.cssText = [
      "position:absolute",
      "left:0",
      "top:0",
      `width:${widthPx}px`,
      "height:auto",
      "background:#fff",
      "color:#111",
      "padding:24px",
      "box-sizing:border-box",
      "overflow:visible",
      "visibility:hidden",
      "pointer-events:none",
      "z-index:-1",
    ].join(";");
    return page;
  }

  function pageUsedHeight(page) {
    const cs = getComputedStyle(page);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    let used = padTop;
    [...page.children].forEach((kid) => {
      const kcs = getComputedStyle(kid);
      const mt = parseFloat(kcs.marginTop) || 0;
      const mb = parseFloat(kcs.marginBottom) || 0;
      const h = kid.offsetHeight || kid.getBoundingClientRect().height || 0;
      used += mt + h + mb;
    });
    return used + padBottom;
  }

  function pageOverflows(page, pageH) {
    if (!page.children.length) return false;
    // Unos px de margen para que el recorte del PDF no coma la última línea
    return pageUsedHeight(page) > pageH - 6;
  }

  function preparePageForCapture(page, pageH) {
    page.style.height = `${pageH}px`;
    page.style.overflow = "hidden";
    page.style.visibility = "visible";
    page.style.position = "fixed";
    page.style.left = "-12000px";
    page.style.top = "0";
  }

  async function captureNodeToPdfPage(pdf, node, isFirst) {
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r))
    );
    const canvas = await window.html2canvas(node, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      width: node.offsetWidth,
      height: node.offsetHeight,
      windowWidth: node.offsetWidth,
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    if (!isFirst) pdf.addPage();
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.92),
      "JPEG",
      0,
      0,
      pageWidth,
      pageHeight
    );
  }

  async function addTallBlockAsPages(pdf, blockNode, pageW, pageH, startFirst) {
    // Colaborador más alto que una hoja: páginas solo para él
    const wrap = createPdfPageShell(pageW);
    wrap.style.height = "auto";
    wrap.style.minHeight = `${pageH}px`;
    wrap.style.overflow = "visible";
    wrap.style.visibility = "visible";
    wrap.style.position = "fixed";
    wrap.style.left = "-12000px";
    wrap.appendChild(blockNode.cloneNode(true));
    document.body.appendChild(wrap);
    try {
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      );
      const canvas = await window.html2canvas(wrap, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
        windowWidth: pageW,
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const canvasPageH = Math.max(
        1,
        Math.round(canvas.width * (pageH / pageW))
      );
      const pageCanvas = document.createElement("canvas");
      const ctx = pageCanvas.getContext("2d");
      let y = 0;
      let first = startFirst;
      while (y < canvas.height) {
        const h = Math.min(canvasPageH, canvas.height - y);
        pageCanvas.width = canvas.width;
        pageCanvas.height = canvasPageH;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (!first) pdf.addPage();
        first = false;
        pdf.addImage(
          pageCanvas.toDataURL("image/jpeg", 0.92),
          "JPEG",
          0,
          0,
          pageWidth,
          pageHeight
        );
        y += canvasPageH;
      }
      return false;
    } finally {
      wrap.remove();
    }
  }

  async function buildResumenPdfFile(empresa) {
    if (!window.html2canvas || !window.jspdf?.jsPDF) {
      throw new Error("Librerías PDF no cargadas");
    }

    const PAGE_W = 816;
    const PAGE_H = Math.round((PAGE_W * 11) / 8.5); // letter

    const measure = document.createElement("div");
    measure.className = "print-doc";
    measure.setAttribute("aria-hidden", "true");
    measure.style.cssText = `position:fixed;left:-12000px;top:0;width:${PAGE_W}px;background:#fff;color:#111;padding:24px;box-sizing:border-box;z-index:-1;`;
    measure.innerHTML = buildPrintHtml();
    document.body.appendChild(measure);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "letter",
    });

    try {
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      );

      const header = measure.querySelector(".pdf-header");
      const blocks = [...measure.querySelectorAll(".colab-block")];
      const footer = measure.querySelector(".footer");

      // Piezas en orden: encabezado (solo 1ª vez), colaboradores, pie
      const pieces = [];
      if (header) pieces.push(header);
      pieces.push(...blocks);
      if (footer) pieces.push(footer);

      let page = createPdfPageShell(PAGE_W);
      document.body.appendChild(page);
      let isFirstPdfPage = true;

      const flushPage = async () => {
        if (!page.childNodes.length) return;
        preparePageForCapture(page, PAGE_H);
        await captureNodeToPdfPage(pdf, page, isFirstPdfPage);
        isFirstPdfPage = false;
        page.remove();
        page = createPdfPageShell(PAGE_W);
        document.body.appendChild(page);
      };

      // Empaqueta: si cabe en la hoja actual, se queda; si no, nueva hoja y ahí empieza
      for (const node of pieces) {
        const clone = node.cloneNode(true);
        page.appendChild(clone);
        void page.offsetHeight;

        if (!pageOverflows(page, PAGE_H)) {
          continue; // cabe: mezcla con los que ya están
        }

        // No cabe con lo anterior → sacar y abrir hoja nueva
        if (page.childNodes.length > 1) {
          clone.remove();
          await flushPage();
          page.appendChild(clone);
          void page.offsetHeight;
        }

        // Si aún así no cabe solo en una hoja → partir solo ese colaborador
        if (pageOverflows(page, PAGE_H)) {
          clone.remove();
          if (page.childNodes.length) await flushPage();
          page.remove();
          isFirstPdfPage = await addTallBlockAsPages(
            pdf,
            node,
            PAGE_W,
            PAGE_H,
            isFirstPdfPage
          );
          page = createPdfPageShell(PAGE_W);
          document.body.appendChild(page);
        }
      }

      await flushPage();
      page.remove();

      const blob = pdf.output("blob");
      const safeName = empresa.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 40);
      const file = new File([blob], `Resumen_${safeName}.pdf`, {
        type: "application/pdf",
      });
      return file;
    } finally {
      measure.remove();
      document.querySelectorAll(".pdf-page").forEach((n) => n.remove());
    }
  }

  function downloadPdfFile(file) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  async function compartirResumen() {
    if (!requireEmpresa()) return;
    try {
      $("#previewDialog")?.close();
    } catch (_) {}

    const empresa =
      rememberEmpresa($("#empresaReporte")?.value || state.empresaActual) ||
      "Reporte";
    const key = resumenShareKey(empresa);

    let file =
      preparedPdfShare && preparedPdfShare.key === key
        ? preparedPdfShare.file
        : null;

    if (!file) {
      toast("Generando PDF…");
      try {
        file = await buildResumenPdfFile(empresa);
        preparedPdfShare = { key, file };
      } catch (err) {
        console.error(err);
        toast("No se pudo generar el PDF");
        return;
      }
    }

    const shareData = {
      files: [file],
      title: `Resumen ${empresa}`,
    };

    try {
      if (navigator.share && navigator.canShare?.(shareData)) {
        // Si la generación tardó, iOS pierde la activación: pedir segundo toque
        if (navigator.userActivation && navigator.userActivation.isActive === false) {
          toast("PDF listo — pulsa Compartir otra vez");
          return;
        }
        await navigator.share(shareData);
        toast("PDF compartido");
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      console.error(err);
    }

    // Fallback: descargar PDF real (nunca HTML/XML)
    downloadPdfFile(file);
    toast("PDF descargado");
  }

  function colabFromRegistro(r) {
    const id = r.id && String(r.id).startsWith("c_") ? r.id : r.colabId || newColabId();
    return {
      id,
      colaborador: r.colaborador || "",
      cedula: cleanCedula(r.cedula),
      cuenta: String(r.cuenta || "").replace(/\D/g, ""),
      tipoCuenta: r.tipoCuenta || "",
      banco: r.banco || "",
      correoElectronico: r.correoElectronico || "",
    };
  }

  function normalizeRegistro(r) {
    const montos =
      r.montosPorServicio && typeof r.montosPorServicio === "object"
        ? r.montosPorServicio
        : {};
    return {
      id: r.id || Date.now(),
      colabId: r.colabId || "",
      colaborador: r.colaborador || "",
      cedula: cleanCedula(r.cedula),
      cuenta: String(r.cuenta || "").replace(/\D/g, ""),
      tipoCuenta: r.tipoCuenta || "",
      banco: r.banco || "",
      correoElectronico: r.correoElectronico || "",
      actividad: r.actividad || "",
      servicios: Array.isArray(r.servicios) ? r.servicios : [],
      montoPorActividad: Number(r.montoPorActividad) || 0,
      montosPorServicio: montos,
      fechas: Array.isArray(r.fechas) ? r.fechas.map(Number) : [],
      montoTotal: Number(r.montoTotal) || 0,
    };
  }

  function asArray(value) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") return Object.values(value);
    return [];
  }

  function asObjectMap(value) {
    if (!value) return {};
    if (Array.isArray(value)) {
      const map = {};
      value.forEach((r) => {
        const ced = cleanCedula(r?.cedula);
        if (ced) map[ced] = r;
      });
      return map;
    }
    if (typeof value === "object") return value;
    return {};
  }

  /** Acepta backup web, BackupData Windows/Android o app_data.json. */
  function normalizeImportedBackup(data) {
    if (!data || typeof data !== "object") throw new Error("Archivo inválido");

    const next = defaultState();
    next.usuario = data.usuario || state.usuario || "";
    next.contrasena = data.contrasena || state.contrasena || "";

    const desktopRegs = data.registrosPagos ?? data.registrosPago;
    const desktopColabs = data.colaboradoresTemporales;
    const isDesktop =
      desktopColabs != null ||
      desktopRegs != null ||
      data.serviciosPersonalizados != null ||
      data.tiposCuentaPersonalizados != null ||
      data.bancosPersonalizados != null;

    if (isDesktop) {
      const colabMap = asObjectMap(desktopColabs);
      Object.values(colabMap).forEach((r) => {
        const c = colabFromRegistro(r || {});
        if (c.cedula || c.colaborador) next.colaboradores[c.id] = c;
      });
      // Si solo hay registros, también arma colaboradores desde ellos
      // (cada nombre distinto con misma cédula = colaborador aparte)
      asArray(desktopRegs).forEach((r) => {
        const exists = Object.values(next.colaboradores).some(
          (c) =>
            c.cedula === cleanCedula(r.cedula) &&
            String(c.colaborador || "").toLowerCase() ===
              String(r.colaborador || "").toLowerCase()
        );
        if (!exists) {
          const c = colabFromRegistro(r || {});
          if (c.cedula || c.colaborador) next.colaboradores[c.id] = c;
        }
      });
      next.registros = asArray(desktopRegs).map((r) => {
        const norm = normalizeRegistro(r);
        const match = Object.values(next.colaboradores).find(
          (c) =>
            c.cedula === norm.cedula &&
            String(c.colaborador || "").toLowerCase() ===
              String(norm.colaborador || "").toLowerCase()
        );
        return match ? { ...norm, colabId: match.id } : norm;
      });
      next.serviciosExtra = asArray(data.serviciosPersonalizados);
      next.tiposExtra = asArray(data.tiposCuentaPersonalizados);
      next.bancosExtra = asArray(data.bancosPersonalizados);
      return completarActividades(next);
    }

    // Formato web nativo
    if (data.colaboradores && typeof data.colaboradores === "object") {
      next.colaboradores = migrateColaboradoresMap(data.colaboradores);
    }
    next.registros = asArray(data.registros).map((r) => {
      const norm = normalizeRegistro(r);
      if (norm.colabId && next.colaboradores[norm.colabId]) return norm;
      const match = Object.values(next.colaboradores).find(
        (c) =>
          c.cedula === norm.cedula &&
          String(c.colaborador || "").toLowerCase() ===
            String(norm.colaborador || "").toLowerCase()
      );
      return match ? { ...norm, colabId: match.id } : norm;
    });
    next.serviciosExtra = asArray(data.serviciosExtra);
    next.actividadesLista = asArray(data.actividadesLista);
    next.actividadesOcultas = asArray(data.actividadesOcultas);
    next.tiposExtra = asArray(data.tiposExtra);
    next.bancosExtra = asArray(data.bancosExtra);
    next.empresas = [
      ...new Set([
        ...(defaultState().empresas || []),
        ...asArray(data.empresas),
        ...(data.empresaActual ? [data.empresaActual] : []),
      ]),
    ];
    next.empresaActual = data.empresaActual || state.empresaActual || next.empresas[0] || "";
    return completarActividades(next);
  }

  function completarActividades(target) {
    target.actividadesLista = (target.actividadesLista || [])
      .map((a) => String(a).trim())
      .filter(Boolean);
    target.actividadesOcultas = (target.actividadesOcultas || [])
      .map((a) => String(a).trim())
      .filter(Boolean);
    const ocultas = new Set(
      target.actividadesOcultas.map((a) => a.toLowerCase())
    );
    (target.registros || []).forEach((r) => {
      const n = String(r.actividad || "").trim();
      if (!n || ocultas.has(n.toLowerCase())) return;
      if (!target.actividadesLista.some((a) => a.toLowerCase() === n.toLowerCase())) {
        target.actividadesLista.push(n);
      }
    });
    return target;
  }

  function applyImportedText(rawText, sourceLabel) {
    const raw = String(rawText || "").trim().replace(/^\uFEFF/, "");
    if (!raw) throw new Error("El texto está vacío");
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error("No es un JSON válido. Abre el archivo en Notas, copia TODO y pégalo aquí.");
    }
    state = normalizeImportedBackup(data);
    save();
    const nColab = Object.keys(state.colaboradores).length;
    const nReg = state.registros.length;
    if (nColab === 0 && nReg === 0) {
      $("#backupStatus").textContent =
        `Se leyó el archivo (${sourceLabel}), pero venía sin colaboradores ni pagos. Exporta de nuevo en Windows: Backup → Exportar Datos.`;
      toast("JSON vacío de datos");
      return;
    }
    $("#backupStatus").textContent = `Importado (${sourceLabel}): ${nColab} colaborador(es), ${nReg} registro(s).`;
    toast("Backup importado");
  }

  function exportBackup() {
    // Exporta en formato compatible con Windows/Android + campos web
    const payload = {
      version: 1,
      fechaCreacion: new Date().toISOString(),
      registrosPagos: state.registros,
      colaboradoresTemporales: Object.fromEntries(
        Object.entries(state.colaboradores).map(([id, c]) => [
          id,
          {
            ...c,
            id,
            actividad: "",
            servicios: [],
            fechas: [],
            montoTotal: 0,
            montoPorActividad: 0,
            montosPorServicio: {},
          },
        ])
      ),
      serviciosPersonalizados: state.serviciosExtra,
      tiposCuentaPersonalizados: state.tiposExtra,
      bancosPersonalizados: state.bancosExtra,
      // extras web (login del iPhone)
      usuario: state.usuario,
      contrasena: state.contrasena,
      colaboradores: state.colaboradores,
      registros: state.registros,
      serviciosExtra: state.serviciosExtra,
      actividadesLista: state.actividadesLista,
      actividadesOcultas: state.actividadesOcultas,
      tiposExtra: state.tiposExtra,
      bancosExtra: state.bancosExtra,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `PagoColaborador_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    $("#backupStatus").textContent = "Backup exportado (compatible con Windows).";
  }

  function importBackup(file) {
    if (!file) {
      $("#backupStatus").textContent = "No se eligió archivo.";
      return;
    }
    $("#backupStatus").textContent = `Leyendo ${file.name || "archivo"}…`;
    const reader = new FileReader();
    reader.onerror = () => {
      $("#backupStatus").textContent =
        "iPhone no pudo leer el archivo. Ábrelo en Notas, copia todo y usa “Importar texto pegado”.";
      toast("Usa pegar JSON");
    };
    reader.onload = () => {
      try {
        applyImportedText(reader.result, file.name || "archivo");
      } catch (err) {
        console.error(err);
        $("#backupStatus").textContent = err.message || "No se pudo importar el archivo.";
        toast("Backup inválido");
      }
    };
    // text/plain ayuda en Safari iOS
    try {
      reader.readAsText(file, "UTF-8");
    } catch {
      reader.readAsText(file);
    }
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  // ----- Events -----
  function wire() {
    bindCedulaInput($("#formAgregar [name=cedula]"));
    bindCedulaInput($("#formModificar [name=cedula]"));

    $("#loginBtn").addEventListener("click", tryLogin);
    $("#setupBtn").addEventListener("click", setupAccess);
    $("#loginPass").addEventListener("keydown", (e) => {
      if (e.key === "Enter") (!state.usuario ? setupAccess : tryLogin)();
    });
    $("#rememberCreds")?.addEventListener("change", () => {
      applyRememberFlag();
      save();
    });
    $("#openSettings").addEventListener("click", openSettingsDialog);
    $("#closeSettings").addEventListener("click", () => $("#settingsDialog").close());
    $("#saveCredsBtn").addEventListener("click", saveCredentialsFromSettings);
    $("#resetApp").addEventListener("click", () => {
      if (!confirm("¿Borrar usuario, colaboradores y pagos de este dispositivo?")) return;
      state = defaultState();
      save();
      $("#settingsDialog").close();
      refreshLogin();
      showScreen("login");
      toast("Aplicación reseteada");
    });

    $("#logoutBtn").addEventListener("click", () => {
      state.sesionActiva = false;
      save();
      showScreen("login");
      refreshLogin();
    });

    $$("[data-go]").forEach((btn) =>
      btn.addEventListener("click", () => showScreen(btn.dataset.go))
    );
    $$("[data-back]").forEach((btn) =>
      btn.addEventListener("click", () => showScreen("menu"))
    );

    $("#formAgregar").addEventListener("submit", onAgregar);
    $("#addTipoBtn").addEventListener("click", () => {
      const t = prompt("Nuevo tipo de cuenta:");
      if (!t?.trim()) return;
      state.tiposExtra = [...new Set([...state.tiposExtra, t.trim()])];
      save();
      fillSelects("Add");
      $("#tipoCuentaAdd").value = t.trim();
    });
    $("#addBancoBtn").addEventListener("click", () => {
      const t = prompt("Nuevo banco:");
      if (!t?.trim()) return;
      state.bancosExtra = [...new Set([...state.bancosExtra, t.trim()])];
      save();
      fillSelects("Add");
      $("#bancoAdd").value = t.trim();
    });

    $("#modificarSelect").addEventListener("change", onModificarSelect);
    $("#formModificar").addEventListener("submit", onModificar);

    $("#listaEliminar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del]");
      if (!btn) return;
      const id = btn.dataset.del;
      const name = state.colaboradores[id]?.colaborador || id;
      if (!confirm(`¿Eliminar a ${name}?`)) return;
      delete state.colaboradores[id];
      // No borra registros históricos; solo el colaborador de la lista
      save();
      refreshEliminar();
      toast("Colaborador eliminado");
    });

    $("#registroColab").addEventListener("change", onRegistroColabChange);
    $("#registroServicio").addEventListener("change", addServicioSeleccionado);
    $("#addServicioBtn").addEventListener("click", () => {
      const t = prompt("Nuevo servicio:");
      if (!t?.trim()) return;
      // Si estaba oculto, al crearlo/agregarlo de nuevo lo mostramos
      state.serviciosOcultos = (state.serviciosOcultos || []).filter((s) => s !== t.trim());
      state.serviciosExtra = [...new Set([...state.serviciosExtra, t.trim()])];
      save();
      fillSelect($("#registroServicio"), serviciosAll(), "Elegir servicio");
      $("#registroServicio").value = t.trim();
      addServicioSeleccionado();
    });
    $("#editServicioListaBtn").addEventListener("click", () =>
      editarServicioDeLista($("#registroServicio"))
    );
    $("#delServicioListaBtn").addEventListener("click", eliminarServicioDeLista);
    $("#serviciosChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-rm-serv]");
      if (!btn) return;
      const s = btn.dataset.rmServ;
      selectedServicios = selectedServicios.filter((x) => x !== s);
      delete montosPorServicio[s];
      renderServicios();
      updateRegistroTotal();
    });
    $("#serviciosChips").addEventListener("input", (e) => {
      const input = e.target.closest("[data-monto]");
      if (!input) return;
      montosPorServicio[input.dataset.monto] = input.value;
      updateRegistroTotal();
    });
    $("#addFechaBtn").addEventListener("click", () => {
      agregarFechaEn($("#fechaPicker"), fechasSeleccionadas, () => {
        renderFechas();
        updateRegistroTotal();
      });
    });
    $("#fechaPicker").addEventListener("change", () => {
      if (!$("#fechaPicker").value) return;
      agregarFechaEn($("#fechaPicker"), fechasSeleccionadas, () => {
        renderFechas();
        updateRegistroTotal();
      });
    });
    $("#fechasChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-rm-fecha]");
      if (!btn) return;
      fechasSeleccionadas = fechasSeleccionadas.filter((x) => x !== btn.dataset.rmFecha);
      renderFechas();
      updateRegistroTotal();
    });
    $("#formRegistro").addEventListener("submit", onGuardarRegistro);
    $("#addOtraActividad").addEventListener("click", onAgregarOtraActividad);
    $("#addActividadBtn").addEventListener("click", () =>
      agregarActividadALista($("#registroActividad"))
    );
    $("#editActividadListaBtn").addEventListener("click", () =>
      editarActividadDeLista($("#registroActividad"))
    );
    $("#delActividadListaBtn").addEventListener("click", () =>
      borrarActividadDeLista($("#registroActividad"))
    );

    $("#limpiarHistorial").addEventListener("click", () => {
      if (!confirm("¿Borrar todos los registros de actividad?")) return;
      state.registros = [];
      save();
      refreshHistorial();
      toast("Historial limpio");
    });

    $("#listaResumen").addEventListener("click", (e) => {
      const editBtn = e.target.closest("[data-edit-reg]");
      if (editBtn) {
        openEditRegistro(editBtn.dataset.editReg, false);
        return;
      }
      const delBtn = e.target.closest("[data-del-reg]");
      if (delBtn) deleteRegistro(delBtn.dataset.delReg);
    });
    $("#irRegistroDesdeResumen").addEventListener("click", () => {
      if (!Object.keys(state.colaboradores).length) {
        toast("Agrega un colaborador primero");
        return showScreen("agregar");
      }
      openEditRegistro(null, true);
    });
    $("#formEditRegistro").addEventListener("submit", saveEditRegistro);
    $("#addOtraActividadEdit").addEventListener("click", onAgregarOtraActividadEdit);
    $("#editAddActividadBtn").addEventListener("click", () =>
      agregarActividadALista($("#editActividad"))
    );
    $("#editRenameActividadBtn").addEventListener("click", () =>
      editarActividadDeLista($("#editActividad"))
    );
    $("#editDelActividadBtn").addEventListener("click", () =>
      borrarActividadDeLista($("#editActividad"))
    );
    $("#cancelEditRegistro").addEventListener("click", () =>
      $("#editRegistroDialog").close()
    );
    $("#deleteEditRegistro").addEventListener("click", () => {
      const id = $("#editRegistroId").value;
      if (id) deleteRegistro(id);
    });
    $("#editAddServicioBtn").addEventListener("click", addEditServicioSeleccionado);
    $("#editServicioSelect").addEventListener("change", addEditServicioSeleccionado);
    $("#editRenameServicioBtn").addEventListener("click", () =>
      editarServicioDeLista($("#editServicioSelect"))
    );
    $("#editNewServicioBtn").addEventListener("click", () => {
      const t = prompt("Nuevo servicio:");
      if (!t?.trim()) return;
      state.serviciosOcultos = (state.serviciosOcultos || []).filter((s) => s !== t.trim());
      state.serviciosExtra = [...new Set([...state.serviciosExtra, t.trim()])];
      save();
      fillSelect($("#editServicioSelect"), serviciosAll(), "Elegir servicio");
      $("#editServicioSelect").value = t.trim();
      addEditServicioSeleccionado();
    });
    $("#editServiciosList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-edit-rm-serv]");
      if (!btn) return;
      const s = btn.dataset.editRmServ;
      editSelectedServicios = editSelectedServicios.filter((x) => x !== s);
      delete editMontosPorServicio[s];
      renderEditServicios();
    });
    $("#editServiciosList").addEventListener("input", (e) => {
      const input = e.target.closest("[data-edit-monto]");
      if (!input) return;
      editMontosPorServicio[input.dataset.editMonto] = input.value;
      updateEditTotal();
    });
    $("#editAddFechaBtn").addEventListener("click", () => {
      agregarFechaEn($("#editFechaPicker"), editFechasSeleccionadas, () => {
        renderEditFechas();
      });
    });
    $("#editFechaPicker").addEventListener("change", () => {
      if (!$("#editFechaPicker").value) return;
      agregarFechaEn($("#editFechaPicker"), editFechasSeleccionadas, () => {
        renderEditFechas();
      });
    });
    $("#editFechasList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-edit-rm-fecha]");
      if (!btn) return;
      editFechasSeleccionadas = editFechasSeleccionadas.filter(
        (x) => x !== btn.dataset.editRmFecha
      );
      renderEditFechas();
    });

    $("#imprimirResumen").addEventListener("click", printResumen);
    $("#compartirResumen").addEventListener("click", () => compartirResumen());
    $("#vistaPrevia").addEventListener("click", openPreview);
    $("#printFromPreview").addEventListener("click", () => {
      printResumen();
    });
    $("#shareFromPreview").addEventListener("click", () => compartirResumen());
    $("#closePreview").addEventListener("click", () => $("#previewDialog").close());

    $("#exportBackup").addEventListener("click", exportBackup);
    $("#importBackup").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) importBackup(file);
      e.target.value = "";
    });
    $("#importPasteBtn").addEventListener("click", () => {
      try {
        applyImportedText($("#pasteBackup").value, "texto pegado");
      } catch (err) {
        $("#backupStatus").textContent = err.message || "No se pudo importar.";
        toast("Backup inválido");
      }
    });
    $("#importClipboardBtn").addEventListener("click", async () => {
      try {
        if (!navigator.clipboard?.readText) {
          throw new Error("Este iPhone no permite leer el portapapeles aquí. Pega manualmente en la caja de texto.");
        }
        const text = await navigator.clipboard.readText();
        $("#pasteBackup").value = text;
        applyImportedText(text, "portapapeles");
      } catch (err) {
        $("#backupStatus").textContent = err.message || "No se pudo leer el portapapeles.";
        toast("Pega el JSON a mano");
      }
    });
  }

  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Persiste migración de IDs (cédulas repetidas permitidas)
  save();
  wire();
  refreshLogin();
  // Si guardó credenciales y dejó sesión activa, entra directo
  if (state.sesionActiva && state.recordarCredenciales && state.usuario && state.contrasena) {
    showScreen("menu");
  } else {
    showScreen("login");
  }
  registerSW();
})();
