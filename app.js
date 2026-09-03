const modal = document.querySelector("#movement-modal");
const form = document.querySelector("#movement-form");
const authScreen = document.querySelector("#auth-screen");
const app = document.querySelector(".app");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const logoutButton = document.querySelector("#logout-button");

const content = document.querySelector(".content");
const dashboardContent = content.innerHTML;
const toast = document.querySelector("#toast");
const userMenu = document.querySelector(".user");
const userMenuPanel = document.querySelector("#user-menu-panel");
const topUserSelect = document.querySelector("#top-user-select");
const headerTitle = document.querySelector(".header-title h1");
const headerDescription = document.querySelector(".header-title p");
const notificationPanel = document.querySelector("#notification-panel");
const notificationList = document.querySelector("#notification-list");
const helpModal = document.querySelector("#help-modal");

const accountSeed = [
    { username: "iest", password: "iestanahuac", name: "IEST", role: "coordinador", center: "Todos los centros" },
    { username: "encargado", password: "encargado123", name: "Juan Pérez", role: "encargado de centro", center: "Centro Horizonte" },
    { username: "voluntario", password: "voluntario123", name: "Ana García", role: "voluntario de centro", center: "Centro Amanecer" },
    { username: "receptora", password: "receptora123", name: "Fundación Amanecer", role: "institución receptora", center: "Centro Amanecer" }
];
let accounts = [];
let currentUser = JSON.parse(sessionStorage.getItem("acopio-session") || "null");
let database;
const rolePermissions = {
    coordinador: ["dashboard", "centros", "campanas", "inventario", "recepciones", "entregas", "mermas", "transferencias", "ajustes", "usuarios", "reportes"],
    "encargado de centro": ["dashboard", "inventario", "recepciones", "entregas", "mermas", "transferencias", "ajustes", "usuarios"],
    "voluntario de centro": ["dashboard", "recepciones", "entregas", "usuarios"],
    "institución receptora": ["dashboard", "entregas", "usuarios"]
};
const roleMigration = { encargado: "encargado de centro", voluntario: "voluntario de centro", "encargado de merma": "encargado de centro" };

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open("AcopioControlDB", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("users", { keyPath: "username" });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function databaseRequest(mode, action) {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction("users", mode);
        const request = action(transaction.objectStore("users"));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function hashPassword(password, salt) {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: encoder.encode(salt), iterations: 100000, hash: "SHA-256" }, key, 256);
    return Array.from(new Uint8Array(bits)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function initializeDatabase() {
    database = await openDatabase();
    const storedAccounts = await databaseRequest("readonly", (store) => store.getAll());
    if (!storedAccounts.length) {
        const seededAccounts = await Promise.all(accountSeed.map(async (account) => ({
            ...account,
            passwordHash: await hashPassword(account.password, account.username),
            password: undefined
        })));
        await new Promise((resolve, reject) => {
            const transaction = database.transaction("users", "readwrite");
            seededAccounts.forEach((account) => transaction.objectStore("users").put(account));
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error);
        });
        accounts = seededAccounts;
    } else {
        accounts = storedAccounts;
        const migratedAccounts = accounts.map((account) => ({
            ...account,
            role: roleMigration[account.role] || account.role
        }));
        const missingAccounts = accountSeed.filter((seed) => !migratedAccounts.some((account) => account.username === seed.username));
        const newAccounts = await Promise.all(missingAccounts.map(async (account) => ({
            ...account,
            passwordHash: await hashPassword(account.password, account.username),
            password: undefined
        })));
        if (migratedAccounts.some((account, index) => account.role !== accounts[index].role) || newAccounts.length) {
            await new Promise((resolve, reject) => {
                const transaction = database.transaction("users", "readwrite");
                [...migratedAccounts, ...newAccounts].forEach((account) => transaction.objectStore("users").put(account));
                transaction.oncomplete = resolve;
                transaction.onerror = () => reject(transaction.error);
            });
        }
        accounts = [...migratedAccounts, ...newAccounts];
        const mainAccount = accountSeed[0];
        const existingMainAccount = accounts.find((account) => account.username === mainAccount.username);
        const migratedAccount = {
            ...mainAccount,
            passwordHash: await hashPassword(mainAccount.password, mainAccount.username),
            password: undefined
        };
        if (!existingMainAccount || existingMainAccount.passwordHash !== migratedAccount.passwordHash) {
            await databaseRequest("readwrite", (store) => store.put(migratedAccount));
            accounts = [...accounts.filter((account) => account.username !== mainAccount.username), migratedAccount];
        }
    }
}

async function authenticate(username, password) {
    const account = await databaseRequest("readonly", (store) => store.get(username));
    if (!account || account.passwordHash !== await hashPassword(password, account.username)) return null;
    return account;
}

const pages = {
    centros: {
        title: "Centros de acopio",
        description: "Administra sedes, responsables y capacidad operativa.",
        stats: [["Centros registrados", "12"], ["Activos hoy", "10"], ["Capacidad usada", "68%"]],
        heading: "Red de centros",
        subheading: "Estado operativo y responsables asignados",
        rows: [["Centro de acopio: Kirby Clash", "IEST Anahuac", "Tampico, Tamaulipas", "Juan Pérez", "Despensa 2026 · Emergencia Norte"], ["Centro Esperanza", "IEST Anahuac", "Tampico, Tamaulipas", "María López", "Apoyo Escolar · Despensa 2026"], ["Centro Renacer", "IEST Anahuac", "Tampico, Tamaulipas", "Carlos Ramírez", "Invierno 2026 · Emergencia Norte"], ["Centro Amanecer", "IEST Anahuac", "Tampico, Tamaulipas", "Ana García", "Apoyo Escolar · Invierno 2026"], ["Centro Solidario", "IEST Anahuac", "Tampico, Tamaulipas", "Lucía Torres", "Despensa 2026"]]
    },
    campanas: {
        title: "Campañas",
        description: "Coordina objetivos, centros participantes y avances.",
        stats: [["Campañas activas", "4"], ["Centros participantes", "8"], ["Meta del trimestre", "72%"]],
        heading: "Campañas en curso",
        subheading: "Avance consolidado por campaña",
        rows: [["Despensa 2026", "$3,420 pesos", "82%", "En curso"], ["Apoyo Escolar", "$2,180 pesos", "64%", "En curso"], ["Invierno 2026", "$1,740 pesos", "51%", "En curso"], ["Emergencia Norte", "$1,080 pesos", "32%", "Prioritaria"]]
    },
    inventario: {
        title: "Inventario",
        description: "Consulta existencias y productos que necesitan atención.",
        stats: [["Pesos disponibles", "$8,420"], ["Productos activos", "36"], ["Por reponer", "7"]],
        heading: "Existencias por producto",
        subheading: "Stock actualizado de todos los centros",
        rows: [["Despensa básica", "Disponible: $3,420", "Entregadas: $1,245", "Disponible"], ["Kits escolares", "Disponible: $2,180", "Entregadas: $680", "Disponible"], ["Cobijas térmicas", "Disponible: $1,740", "Entregadas: $430", "Reponer pronto"], ["Agua embotellada", "Disponible: $1,080", "Entregadas: $920", "Disponible"]]
    },
    recepciones: {
        title: "Recepciones",
        description: "Registra y consulta las donaciones recibidas.",
        stats: [["Recibidas hoy", "6"], ["Pesos del mes", "$1,840"], ["Pendientes", "2"]],
        heading: "Recepciones recientes",
        subheading: "Entradas registradas por los centros",
        rows: [["REC-1048", "Centro Horizonte", "Donación empresarial", "+$250", "Hoy, 11:30"], ["REC-1047", "Centro Esperanza", "Colecta comunitaria", "+$180", "Hoy, 09:15"], ["REC-1046", "Centro Renacer", "Proveedor aliado", "+$420", "Ayer, 16:40"], ["REC-1045", "Centro Amanecer", "Donación vecinal", "+$315", "28/08/2026"]]
    },
    entregas: {
        title: "Entregas",
        description: "Da seguimiento a las salidas destinadas a la comunidad.",
        stats: [["Entregas hoy", "9"], ["Beneficiarios", "486"], ["Pesos entregados", "$1,245"]],
        heading: "Entregas recientes",
        subheading: "Distribuciones realizadas por campaña",
        rows: [["ENT-0731", "Centro Esperanza", "Despensa 2026", "$120", "Hoy, 10:45"], ["ENT-0730", "Centro Horizonte", "Apoyo Escolar", "$85", "Hoy, 09:50"], ["ENT-0729", "Centro Amanecer", "Invierno 2026", "$64", "Ayer, 16:10"], ["ENT-0728", "Centro Solidario", "Emergencia Norte", "$98", "28/08/2026"]]
    },
    mermas: {
        title: "Mermas",
        description: "Controla pérdidas, motivos y medidas correctivas.",
        stats: [["Reportadas este mes", "18"], ["Pesos afectados", "$74"], ["Tasa de merma", "0.8%"]],
        heading: "Registro de mermas",
        subheading: "Incidencias que requieren seguimiento",
        rows: [["MER-018", "Centro Sur", "Caducidad", "32", "En revisión"], ["MER-017", "Centro Norte", "Daño por traslado", "18", "Cerrada"], ["MER-016", "Centro Centro", "Empaque dañado", "24", "Cerrada"]]
    },
    transferencias: {
        title: "Transferencias",
        description: "Mueve inventario entre centros con trazabilidad completa.",
        stats: [["En tránsito", "3"], ["Completadas este mes", "28"], ["Pesos transferidos", "$920"]],
        heading: "Movimientos entre centros",
        subheading: "Transferencias inmediatas y en tránsito",
        rows: [["TRA-0241", "Centro Renacer → Horizonte", "Despensa básica", "$100", "En tránsito"], ["TRA-0240", "Centro Horizonte → Amanecer", "Cobijas térmicas", "$80", "Completada"], ["TRA-0239", "Centro Esperanza → Renacer", "Kits escolares", "$60", "Completada"]]
    },
    ajustes: {
        title: "Ajustes",
        description: "Documenta conciliaciones físicas con motivo y responsable.",
        stats: [["Ajustes del mes", "11"], ["Positivos", "7"], ["Negativos", "4"]],
        heading: "Ajustes de inventario",
        subheading: "Cambios justificados y auditables",
        rows: [["AJU-011", "Centro Oriente", "Conteo físico", "+15", "Aprobado"], ["AJU-010", "Centro Sur", "Producto vencido", "-12", "Aprobado"], ["AJU-009", "Centro Norte", "Diferencia de recepción", "+8", "En revisión"]]
    },
    usuarios: {
        title: "Usuarios",
        description: "Gestiona accesos, roles y responsabilidades.",
        stats: [["Usuarios activos", "24"], ["Coordinadores", "3"], ["Encargados", "16"]],
        heading: "Equipo operativo",
        subheading: "Personas con acceso a la plataforma",
        rows: [["Coordinador", "Laura Méndez", "Dashboard · Reportes · Usuarios", "Administrador"], ["Encargado", "Juan Pérez", "Inventario · Recepciones · Entregas", "Centro Horizonte"], ["Encargado de merma", "Carlos Ramírez", "Registro de merma · Inventario", "Centro Renacer"], ["Voluntario", "Ana García", "Entregas · Recepciones", "Centro Amanecer"]]
    },
    reportes: {
        title: "Reportes",
        description: "Genera indicadores para evaluar la operación.",
        stats: [["Reportes disponibles", "18"], ["Última actualización", "Hoy"], ["Exportaciones", "42"]],
        heading: "Reportes recientes",
        subheading: "Indicadores listos para consultar",
        rows: [["Reporte mensual de inventario", "Agosto 2026", "Coordinación", "Disponible"], ["Resumen de entregas", "Agosto 2026", "Operación", "Disponible"], ["Auditoría de movimientos", "Semana 35", "Auditoría", "Disponible"]]
    }
};

let toastTimer;
const savedTransfers = JSON.parse(localStorage.getItem("acopio-transfers") || "[]");
let notifications = JSON.parse(localStorage.getItem("acopio-notifications") || "[]");
const resourceStates = JSON.parse(localStorage.getItem("acopio-resource-states") || "{}");
const confirmedDeliveries = JSON.parse(localStorage.getItem("acopio-confirmed-deliveries") || "[]");
const addedCenters = JSON.parse(localStorage.getItem("acopio-centers") || "[]");
const addedCampaigns = JSON.parse(localStorage.getItem("acopio-campaigns") || "[]");

function transferTotal() {
    return savedTransfers.reduce((total, movement) => total + Number(movement.quantity), 0);
}

function formatMoney(value) {
    return `$${Number(value).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function transferCount() {
    return savedTransfers.length;
}

function currentPageData(pageKey) {
    if (pageKey === "centros") return { ...pages.centros, rows: [...pages.centros.rows, ...addedCenters] };
    if (pageKey === "campanas") return { ...pages.campanas, rows: [...pages.campanas.rows, ...addedCampaigns] };
    if (pageKey === "inventario") {
        const receivedAmount = transferTotal();
        return {
            ...pages.inventario,
            stats: [["Pesos disponibles", formatMoney(8420 + receivedAmount)], ["Productos activos", "36"], ["Por reponer", "7"]],
            rows: [["Despensa básica", `Disponible: ${formatMoney(3420 + receivedAmount)}`, "Entregadas: $1,245", "Disponible"], ...pages.inventario.rows.slice(1)]
        };
    }
    if (pageKey === "transferencias") {
        return {
            ...pages.transferencias,
            stats: [["Recibidas nuevas", String(transferCount())], ["Completadas este mes", String(28 + transferCount())], ["Pesos transferidos", formatMoney(920 + transferTotal())]]
        };
    }
    return pages[pageKey];
}

function isResourceActive(type, index) {
    return resourceStates[`${type}-${index}`] !== false;
}

function toggleResource(type, index) {
    const key = `${type}-${index}`;
    resourceStates[key] = !isResourceActive(type, index);
    localStorage.setItem("acopio-resource-states", JSON.stringify(resourceStates));
}

function syncDashboardData() {
    const cards = document.querySelectorAll(".stats-grid .stat-card");
    if (cards.length < 4) return;
    const stockValue = cards[2].querySelector(".stat-value");
    const deliveryValue = cards[3].querySelector(".stat-value");
    if (stockValue) stockValue.textContent = formatMoney(8420 + transferTotal());
    if (deliveryValue) deliveryValue.textContent = "1,245";
}

function transferRows() {
    return [...pages.transferencias.rows, ...savedTransfers.map((movement) => [
        movement.id,
        movement.center,
        `Transferencia recibida · ${movement.userName || "Sistema"}`,
        formatMoney(movement.quantity),
        movement.date
    ])];
}

function renderNotifications() {
    notificationList.innerHTML = notifications.length
        ? notifications.map((notification) => `<div class="notification-item"><span class="notification-icon">⇄</span><div><strong>Transferencia recibida</strong><small>${notification.userName} registró ${formatMoney(notification.quantity)} · ${notification.date}</small></div></div>`).join("")
        : `<p class="empty-notifications">No hay notificaciones nuevas.</p>`;
    document.querySelector(".notification-dot").hidden = notifications.length === 0;
}

function addTransferNotification(transfer) {
    notifications.unshift(transfer);
    notifications = notifications.slice(0, 20);
    localStorage.setItem("acopio-notifications", JSON.stringify(notifications));
    renderNotifications();
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function applySession() {
    if (!currentUser) {
        authScreen.hidden = false;
        app.hidden = true;
        loginForm.querySelector("button[type='submit']").disabled = !database;
        return;
    }
    authScreen.hidden = true;
    app.hidden = false;
    currentUser.role = roleMigration[currentUser.role] || currentUser.role;
    document.querySelectorAll(".menu-item").forEach((item) => {
        const pageKey = item.getAttribute("href").slice(1);
        item.hidden = !rolePermissions[currentUser.role].includes(pageKey);
    });
    document.querySelector(".user-info strong").textContent = currentUser.name;
    document.querySelector(".user-info small").textContent = `${currentUser.role} · ${currentUser.center}`;
    document.querySelector(".avatar").textContent = currentUser.name.split(" ").map((part) => part[0]).slice(0, 2).join("");
    syncDashboardData();
    updateDashboardForRole();
}

function canAccess(pageKey) {
    return Boolean(currentUser && rolePermissions[currentUser.role].includes(pageKey));
}

function populateTopUserMenu() {
    if (!topUserSelect || !currentUser) return;
    topUserSelect.innerHTML = accounts.map((account) => `<option value="${account.username}" ${account.username === currentUser.username ? "selected" : ""}>${account.name} · ${account.role}</option>`).join("");
}

function changeActiveUser(username) {
    const selectedAccount = accounts.find((account) => account.username === username);
    if (!selectedAccount) return;
    currentUser = selectedAccount;
    sessionStorage.setItem("acopio-session", JSON.stringify(currentUser));
    applySession();
    userMenuPanel.hidden = true;
    document.querySelectorAll(".menu-item").forEach((item) => item.classList.remove("active"));
    const dashboardLink = document.querySelector(".menu-item[href='#dashboard']");
    dashboardLink.classList.add("active");
    renderPage("dashboard");
    showToast(`Usuario activo: ${currentUser.name}`);
}

function updateDashboardForRole() {
    const movementButton = document.querySelector("#new-movement");
    if (movementButton) movementButton.hidden = !["coordinador", "encargado de centro"].includes(currentUser.role);
    if (currentUser.role === "encargado de centro") {
        headerTitle.textContent = "Dashboard de centro";
        headerDescription.textContent = `Operación de ${currentUser.center}`;
        const pageHeading = document.querySelector(".page-header h2");
        const pageDescription = document.querySelector(".page-header p");
        if (pageHeading) pageHeading.textContent = currentUser.center;
        if (pageDescription) pageDescription.textContent = "Resumen de inventario y movimientos de tu centro.";
    }
}

function visibleRows(rows) {
    if (currentUser.role === "coordinador" || !currentUser.center || currentUser.center === "Todos los centros") return rows;
    const filtered = rows.filter((row) => row.some((cell) => cell.includes(currentUser.center)));
    return filtered.length ? filtered : [[currentUser.center, "Sin registros", "Aún no hay movimientos para este centro", "-", "Disponible"]];
}

function renderPage(pageKey) {
    if (pageKey === "dashboard") {
        content.innerHTML = dashboardContent;
        headerTitle.textContent = "Dashboard general";
        headerDescription.textContent = "Resumen de operación de los centros de acopio";
        populateTopUserMenu();
        syncDashboardData();
        updateDashboardForRole();
        return;
    }

    const page = currentPageData(pageKey);
    headerTitle.textContent = page.title;
    headerDescription.textContent = page.description;

    if (pageKey === "ajustes") {
        content.innerHTML = `
            <div class="page-header"><div><h2>Ajustes de interfaz</h2><p>Personaliza la experiencia de Centro de acopio: Kirby Clash.</p></div></div>
            <section class="panel settings-panel">
                <div class="setting-row"><div><strong>Tamaño de letra</strong><p>Elige el tamaño más cómodo para leer.</p></div><select id="font-size-setting" class="settings-control"><option value="normal">Normal</option><option value="large">Grande</option><option value="xlarge">Muy grande</option></select></div>
                <div class="setting-row"><div><strong>Modo oscuro</strong><p>Cambia el aspecto de toda la interfaz.</p></div><label class="switch"><input id="dark-mode-setting" type="checkbox"><span class="slider"></span></label></div>
            </section>`;
        document.querySelector("#dark-mode-setting").checked = document.body.classList.contains("dark-mode");
        document.querySelector("#font-size-setting").value = document.body.dataset.fontSize || "normal";
        return;
    }

    if (pageKey === "usuarios") {
        const accountCreationPanel = currentUser.role === "coordinador" ? `
            <section class="panel user-create-panel">
                <div class="panel-header"><div><h3>Crear usuario</h3><p>Agrega una cuenta con rol y centro asignado.</p></div></div>
                <form id="create-user-form" class="inline-form">
                    <input id="new-user-name" placeholder="Nombre completo" required>
                    <input id="new-user-username" placeholder="Usuario" required>
                    <input id="new-user-password" type="password" placeholder="Contraseña" required>
                    <select id="new-user-role"><option value="encargado de centro">Encargado de centro</option><option value="voluntario de centro">Voluntario de centro</option><option value="institución receptora">Institución receptora</option></select>
                    <input id="new-user-center" placeholder="Centro asignado" required>
                    <button class="btn btn-primary" type="submit">Crear cuenta</button>
                </form>
            </section>` : "";
        content.innerHTML = `
            <div class="page-header"><div><h2>Usuarios y perfiles</h2><p>Crea cuentas y asigna el alcance de cada persona.</p></div></div>
            <section class="panel user-switch-panel">
                <div><h3>Cambiar usuario activo</h3><p>Prueba la vista y los permisos de cada perfil.</p></div>
                <form id="switch-user-form" class="switch-user-form">
                    <select id="switch-user-select" class="settings-control">${accounts.map((account) => `<option value="${account.username}" ${account.username === currentUser.username ? "selected" : ""}>${account.name} · ${account.role}</option>`).join("")}</select>
                    <button class="btn btn-secondary" type="submit">Cambiar usuario</button>
                </form>
            </section>
            ${accountCreationPanel}
            <section class="panel data-page-panel"><div class="panel-header"><div><h3>Perfiles registrados</h3><p>Roles y permisos de la organización</p></div></div><div class="table-container"><table><thead><tr><th>ROL</th><th>NOMBRE</th><th>PERMISOS</th><th>ALCANCE</th></tr></thead><tbody>${accounts.map((account) => `<tr><td>${account.role}</td><td>${account.name}</td><td>${rolePermissions[account.role].join(" · ")}</td><td>${account.center}</td></tr>`).join("")}</tbody></table></div></section>`;
        return;
    }

    const rows = visibleRows(pageKey === "transferencias" ? transferRows() : page.rows);
    const tableHeaders = pageKey === "centros"
        ? ["NOMBRE DEL CENTRO", "INSTITUCIÓN CREADORA", "UBICACIÓN", "ENCARGADO", "CAMPAÑAS PARTICIPANTES", ...(currentUser.role === "coordinador" ? ["ACCIONES"] : [])]
        : pageKey === "campanas" ? ["CAMPAÑA", "META", "AVANCE", "ESTADO", "ACCIONES"]
        : ["REGISTRO", "RESPONSABLE / CENTRO", "DETALLE", "VALOR", "ESTADO", ...(pageKey === "entregas" && currentUser.role === "institución receptora" ? ["ACCIÓN"] : [])];
    const managementType = pageKey === "centros" ? "centro" : pageKey === "campanas" ? "campana" : null;
    const isCoordinator = currentUser.role === "coordinador";
    const canRegisterTransfer = ["coordinador", "encargado de centro"].includes(currentUser.role);
    const movementButton = canRegisterTransfer ? `<button class="btn btn-primary" id="new-movement" type="button"><span>+</span>Nuevo movimiento</button>` : "";
    const resourceCreatePanel = isCoordinator && managementType ? `
        <section class="panel resource-create-panel">
            <div class="panel-header"><div><h3>Registrar ${managementType === "centro" ? "centro" : "campaña"}</h3><p>El coordinador puede dar de alta nuevos registros.</p></div></div>
            <form id="create-resource-form" class="inline-form" data-resource-type="${managementType}">
                <input id="resource-name" placeholder="${managementType === "centro" ? "Nombre del centro" : "Nombre de la campaña"}" required>
                <input id="resource-detail" placeholder="${managementType === "centro" ? "Encargado" : "Meta en pesos"}" required>
                <button class="btn btn-primary" type="submit">Dar de alta</button>
            </form>
        </section>` : "";
    const visiblePageRows = pageKey === "entregas" && currentUser.role === "institución receptora"
        ? rows.filter((row) => row.some((cell) => cell.includes(currentUser.center)))
        : rows;
    content.innerHTML = `
        ${resourceCreatePanel}
        <div class="page-header">
            <div><h2>${page.title}</h2><p>${page.description}</p></div>
            ${movementButton}
        </div>
        <div class="stats-grid page-stats">
            ${page.stats.map(([label, value]) => `<article class="stat-card"><span class="stat-title">${label}</span><div class="stat-value">${value}</div><div class="stat-footer"><span class="positive">Actualizado</span> en tiempo real</div></article>`).join("")}
        </div>
        <section class="panel data-page-panel">
            <div class="panel-header"><div><h3>${page.heading}</h3><p>${page.subheading}</p></div><button class="btn btn-secondary export-button" type="button">Exportar CSV</button></div>
            <div class="table-container"><table><thead><tr>${tableHeaders.map((header) => `<th>${header}</th>`).join("")}</tr></thead><tbody>
            ${visiblePageRows.map((row, rowIndex) => `<tr>${row.map((cell, index) => `<td class="${index === row.length - 1 ? "table-status" : ""}">${cell}</td>`).join("")}${managementType && isCoordinator ? `<td><button class="btn btn-secondary resource-toggle" data-resource-type="${managementType}" data-resource-index="${rowIndex}" type="button">${isResourceActive(managementType, rowIndex) ? "Desactivar" : "Activar"}</button></td>` : pageKey === "entregas" && currentUser.role === "institución receptora" ? `<td><button class="btn btn-primary confirm-delivery" data-delivery-id="${row[0]}" type="button">${confirmedDeliveries.includes(row[0]) ? "Recibida" : "Confirmar recepción"}</button></td>` : ""}</tr>`).join("")}
            </tbody></table></div>
        </section>`;
}

function openModal() {
    const userSelect = document.querySelector("#movement-user");
    userSelect.innerHTML = accounts.map((account) => `<option value="${account.username}" ${account.username === currentUser.username ? "selected" : ""}>${account.name} · ${account.role}</option>`).join("");
    modal.hidden = false;
    document.body.classList.add("modal-open");
    document.querySelector("#movement-type").focus();
}

function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("modal-open");
}

function closeHelp() {
    helpModal.hidden = true;
    document.body.classList.remove("modal-open");
}

document.addEventListener("click", (event) => {
    const menuItem = event.target.closest(".menu-item");
    if (menuItem) {
        event.preventDefault();
        const pageKey = menuItem.getAttribute("href").slice(1);
        if (!canAccess(pageKey)) {
            showToast("Tu rol no tiene acceso a esta sección");
            return;
        }
        document.querySelectorAll(".menu-item").forEach((item) => item.classList.remove("active"));
        menuItem.classList.add("active");
        renderPage(pageKey);
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast(`${menuItem.textContent.trim()} abierto`);
        return;
    }

    if (event.target.closest("#new-movement")) {
        if (!["coordinador", "encargado de centro"].includes(currentUser.role)) {
            showToast("Tu rol no puede registrar transferencias");
        } else {
            openModal();
        }
    }
    if (event.target.closest("#help-button")) {
        helpModal.hidden = false;
        document.body.classList.add("modal-open");
        document.querySelector("#close-help").focus();
    }
    if (event.target.closest("#close-help") || event.target === helpModal) closeHelp();
    if (event.target.closest("#close-modal") || event.target.closest("#cancel-modal") || event.target === modal) closeModal();
    if (event.target.closest(".export-button")) showToast("Reporte exportado correctamente");
    if (event.target.closest(".notification")) {
        notificationPanel.hidden = !notificationPanel.hidden;
        renderNotifications();
    }
    if (event.target.closest("#clear-notifications")) {
        notifications = [];
        localStorage.setItem("acopio-notifications", "[]");
        renderNotifications();
        showToast("Notificaciones limpiadas");
    }
    const resourceButton = event.target.closest(".resource-toggle");
    if (resourceButton) {
        const type = resourceButton.dataset.resourceType;
        const index = Number(resourceButton.dataset.resourceIndex);
        toggleResource(type, index);
        renderPage(type === "centro" ? "centros" : "campanas");
        showToast(`${type === "centro" ? "Centro" : "Campaña"} actualizado`);
    }
    const deliveryButton = event.target.closest(".confirm-delivery");
    if (deliveryButton) {
        const deliveryId = deliveryButton.dataset.deliveryId;
        if (!confirmedDeliveries.includes(deliveryId)) confirmedDeliveries.push(deliveryId);
        localStorage.setItem("acopio-confirmed-deliveries", JSON.stringify(confirmedDeliveries));
        renderPage("entregas");
        showToast("Entrega confirmada como recibida");
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = document.querySelector("#login-user").value.trim().toLowerCase();
    const password = document.querySelector("#login-password").value;
    let account;
    try {
        account = await authenticate(username, password);
    } catch (error) {
        loginError.textContent = "No se pudo verificar la cuenta. Recarga la página e inténtalo de nuevo.";
        return;
    }
    if (!account) {
        loginError.textContent = "Usuario o contraseña incorrectos.";
        return;
    }
    currentUser = account;
    sessionStorage.setItem("acopio-session", JSON.stringify(currentUser));
    loginError.textContent = "";
    loginForm.reset();
    applySession();
    showToast(`Bienvenido, ${currentUser.name}`);
});

logoutButton.addEventListener("click", () => {
    sessionStorage.removeItem("acopio-session");
    currentUser = null;
    applySession();
});

document.addEventListener("change", (event) => {
    if (event.target.id === "dark-mode-setting") {
        document.body.classList.toggle("dark-mode", event.target.checked);
        localStorage.setItem("acopio-dark-mode", event.target.checked);
        showToast(event.target.checked ? "Modo oscuro activado" : "Modo claro activado");
    }
    if (event.target.id === "font-size-setting") {
        document.body.dataset.fontSize = event.target.value;
        localStorage.setItem("acopio-font-size", event.target.value);
        showToast("Tamaño de letra actualizado");
    }
});

document.addEventListener("submit", async (event) => {
    if (event.target.id === "top-switch-user-form") {
        event.preventDefault();
        changeActiveUser(topUserSelect.value);
        return;
    }
    if (event.target.id === "create-resource-form") {
        event.preventDefault();
        const type = event.target.dataset.resourceType;
        const name = document.querySelector("#resource-name").value.trim();
        const detail = document.querySelector("#resource-detail").value.trim();
        if (type === "centro") {
            addedCenters.push([name, "IEST Anahuac", "Tampico, Tamaulipas", detail, "Sin campañas asignadas"]);
            localStorage.setItem("acopio-centers", JSON.stringify(addedCenters));
            renderPage("centros");
        } else {
            addedCampaigns.push([name, `$${detail}`, "0%", "Activa"]);
            localStorage.setItem("acopio-campaigns", JSON.stringify(addedCampaigns));
            renderPage("campanas");
        }
        showToast(`${type === "centro" ? "Centro" : "Campaña"} registrado correctamente`);
        return;
    }
    if (event.target.id === "switch-user-form") {
        event.preventDefault();
        const selectedAccount = accounts.find((account) => account.username === document.querySelector("#switch-user-select").value);
        if (!selectedAccount) return;
        currentUser = selectedAccount;
        sessionStorage.setItem("acopio-session", JSON.stringify(currentUser));
        applySession();
        const dashboardLink = document.querySelector(".menu-item[href='#dashboard']");
        document.querySelectorAll(".menu-item").forEach((item) => item.classList.remove("active"));
        dashboardLink.classList.add("active");
        renderPage("dashboard");
        showToast(`Usuario activo: ${currentUser.name}`);
        return;
    }
    if (event.target.id !== "create-user-form") return;
    event.preventDefault();
    const account = {
        name: document.querySelector("#new-user-name").value.trim(),
        username: document.querySelector("#new-user-username").value.trim().toLowerCase(),
        password: document.querySelector("#new-user-password").value,
        role: document.querySelector("#new-user-role").value,
        center: document.querySelector("#new-user-center").value.trim()
    };
    if (accounts.some((candidate) => candidate.username === account.username)) {
        showToast("Ese usuario ya existe");
        return;
    }
    account.passwordHash = await hashPassword(account.password, account.username);
    delete account.password;
    accounts.push(account);
    await databaseRequest("readwrite", (store) => store.put(account));
    event.target.reset();
    renderPage("usuarios");
    showToast("Usuario creado correctamente");
});

form.addEventListener("submit", (event) => {
    event.preventDefault();
    const type = document.querySelector("#movement-type").value;
    const center = document.querySelector("#movement-center").value;
    const selectedUser = accounts.find((account) => account.username === document.querySelector("#movement-user").value) || currentUser;
    const quantity = document.querySelector("#movement-quantity").value;
    const transfer = {
        id: `TRA-${String(savedTransfers.length + 242).padStart(4, "0")}`,
        center,
        userName: selectedUser.name,
        username: selectedUser.username,
        quantity,
        date: new Date().toLocaleDateString("es-MX")
    };
    savedTransfers.push(transfer);
    localStorage.setItem("acopio-transfers", JSON.stringify(savedTransfers));
    addTransferNotification(transfer);
    closeModal();
    form.reset();
    if (document.querySelector(".stats-grid")) syncDashboardData();
    if (canAccess("transferencias")) {
        document.querySelectorAll(".menu-item").forEach((item) => item.classList.remove("active"));
        document.querySelector(".menu-item[href='#transferencias']").classList.add("active");
        renderPage("transferencias");
    }
    showToast("Transferencia exitosa");
});

userMenu.addEventListener("click", () => {
    const expanded = userMenu.getAttribute("aria-expanded") === "true";
    userMenu.setAttribute("aria-expanded", String(!expanded));
    userMenuPanel.hidden = expanded;
    if (!expanded) populateTopUserMenu();
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
    if (event.key === "Escape" && !helpModal.hidden) closeHelp();
});

window.addEventListener("storage", (event) => {
    if (event.key === "acopio-notifications") {
        notifications = JSON.parse(event.newValue || "[]");
        renderNotifications();
        showToast("Nueva transferencia registrada");
    }
});

if (localStorage.getItem("acopio-dark-mode") === "true") document.body.classList.add("dark-mode");
document.body.dataset.fontSize = localStorage.getItem("acopio-font-size") || "normal";
renderNotifications();
initializeDatabase().then(applySession).catch(() => {
    loginError.textContent = "No se pudo abrir la base de datos del navegador.";
});
