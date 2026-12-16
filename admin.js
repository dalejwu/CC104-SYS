(() => {
  "use strict";

  const VIEW_META = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Front desk overview",
    },
    reservations: {
      title: "Reservations",
      subtitle: "Bookings and guest folios",
    },
    suites: {
      title: "Suites & Rates",
      subtitle: "Nightly rates and availability",
    },
    guests: {
      title: "Guests",
      subtitle: "Guest profiles and stay history",
    },
    logs: {
      title: "Audit Logs",
      subtitle: "Booking and suite changes",
    },
  };

  const LOCAL_SUITE_PHOTOS = new Map([
    ["malecon-terrace", "assets/suites/malecon_terrace.jpg"],
    ["habana-vieja", "assets/suites/habana_vieja_loft.jpg"],
    ["capitolio-penthouse", "assets/suites/capitolio_penthouse.jpg"],
    ["prado-courtyard", "assets/suites/prado_courtyard.jpg"],
    ["vedado-studio", "assets/suites/vedado_studio.jpg"],
  ]);
  const SIDEBAR_STORAGE_KEY = "nocheviva_staff_sidebar_pinned";
  const THEME_STORAGE_KEY = "nocheviva_admin_theme";

  const state = {
    csrfToken: "",
    authenticated: false,
    admin: null,
    activeView: "dashboard",
    search: "",
    statusFilter: "All",
    reservationSuiteFilter: null,
    sortBy: "check_in",
    sortDir: "ASC",
    guestSearch: "",
    logSearch: "",
    kpis: {
      gross_revenue: 0,
      active_bookings: 0,
      occupied_suites: 0,
      total_suites: 0,
      occupancy_rate: 0,
      pending_requests: 0,
      status_counts: {
        All: 0,
        Confirmed: 0,
        "Checked-In": 0,
        "Checked-Out": 0,
        Pending: 0,
        Cancelled: 0,
      },
    },
    todayArrivals: [],
    todayDepartures: [],
    bookings: [],
    suites: [],
    guests: [],
    logs: [],
  };
  let portalLoadVersion = 0;
  let pendingPortalWrites = 0;
  let renderedReservationQuery = null;

  // DOM References
  const layoutEl = document.getElementById("admin-layout");
  const mainEl = layoutEl?.querySelector(".admin-main");
  const skipLinkEl = layoutEl?.querySelector(".skip-link");
  const sidebarEl = document.getElementById("admin-sidebar");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const sidebarToggleBtn = document.getElementById("sidebar-toggle-btn");
  const mobileSidebarBtn = document.getElementById("mobile-sidebar-btn");
  const mobileSidebar = window.matchMedia("(max-width: 1023px)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let desktopSidebarExpanded = readSidebarPreference();

  const viewHeadingEl = document.getElementById("view-heading");
  const viewSubheadingEl = document.getElementById("view-subheading");
  const serverDateEl = document.getElementById("server-date-display");
  const dbStatusDot = document.getElementById("db-status-dot");
  const toastEl = document.getElementById("portal-toast");

  const adminNameEl = document.getElementById("admin-user-name");
  const adminRoleEl = document.getElementById("admin-user-role");
  const adminAvatarEl = document.getElementById("admin-avatar");
  const themeToggleBtn = document.getElementById("admin-theme-toggle");
  const themeLabelEl = document.getElementById("admin-theme-label");
  const logoutBtn = document.getElementById("admin-logout-btn");

  const navResCount = document.getElementById("nav-reservations-count");
  const navSuitesCount = document.getElementById("nav-suites-count");
  const navGuestsCount = document.getElementById("nav-guests-count");

  // Dashboard Elements
  const deskTodayEl = document.getElementById("desk-today");
  const kpiRevenueEl = document.getElementById("kpi-revenue");
  const kpiActiveEl = document.getElementById("kpi-active");
  const kpiOccupancyEl = document.getElementById("kpi-occupancy");
  const kpiOccupancyBar = document.getElementById("kpi-occupancy-bar");
  const kpiOccupancySub = document.getElementById("kpi-occupancy-sub");
  const kpiPendingEl = document.getElementById("kpi-pending");
  const arrivalsCountBadge = document.getElementById("arrivals-count-badge");
  const departuresCountBadge = document.getElementById("departures-count-badge");
  const arrivalsListEl = document.getElementById("today-arrivals-list");
  const departuresListEl = document.getElementById("today-departures-list");

  // Reservations Elements
  const resSearchInput = document.getElementById("res-search-input");
  const reservationSuiteFilterEl = document.getElementById("reservation-suite-filter");
  const reservationSuiteFilterLabel = document.getElementById("reservation-suite-filter-label");
  const clearReservationSuiteFilterBtn = document.getElementById("clear-reservation-suite-filter-btn");
  const statusFilterBar = document.getElementById("status-filter-bar");
  const resTable = document.getElementById("reservations-table");
  const resTbody = document.getElementById("reservations-tbody");
  const reservationSortButtons = Array.from(resTable?.querySelectorAll("[data-sort]") || []);
  const mobileReservationLedger = window.matchMedia("(max-width: 680px)");
  const mobileReservationSort = document.getElementById("res-mobile-sort");
  const mobileReservationSortDirection = document.getElementById("res-mobile-sort-direction");
  const mobileReservationSortGroup = mobileReservationSort?.closest(".ledger-mobile-sort");
  const exportCsvBtn = document.getElementById("export-csv-btn");
  const topbarWalkinBtn = document.getElementById("topbar-walkin-btn");
  const refreshPortalBtn = document.getElementById("refresh-portal-btn");

  // Suites Elements
  const suitesGridEl = document.getElementById("suites-grid");
  const suitesTotalBadge = document.getElementById("suites-total-badge");
  const openAddSuiteBtn = document.getElementById("open-add-suite-btn");

  // Add Suite Modal Elements
  const addSuiteModal = document.getElementById("add-suite-modal");
  const addSuiteForm = document.getElementById("add-suite-form");
  const closeAddSuiteBtn = document.getElementById("close-add-suite-btn");
  const cancelAddSuiteBtn = document.getElementById("cancel-add-suite-btn");
  const submitAddSuiteBtn = document.getElementById("submit-add-suite-btn");
  const addSuiteName = document.getElementById("add-suite-name");
  const addSuiteCode = document.getElementById("add-suite-code");
  const addSuiteWing = document.getElementById("add-suite-wing");
  const addSuiteRate = document.getElementById("add-suite-rate");
  const addSuiteMaxGuests = document.getElementById("add-suite-max-guests");
  const addSuitePhoto = document.getElementById("add-suite-photo");
  const addSuiteAvail = document.getElementById("add-suite-avail");
  const addSuiteDesc = document.getElementById("add-suite-desc");
  const addSuiteAmenities = document.getElementById("add-suite-amenities");
  const addSuiteError = document.getElementById("add-suite-error");

  const deleteSuiteModal = document.getElementById("delete-suite-modal");
  const deleteSuiteTitle = document.getElementById("delete-suite-title");
  const deleteSuiteDescription = document.getElementById("delete-suite-description");
  const deleteSuiteError = document.getElementById("delete-suite-error");
  const cancelDeleteSuiteBtn = document.getElementById("cancel-delete-suite-btn");
  const closeDeleteSuiteBtn = document.getElementById("close-delete-suite-btn");
  const confirmDeleteSuiteBtn = document.getElementById("confirm-delete-suite-btn");
  const viewSuiteReservationsBtn = document.getElementById("view-suite-reservations-btn");

  // Guests Elements
  const guestSearchInput = document.getElementById("guest-search-input");
  const guestsTotalLabel = document.getElementById("guests-total-label");
  const guestsTbody = document.getElementById("guests-tbody");

  // Logs Elements
  const logsSearchInput = document.getElementById("logs-search-input");
  const logsTotalLabel = document.getElementById("logs-total-label");
  const logsTbody = document.getElementById("logs-tbody");

  // Walk-In Modal Elements
  const walkinModal = document.getElementById("walkin-modal");
  const walkinForm = document.getElementById("walkin-form");
  const closeWalkinBtn = document.getElementById("close-walkin-btn");
  const cancelWalkinBtn = document.getElementById("cancel-walkin-btn");
  const submitWalkinBtn = document.getElementById("submit-walkin-btn");
  const walkinGuestName = document.getElementById("walkin-guest-name");
  const walkinGuestEmail = document.getElementById("walkin-guest-email");
  const walkinGuestPhone = document.getElementById("walkin-guest-phone");
  const walkinStatus = document.getElementById("walkin-status");
  const walkinCheckIn = document.getElementById("walkin-check-in");
  const walkinCheckOut = document.getElementById("walkin-check-out");
  const walkinSuitesTray = document.getElementById("walkin-suites-tray");
  const walkinTrayBadge = document.getElementById("walkin-tray-badge");
  const walkinRequests = document.getElementById("walkin-requests");
  const walkinCalcDesc = document.getElementById("walkin-calc-desc");
  const walkinCalcNote = document.getElementById("walkin-calc-note");
  const walkinCalcTotal = document.getElementById("walkin-calc-total");
  const walkinError = document.getElementById("walkin-error");

  // Edit Drawer Elements
  const editDrawer = document.getElementById("edit-drawer");
  const editForm = document.getElementById("edit-booking-form");
  const closeDrawerBtn = document.getElementById("close-drawer-btn");
  const cancelDrawerBtn = document.getElementById("cancel-drawer-btn");
  const submitEditBtn = document.getElementById("submit-edit-btn");
  const deleteBookingBtn = document.getElementById("delete-booking-btn");
  const editBookingId = document.getElementById("edit-booking-id");
  const editRefBadge = document.getElementById("edit-ref-badge");
  const editGuestName = document.getElementById("edit-guest-name");
  const editGuestEmail = document.getElementById("edit-guest-email");
  const editGuestPhone = document.getElementById("edit-guest-phone");
  const editStatus = document.getElementById("edit-status");
  const editCheckIn = document.getElementById("edit-check-in");
  const editCheckOut = document.getElementById("edit-check-out");
  const editSuitesTray = document.getElementById("edit-suites-tray");
  const editTrayBadge = document.getElementById("edit-tray-badge");
  const editRequests = document.getElementById("edit-requests");
  const editCalcDesc = document.getElementById("edit-calc-desc");
  const editCalcNote = document.getElementById("edit-calc-note");
  const editCalcTotal = document.getElementById("edit-calc-total");
  const editError = document.getElementById("edit-error");

  let toastTimer = null;
  let searchDebounceTimer = null;
  let walkinTray = [];
  let editTray = [];
  let suiteSlugEditedManually = false;
  let suiteToDelete = null;
  let deletingSuite = false;
  let activeOverlay = null;
  let overlayOpener = null;

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = String(value ?? "");
    return div.innerHTML.replace(/"/g, "&quot;");
  }

  function formatEuro(amount) {
    const num = Number(amount || 0);
    return (
      "€" +
      num.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }
  const formatPeso = formatEuro;

  function getSuiteRate(suiteCode) {
    const found = state.suites.find((s) => s.suite_code === suiteCode);
    if (found) return Number(found.nightly_rate);
    const defaults = {
      "malecon-terrace": 240,
      "habana-vieja": 185,
      "capitolio-penthouse": 310,
      "prado-courtyard": 275,
      "vedado-studio": 150,
    };
    return defaults[suiteCode] || 240;
  }

  function showToast(message, isError = false) {
    if (!toastEl || !message) return;
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.hidden = false;
    toastEl.textContent = message;
    toastEl.className = `portal-toast${isError ? " is-error" : ""}`;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 4000);
  }

  function setFormError(el, message, reveal = false) {
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.textContent = "";
    } else {
      el.hidden = false;
      el.textContent = message;
      if (reveal) el.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }

  function hideOverlay(overlay) {
    overlay.inert = true;
    overlay.hidden = true;
  }

  function openOverlay(overlay, opener, initialFocus) {
    if (activeOverlay && activeOverlay !== overlay) hideOverlay(activeOverlay);
    if (layoutEl?.contains(opener)) overlayOpener = opener;
    activeOverlay = overlay;
    overlay.hidden = false;
    overlay.inert = false;
    if (layoutEl) layoutEl.inert = true;
    initialFocus?.focus();
  }

  function closeOverlay(overlay) {
    if (activeOverlay !== overlay) return;
    hideOverlay(overlay);
    activeOverlay = null;
    if (layoutEl) layoutEl.inert = false;

    const opener = overlayOpener;
    overlayOpener = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    if (document.activeElement !== opener) viewHeadingEl?.focus({ preventScroll: true });
  }

  function containTabFocus(event, container) {
    const controls = Array.from(container.querySelectorAll("a[href], button, input, select, textarea, [tabindex]"))
      .filter((control) => control.tabIndex >= 0 && !control.matches(":disabled") && control.getClientRects().length);
    if (!controls.length) return;

    const current = controls.indexOf(document.activeElement);
    const edge = event.shiftKey ? 0 : controls.length - 1;
    if (current !== -1 && current !== edge) return;

    event.preventDefault();
    controls[event.shiftKey ? controls.length - 1 : 0].focus();
  }

  // ==========================================
  // 1. VIEW ROUTER (#dashboard, #reservations, #suites, #guests, #logs)
  // ==========================================
  function resolveRouteFromHash() {
    const raw = (window.location.hash || "#dashboard").replace(/^#/, "").trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(VIEW_META, raw) ? raw : "dashboard";
  }

  function activateView(viewKey, focusHeading = false) {
    const target = Object.prototype.hasOwnProperty.call(VIEW_META, viewKey) ? viewKey : "dashboard";
    const changed = state.activeView !== target;
    state.activeView = target;

    document.querySelectorAll(".admin-view").forEach((section) => {
      const isMatch = section.id === `view-${target}`;
      section.classList.toggle("is-active", isMatch);
      section.hidden = !isMatch;
    });

    document.querySelectorAll(".sidebar-nav .nav-link").forEach((link) => {
      const isMatch = link.dataset.view === target;
      link.classList.toggle("is-active", isMatch);
      if (isMatch) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    const meta = VIEW_META[target];
    if (viewHeadingEl) viewHeadingEl.textContent = meta.title;
    if (viewSubheadingEl) viewSubheadingEl.textContent = meta.subtitle;

    const focusRoute = changed && focusHeading && !activeOverlay;
    closeMobileDrawer({ returnFocus: !focusRoute });
    if (focusRoute) {
      viewHeadingEl?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function openMobileDrawer() {
    if (!layoutEl || !mobileSidebar.matches) return;
    layoutEl.classList.add("is-drawer-open");
    if (sidebarBackdrop) sidebarBackdrop.hidden = false;
    updateSidebarAccessibility();
    const currentLink = sidebarEl?.querySelector('.nav-link[aria-current="page"]');
    currentLink?.focus();
    if (currentLink && document.activeElement !== currentLink) {
      requestAnimationFrame(() => {
        if (layoutEl.classList.contains("is-drawer-open") && !sidebarEl.contains(document.activeElement)) {
          currentLink.focus();
        }
      });
    }
  }

  function closeMobileDrawer({ returnFocus = true } = {}) {
    if (!layoutEl) return;
    const restoreFocus = returnFocus && mobileSidebar.matches && (
      layoutEl.classList.contains("is-drawer-open") || sidebarEl?.contains(document.activeElement)
    );
    layoutEl.classList.remove("is-drawer-open");
    if (sidebarBackdrop) sidebarBackdrop.hidden = true;
    updateSidebarAccessibility();
    if (restoreFocus) mobileSidebarBtn?.focus({ preventScroll: true });
  }

  function updateSidebarAccessibility() {
    if (!layoutEl) return;
    const drawerOpen = mobileSidebar.matches && layoutEl.classList.contains("is-drawer-open");
    const expanded = mobileSidebar.matches ? drawerOpen : !layoutEl.classList.contains("is-sidebar-collapsed");
    if (sidebarEl) sidebarEl.inert = mobileSidebar.matches && !drawerOpen;
    if (mainEl) mainEl.inert = drawerOpen;
    if (skipLinkEl) skipLinkEl.inert = drawerOpen;
    sidebarToggleBtn?.setAttribute("aria-expanded", String(expanded));
    const toggleLabel = expanded ? "Close sidebar" : "Open sidebar";
    sidebarToggleBtn?.setAttribute("aria-label", toggleLabel);
    if (sidebarToggleBtn) sidebarToggleBtn.title = toggleLabel;
    mobileSidebarBtn?.setAttribute("aria-expanded", String(drawerOpen));
  }

  function readSidebarPreference() {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  }

  function toggleDesktopSidebar() {
    desktopSidebarExpanded = !desktopSidebarExpanded;
    const expanded = desktopSidebarExpanded;
    const updateLayout = () => {
      layoutEl?.classList.toggle("is-sidebar-collapsed", !expanded);
      updateSidebarAccessibility();
    };

    if (document.startViewTransition && !reducedMotion.matches) {
      document.startViewTransition(updateLayout).ready.catch(() => {
        // A newer toggle can skip this animation and still apply the layout update.
      });
    } else {
      updateLayout();
    }
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(expanded));
    } catch {
      // The current tab can still use the selected navigation width.
    }
  }

  // ==========================================
  // 2. API COMMUNICATION & SESSION AUTH
  // ==========================================
  async function apiRequest(action, options = {}) {
    const method = options.method || "GET";
    const query = options.query ? `&${options.query}` : "";
    const url = `admin-api.php?action=${encodeURIComponent(action)}${query}`;

    const headers = {
      Accept: "application/json",
    };

    let fetchBody;
    if (method === "POST") {
      headers["Content-Type"] = "application/json";
      if (state.csrfToken) {
        headers["X-CSRF-Token"] = state.csrfToken;
      }
      const payload = {
        ...(options.body || {}),
        action,
        csrf_token: state.csrfToken,
      };
      fetchBody = JSON.stringify(payload);
    }

    const response = await fetch(url, {
      method,
      headers,
      body: fetchBody,
      credentials: "same-origin",
    });

    const data = await response.json();
    if (data && typeof data.csrf_token === "string") {
      state.csrfToken = data.csrf_token;
    }

    if (response.status === 401 && action !== "login") {
      state.authenticated = false;
      updateCsvExportAvailability();
      window.location.replace("login.html");
      throw new Error(data.error || "Session expired. Please sign in.");
    }

    if (!response.ok || !data.ok) {
      const error = new Error(data.error || "Operation failed.");
      error.code = data.code;
      throw error;
    }

    return data;
  }

  function hydratePortalState(data, query) {
    if (!data) return;
    state.authenticated = Boolean(data.authenticated);
    if (data.csrf_token) state.csrfToken = data.csrf_token;
    if (data.admin) state.admin = data.admin;
    if (data.kpis) state.kpis = data.kpis;
    if (Array.isArray(data.today_arrivals)) state.todayArrivals = data.today_arrivals;
    if (Array.isArray(data.today_departures)) state.todayDepartures = data.today_departures;
    if (Array.isArray(data.bookings)) state.bookings = data.bookings;
    if (Array.isArray(data.suites)) state.suites = data.suites;
    if (Array.isArray(data.suite_blocks)) state.suiteBlocks = data.suite_blocks;
    if (Array.isArray(data.guests)) state.guests = data.guests;
    if (Array.isArray(data.logs)) state.logs = data.logs;

    if (serverDateEl && data.server_date) {
      serverDateEl.textContent = data.server_date;
      serverDateEl.dateTime = data.server_date;
    }
    if (deskTodayEl && data.server_date) {
      const serverDate = new Date(`${data.server_date}T00:00:00Z`);
      if (!Number.isNaN(serverDate.getTime())) {
        deskTodayEl.dateTime = data.server_date;
        deskTodayEl.textContent = serverDate.toLocaleDateString(document.documentElement.lang || undefined, {
          dateStyle: "full",
          timeZone: "UTC",
        });
      }
    }
    if (dbStatusDot) {
      dbStatusDot.classList.remove("is-offline");
    }

    renderAdminIdentity();
    renderSuiteSelectOptions();
    renderDashboard();
    renderReservations();
    renderedReservationQuery = Array.isArray(data.bookings) ? query : null;
    updateCsvExportAvailability();
    renderSuites();
    renderSuiteBlocks();
    renderGuests();
    renderLogs();

    if (walkinModal && !walkinModal.hidden) {
      renderAdminSuiteTray(walkinSuitesTray, walkinTrayBadge, walkinTray, { allowMaintenance: false });
      updateWalkinFolioPreview();
    }
    if (editDrawer && !editDrawer.hidden) {
      renderAdminSuiteTray(editSuitesTray, editTrayBadge, editTray, { allowMaintenance: true });
      updateEditFolioPreview();
      const currentEditId = Number(editBookingId?.value || 0);
      const refreshed = state.bookings.find((b) => Number(b.id) === currentEditId);
      if (refreshed) renderDrawerPayments(refreshed);
    }
  }

  function reservationQuery() {
    const query = new URLSearchParams({
      search: state.search,
      status: state.statusFilter,
      sort_by: state.sortBy,
      sort_dir: state.sortDir,
    });
    if (state.reservationSuiteFilter) {
      query.set("suite_code", state.reservationSuiteFilter.suite_code);
    }
    return query.toString();
  }

  function canExportReservations() {
    return state.authenticated && pendingPortalWrites === 0 && renderedReservationQuery === reservationQuery();
  }

  function updateCsvExportAvailability() {
    if (!exportCsvBtn) return;
    exportCsvBtn.disabled = !canExportReservations();
    exportCsvBtn.title = exportCsvBtn.disabled ? "Export is available after the current results load" : "";
  }

  function invalidateReservationResults() {
    renderedReservationQuery = null;
    updateCsvExportAvailability();
  }

  async function loadPortalData() {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
    const query = reservationQuery();
    const version = ++portalLoadVersion;
    invalidateReservationResults();
    try {
      const data = await apiRequest("dashboard", { query });
      if (version === portalLoadVersion && query === reservationQuery()) {
        hydratePortalState(data, query);
      }
    } catch (err) {
      if (version === portalLoadVersion && query === reservationQuery()) throw err;
    }
  }

  async function writePortalData(action, body) {
    const query = reservationQuery();
    const version = portalLoadVersion;
    pendingPortalWrites += 1;
    updateCsvExportAvailability();
    try {
      const data = await apiRequest(action, { method: "POST", query, body });
      const superseded = version !== portalLoadVersion;
      portalLoadVersion += 1;
      invalidateReservationResults();
      if (data.state_refresh_failed || superseded || query !== reservationQuery()) {
        loadPortalData().catch(() => showToast("Changes saved. Refresh the portal to update the view.", true));
      } else {
        hydratePortalState(data, query);
      }
      return data;
    } catch (err) {
      if (state.authenticated) {
        loadPortalData().catch(() => showToast("Refresh the portal to load current reservations.", true));
      }
      throw err;
    } finally {
      pendingPortalWrites -= 1;
      updateCsvExportAvailability();
    }
  }

  async function bootstrapSession() {
    try {
      const sessionData = await apiRequest("session", { method: "GET" });
      if (sessionData.authenticated) {
        await loadPortalData();
        return;
      }
      window.location.replace("login.html");
    } catch (err) {
      if (dbStatusDot) dbStatusDot.classList.add("is-offline");
      window.location.replace("login.html");
    }
  }

  // ==========================================
  // 3. RENDERERS FOR ALL 5 VIEWS
  // ==========================================
  function renderAdminIdentity() {
    if (!state.admin) return;
    const fullName = state.admin.full_name || "Dale Pana";
    const role = state.admin.role || "Operations Director";
    if (adminNameEl) {
      adminNameEl.textContent = fullName;
      adminNameEl.title = fullName;
    }
    if (adminRoleEl) {
      adminRoleEl.textContent = role;
    }
    if (adminAvatarEl) {
      const initials = fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("");
      adminAvatarEl.textContent = initials || "DP";
    }
  }

  function renderSuiteSelectOptions() {
    if (suitesTotalBadge) {
      const cnt = state.suites.length;
      suitesTotalBadge.textContent = `${cnt} ${cnt === 1 ? "suite" : "suites"}`;
    }
  }

  function getSuiteRecord(suiteCode) {
    return state.suites.find((s) => s.suite_code === suiteCode) || null;
  }

  function formatCount(value, unit) {
    const count = Number(value);
    return `${count} ${unit}${count === 1 ? "" : "s"}`;
  }

  function formatBookingSuitesLabel(record) {
    if (Array.isArray(record.items) && record.items.length > 1) {
      return `${record.items.length} Suites (${record.items.map((it) => `${it.suite_name || it.suite_code} [${Number(it.guests_allocated || 1)}g]`).join(" + ")})`;
    }
    if (Array.isArray(record.items) && record.items.length === 1) {
      const it = record.items[0];
      return `${it.suite_name || record.suite_name || it.suite_code} [${Number(it.guests_allocated || record.guests || 2)}g]`;
    }
    return record.suite_name || record.suite_code || "Heritage Suite";
  }

  function renderDashboard() {
    const k = state.kpis;
    if (kpiRevenueEl) kpiRevenueEl.textContent = formatEuro(k.gross_revenue);
    if (kpiActiveEl) kpiActiveEl.textContent = String(k.active_bookings);
    if (kpiOccupancyEl) kpiOccupancyEl.textContent = `${Number(k.occupancy_rate).toFixed(0)}%`;
    if (kpiOccupancyBar) {
      kpiOccupancyBar.style.width = `${Math.min(100, Math.max(0, Number(k.occupancy_rate)))}%`;
    }
    if (kpiOccupancySub) {
      kpiOccupancySub.textContent = `${Number(k.occupied_suites)} of ${Number(k.total_suites ?? state.suites.length)} heritage suites occupied`;
    }
    if (kpiPendingEl) kpiPendingEl.textContent = String(k.pending_requests);

    const totalResCount = k.status_counts?.All ?? state.bookings.length;
    if (navResCount) navResCount.textContent = String(totalResCount);
    if (navSuitesCount) navSuitesCount.textContent = String(state.suites.length);
    if (navGuestsCount) navGuestsCount.textContent = String(state.guests.length);

    // Today's Arrivals
    if (arrivalsCountBadge) {
      arrivalsCountBadge.textContent = `${state.todayArrivals.length} ${state.todayArrivals.length === 1 ? "arrival" : "arrivals"}`;
    }
    if (arrivalsListEl) {
      if (!state.todayArrivals.length) {
        arrivalsListEl.innerHTML = `<div class="ops-empty">No remaining check-ins scheduled for today.</div>`;
      } else {
        arrivalsListEl.innerHTML = state.todayArrivals
          .map((item) => {
            const canCheckIn = item.status !== "Checked-In";
            const actionBtn = canCheckIn
              ? `<button class="btn-action-sm is-accent" type="button" data-quick-id="${Number(item.id)}" data-quick-status="Checked-In">Check In</button>`
              : `<span class="status-badge" data-status="Checked-In">Checked-In</span>`;
            const note = item.special_requests
              ? `<span class="ops-item-note">Note: ${escapeHtml(item.special_requests)}</span>`
              : "";
            return `
              <div class="ops-item">
                <div class="ops-item-info">
                  <div class="ops-item-top">
                    <span class="ref-code-badge tabular">${escapeHtml(item.booking_ref)}</span>
                    <strong class="ops-guest-name">${escapeHtml(item.guest_name)}</strong>
                    <span class="status-badge" data-status="${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
                  </div>
                  <span class="ops-item-sub tabular">${escapeHtml(item.suite_name)} · ${formatCount(item.guests, "guest")} · ${formatCount(item.nights, "night")} (${formatEuro(item.total_price)})</span>
                  ${note}
                </div>
                <div class="ops-item-actions">
                  ${actionBtn}
                  <button class="btn-action-sm" type="button" data-edit-booking="${Number(item.id)}">Edit</button>
                </div>
              </div>
            `;
          })
          .join("");
      }
    }

    // Today's Departures & In-House
    if (departuresCountBadge) {
      departuresCountBadge.textContent = `${state.todayDepartures.length} active`;
    }
    if (departuresListEl) {
      if (!state.todayDepartures.length) {
        departuresListEl.innerHTML = `<div class="ops-empty">No departures or in-house check-outs pending today.</div>`;
      } else {
        departuresListEl.innerHTML = state.todayDepartures
          .map((item) => {
            const canCheckOut = item.status !== "Checked-Out";
            const actionBtn = canCheckOut
              ? `<button class="btn-action-sm is-accent" type="button" data-quick-id="${Number(item.id)}" data-quick-status="Checked-Out">Check Out</button>`
              : `<span class="status-badge" data-status="Checked-Out">Checked-Out</span>`;
            return `
              <div class="ops-item">
                <div class="ops-item-info">
                  <div class="ops-item-top">
                    <span class="ref-code-badge tabular">${escapeHtml(item.booking_ref)}</span>
                    <strong class="ops-guest-name">${escapeHtml(item.guest_name)}</strong>
                    <span class="status-badge" data-status="${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
                  </div>
                  <span class="ops-item-sub tabular">${escapeHtml(item.suite_name)} · Check-out ${escapeHtml(item.check_out)} · Folio ${formatEuro(item.total_price)}</span>
                </div>
                <div class="ops-item-actions">
                  ${actionBtn}
                  <button class="btn-action-sm" type="button" data-edit-booking="${Number(item.id)}">Edit</button>
                </div>
              </div>
            `;
          })
          .join("");
      }
    }
  }

  function renderReservations() {
    // Update status filter counts
    const counts = state.kpis.status_counts || {};
    ["All", "Confirmed", "Checked-In", "Checked-Out", "Pending", "Cancelled"].forEach((st) => {
      const badgeEl = document.getElementById(`count-status-${st}`);
      if (badgeEl) {
        badgeEl.textContent = String(counts[st] ?? 0);
      }
    });

    if (!resTbody) return;

    if (!state.bookings.length) {
      resTbody.innerHTML = `
        <tr role="row">
          <td role="cell" colspan="7" class="ops-empty">No reservations match your filters.</td>
        </tr>
      `;
      return;
    }

    resTbody.innerHTML = state.bookings
      .map((b) => {
        let quickActionBtn = "";
        if (b.status === "Confirmed" || b.status === "Pending") {
          quickActionBtn = `<button class="btn-action-sm is-accent" type="button" data-quick-id="${Number(b.id)}" data-quick-status="Checked-In">Check In</button>`;
        } else if (b.status === "Checked-In") {
          quickActionBtn = `<button class="btn-action-sm is-accent" type="button" data-quick-id="${Number(b.id)}" data-quick-status="Checked-Out">Check Out</button>`;
        }

        const itemsList = Array.isArray(b.items) ? b.items : [];
        const extraTotalGuests = itemsList.reduce((acc, it) => acc + Number(it.extra_guests || 0), 0);
        const suiteHeading = itemsList.length > 1
          ? `${itemsList.length} Suites: ${escapeHtml(b.suite_name)}`
          : escapeHtml(b.suite_name);
        const suiteMetaParts = [];
        if (itemsList.length > 1) {
          suiteMetaParts.push(itemsList.map((it) => `${escapeHtml(it.suite_name)} [${Number(it.guests_allocated || 1)}g]`).join(" · "));
        }
        if (extraTotalGuests > 0) {
          suiteMetaParts.push(`+${extraTotalGuests} extra bedding`);
        }
        if (b.special_requests) {
          suiteMetaParts.push(escapeHtml(b.special_requests));
        }
        const reqText = suiteMetaParts.length
          ? `<span class="cell-secondary" title="${suiteMetaParts.join(" · ")}">${suiteMetaParts.join(" · ")}</span>`
          : `<span class="cell-secondary">${formatCount(b.guests, "guest")} · ${formatCount(b.nights, "night")}</span>`;

        const contactLine = b.guest_phone
          ? `${escapeHtml(b.guest_email)} · ${escapeHtml(b.guest_phone)}`
          : escapeHtml(b.guest_email);

        return `
          <tr role="row" data-row-id="${Number(b.id)}">
            <td role="cell" class="tabular" data-label="Reference">
              <span class="ref-code-badge">${escapeHtml(b.booking_ref)}</span>
            </td>
            <td role="cell" data-label="Guest">
              <span class="cell-primary">${escapeHtml(b.guest_name)}</span>
              <span class="cell-secondary">${contactLine}</span>
            </td>
            <td role="cell" data-label="Heritage Suite">
              <span class="cell-primary">${suiteHeading}</span>
              ${reqText}
            </td>
            <td role="cell" class="tabular" data-label="Check-In / Out">
              <span class="cell-primary">${escapeHtml(b.check_in)} → ${escapeHtml(b.check_out)}</span>
              <span class="cell-secondary">${formatCount(b.nights, "night")} · ${formatCount(b.guests, "guest")}</span>
            </td>
            <td role="cell" class="tabular" data-label="Folio (€)">
              <span class="cell-primary">${formatEuro(b.total_price)}</span>
              <span class="cell-secondary">
                <span class="pay-status-badge" data-pay-status="${escapeHtml(b.payment_status || "Unpaid")}">${escapeHtml(b.payment_status || "Unpaid")}</span>
                ${Number(b.amount_paid || 0) > 0 ? ` · ${formatEuro(b.amount_paid)} paid` : ""}
              </span>
            </td>
            <td role="cell" data-label="Status">
              <span class="status-badge" data-status="${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
            </td>
            <td role="cell" class="col-actions" data-label="Actions">
              <div class="row-actions">
                ${quickActionBtn}
                <button class="btn-action-sm" type="button" data-edit-booking="${Number(b.id)}">Edit</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderReservationFilters() {
    statusFilterBar?.querySelectorAll(".filter-tab").forEach((button) => {
      const active = button.dataset.status === state.statusFilter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const suite = state.reservationSuiteFilter;
    if (reservationSuiteFilterEl) reservationSuiteFilterEl.hidden = !suite;
    if (reservationSuiteFilterLabel) reservationSuiteFilterLabel.textContent = suite ? `Suite: ${suite.name}` : "";
  }

  function loadSuiteReservationResults() {
    renderReservationFilters();
    if (resTbody) {
      resTbody.innerHTML = '<tr role="row"><td role="cell" colspan="7" class="ops-empty">Loading reservations…</td></tr>';
    }
    loadPortalData().catch((err) => {
      if (resTbody) {
        resTbody.innerHTML = '<tr role="row"><td role="cell" colspan="7" class="ops-empty">Unable to load reservations.</td></tr>';
      }
      showToast(err.message, true);
    });
  }

  function openSuiteReservations(suite) {
    state.reservationSuiteFilter = { suite_code: suite.suite_code, name: suite.name };
    state.search = "";
    state.statusFilter = "All";
    if (resSearchInput) resSearchInput.value = "";
    loadSuiteReservationResults();
    window.location.hash = "reservations";
    activateView("reservations", true);
  }

  function renderReservationSort() {
    const ascending = state.sortDir === "ASC";
    reservationSortButtons.forEach((button) => {
      const isCurrent = button.dataset.sort === state.sortBy;
      const header = button.closest("th");
      button.classList.toggle("is-sorted", isCurrent);
      if (isCurrent) header?.setAttribute("aria-sort", ascending ? "ascending" : "descending");
      else header?.removeAttribute("aria-sort");
      const indicator = button.querySelector(".sort-indicator");
      if (indicator) indicator.textContent = isCurrent ? (ascending ? "↑" : "↓") : "↕";
    });
    if (mobileReservationSort) mobileReservationSort.value = state.sortBy;
    if (mobileReservationSortDirection) {
      mobileReservationSortDirection.textContent = ascending ? "Ascending" : "Descending";
    }
  }

  function syncReservationSortLayout() {
    const mobile = mobileReservationLedger.matches;
    // Capture focus before hiding the outgoing controls.
    const focusedControl = document.activeElement;
    if (mobileReservationSortGroup) mobileReservationSortGroup.hidden = !mobile;
    reservationSortButtons.forEach((button) => {
      button.hidden = mobile;
      if (mobile) button.tabIndex = -1;
      else button.removeAttribute("tabindex");
      const mobileHeading = button.closest("th")?.querySelector("[data-mobile-sort-heading]");
      if (mobileHeading) mobileHeading.hidden = !mobile;
    });

    if (mobile && reservationSortButtons.includes(focusedControl)) {
      mobileReservationSort?.focus();
    } else if (!mobile && mobileReservationSortGroup?.contains(focusedControl)) {
      reservationSortButtons.find((button) => button.dataset.sort === state.sortBy)?.focus();
    }
  }

  function setReservationSort(column, direction) {
    if (state.sortBy === column && state.sortDir === direction) return;
    state.sortBy = column;
    state.sortDir = direction;
    renderReservationSort();
    loadPortalData().catch((err) => showToast(err.message, true));
  }

  function getSuitePhoto(suite) {
    const localPhoto = LOCAL_SUITE_PHOTOS.get(suite.suite_code);
    if (localPhoto) return localPhoto;

    const assetRoot = new URL("assets/", window.location.href);
    const gallery = Array.isArray(suite.gallery_list) ? suite.gallery_list : [];
    for (const value of gallery) {
      if (typeof value !== "string") continue;
      try {
        const photo = value.trim();
        if (photo.startsWith("assets/")) {
          const assetUrl = new URL(photo, window.location.href);
          if (assetUrl.pathname.startsWith(assetRoot.pathname)) return assetUrl.href;
          continue;
        }
        const url = new URL(photo);
        if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
      } catch {
        continue;
      }
    }
    return "";
  }

  function renderSuites() {
    if (!suitesGridEl) return;

    const openSuiteId = suitesGridEl.querySelector(".suite-actions[open]")?.dataset.suiteActions;
    const focusedControl = document.activeElement;
    const focusedSuiteId = focusedControl?.closest(".suite-actions")?.dataset.suiteActions;
    const rateDrafts = new Map();
    suitesGridEl.querySelectorAll("[data-rate-input]").forEach((input) => {
      if (input.value !== input.defaultValue) rateDrafts.set(input.dataset.rateInput, input.value);
    });

    suitesGridEl.innerHTML = state.suites
      .map((s) => {
        const isAvailable = Number(s.is_available) === 1;
        const cardClass = isAvailable ? "suite-card" : "suite-card is-maintenance";
        const statusText = isAvailable ? "Available for Booking" : "Under Maintenance";
        const toggleLabel = isAvailable ? "Set Maintenance" : "Restore Availability";
        const rateVal = Number(s.nightly_rate).toFixed(2);
        const inputId = `suite-rate-${s.suite_code}`;
        const wing = String(s.kicker || "").split(" · €")[0];
        const suiteSubtitle = [wing, s.suite_code].filter(Boolean).join(" · ");
        const photo = getSuitePhoto(s);
        const photoMarkup = photo
          ? `<img class="suite-card-photo" src="${escapeHtml(photo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
          : "";
        const actions = renderSuiteActions(s);

        return `
          <article class="${cardClass}" data-suite-card="${escapeHtml(s.suite_code)}">
            ${actions}
            <div class="suite-card-media" aria-hidden="true">${photoMarkup}</div>
            <div class="suite-card-top">
              <div>
                <h2 class="suite-title">${escapeHtml(s.name)}</h2>
                <p class="suite-code-sub">${escapeHtml(suiteSubtitle)}</p>
              </div>
              <p class="suite-desc">${escapeHtml(s.description)}</p>
              <div class="suite-stats-row tabular">
                <span>Capacity: <strong>Max ${Number(s.max_guests)} guests</strong></span>
                <span>Active stays: <strong>${Number(s.active_bookings_count || 0)}</strong></span>
                <span>Revenue: <strong>${formatEuro(s.suite_revenue)}</strong></span>
              </div>
            </div>

            <div class="suite-card-controls">
              <div class="rate-editor-row">
                <div class="rate-input-group">
                  <label class="rate-label" for="${escapeHtml(inputId)}">Nightly Rate (€)</label>
                  <input
                    class="form-input rate-input tabular"
                    id="${escapeHtml(inputId)}"
                    type="number"
                    min="50"
                    max="5000"
                    step="5"
                    value="${escapeHtml(rateVal)}"
                    data-rate-input="${escapeHtml(s.suite_code)}"
                  />
                </div>
                <button
                  class="btn-primary"
                  type="button"
                  data-save-suite="${escapeHtml(s.suite_code)}"
                >
                  Save Rate
                </button>
              </div>

              <div class="availability-row">
                <span class="avail-status-text">${statusText}</span>
                <button
                  class="toggle-btn"
                  type="button"
                  role="switch"
                  aria-checked="${isAvailable ? "true" : "false"}"
                  data-toggle-avail="${escapeHtml(s.suite_code)}"
                  data-next-avail="${isAvailable ? "0" : "1"}"
                >
                  <span class="toggle-indicator" aria-hidden="true"></span>
                  <span>${toggleLabel}</span>
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    suitesGridEl.querySelectorAll("[data-rate-input]").forEach((input) => {
      const draft = rateDrafts.get(input.dataset.rateInput);
      if (draft !== undefined && Number(draft) !== Number(input.defaultValue)) input.value = draft;
    });
    if (activeOverlay) return;
    const openActions = getSuiteActions(openSuiteId);
    if (openActions) openActions.open = true;
    if (focusedSuiteId) {
      const actions = getSuiteActions(focusedSuiteId);
      const selector = ["summary", "[data-delete-suite]", "[data-view-suite-reservations]"]
        .find((candidate) => focusedControl.matches(candidate));
      const replacement = actions?.open && selector ? actions.querySelector(selector) : null;
      (replacement || actions?.querySelector("summary") || viewHeadingEl)?.focus({ preventScroll: true });
    }
  }

  function getSuiteActions(suiteId) {
    return suiteId ? suitesGridEl?.querySelector(`.suite-actions[data-suite-actions="${Number(suiteId)}"]`) : null;
  }

  function renderSuiteActions(suite) {
    if (!suite.is_staff_created) return "";

    const linkedCount = Number(suite.linked_reservations_count);
    const suiteId = Number(suite.id);
    let action;
    if (suite.can_delete) {
      action = `<button class="suite-action-delete" type="button" data-delete-suite="${suiteId}">Delete suite</button>`;
    } else if (linkedCount > 0) {
      action = `
        <p class="suite-action-note">Linked to ${formatCount(linkedCount, "reservation")}. This suite can’t be deleted.</p>
        <button type="button" data-view-suite-reservations="${suiteId}">View reservations</button>`;
    } else {
      return "";
    }

    return `
      <details class="suite-actions" data-suite-actions="${suiteId}">
        <summary aria-label="Actions for ${escapeHtml(suite.name)}">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="19" cy="12" r="1.5" />
          </svg>
        </summary>
        <div class="suite-actions-menu">${action}</div>
      </details>`;
  }

  function renderGuests() {
    if (!guestsTbody) return;
    const q = state.guestSearch.toLowerCase();
    const filtered = state.guests.filter((g) => {
      if (!q) return true;
      return (
        String(g.guest_name || "").toLowerCase().includes(q) ||
        String(g.guest_email || "").toLowerCase().includes(q) ||
        String(g.preferred_suite_name || "").toLowerCase().includes(q)
      );
    });

    if (guestsTotalLabel) {
      guestsTotalLabel.textContent = `${filtered.length} ${filtered.length === 1 ? "guest" : "guests"}`;
    }

    if (!filtered.length) {
      guestsTbody.innerHTML = `
        <tr role="row">
          <td role="cell" colspan="7" class="ops-empty">No guest profiles match your search filter.</td>
        </tr>
      `;
      return;
    }

    guestsTbody.innerHTML = filtered
      .map((g) => {
        const latestStatus = g.latest_status || "Confirmed";
        const phoneDisplay = g.guest_phone ? ` · ${escapeHtml(g.guest_phone)}` : "";
        return `
          <tr role="row">
            <td role="cell" data-label="Guest Profile">
              <span class="cell-primary">${escapeHtml(g.guest_name)}</span>
              <span class="cell-secondary">${escapeHtml(g.guest_email)}${phoneDisplay}</span>
            </td>
            <td role="cell" data-label="Preferred Suite">
              <span class="cell-primary">${escapeHtml(g.preferred_suite_name)}</span>
              <span class="cell-secondary">${escapeHtml(g.preferred_suite_code)}</span>
            </td>
            <td role="cell" class="tabular" data-label="Stays &amp; Nights">
              <span class="cell-primary">${Number(g.stays_count)} ${Number(g.stays_count) === 1 ? "stay" : "stays"}</span>
              <span class="cell-secondary">${Number(g.total_nights)} total nights</span>
            </td>
            <td role="cell" class="tabular" data-label="Cumulative Spend">
              <span class="cell-primary">${formatEuro(g.total_spent)}</span>
            </td>
            <td role="cell" class="tabular" data-label="Last Check-In">${escapeHtml(g.last_check_in)}</td>
            <td role="cell" data-label="Latest Status">
              <span class="status-badge" data-status="${escapeHtml(latestStatus)}">${escapeHtml(latestStatus)}</span>
            </td>
            <td role="cell" class="col-actions" data-label="Quick Action">
              <button
                class="btn-action-sm is-accent"
                type="button"
                data-repeat-guest-name="${escapeHtml(g.guest_name)}"
                data-repeat-guest-email="${escapeHtml(g.guest_email)}"
                data-repeat-guest-phone="${escapeHtml(g.guest_phone)}"
                data-repeat-suite="${escapeHtml(g.preferred_suite_code)}"
              >
                Book Repeat Stay
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderLogs() {
    if (!logsTbody) return;
    const q = state.logSearch.toLowerCase();
    const filtered = state.logs.filter((entry) => {
      if (!q) return true;
      return (
        String(entry.booking_ref || "").toLowerCase().includes(q) ||
        String(entry.action || "").toLowerCase().includes(q) ||
        String(entry.details || "").toLowerCase().includes(q)
      );
    });

    if (logsTotalLabel) {
      logsTotalLabel.textContent = `${filtered.length} ${filtered.length === 1 ? "event" : "events"}`;
    }

    if (!filtered.length) {
      logsTbody.innerHTML = `
        <tr role="row">
          <td role="cell" colspan="4" class="ops-empty">No audit log events match your filter criteria.</td>
        </tr>
      `;
      return;
    }

    logsTbody.innerHTML = filtered
      .map((entry) => {
        return `
          <tr role="row">
            <td role="cell" class="tabular" data-label="Timestamp">
              <span class="cell-secondary">${escapeHtml(entry.created_at)}</span>
            </td>
            <td role="cell" class="tabular" data-label="Reference">
              <span class="ref-code-badge">${escapeHtml(entry.booking_ref)}</span>
            </td>
            <td role="cell" data-label="Action">
              <span class="cell-primary">${escapeHtml(entry.action)}</span>
            </td>
            <td role="cell" data-label="Operational Details">${escapeHtml(entry.details)}</td>
          </tr>
        `;
      })
      .join("");
  }

  // ==========================================
  // 4. MODALS, DRAWERS & FOLIO CALCULATIONS
  // ==========================================
  function computeMultiSuiteFolio(tray, checkInStr, checkOutStr) {
    const items = Array.isArray(tray) ? tray : [];
    const inMs = Date.parse(checkInStr);
    const outMs = Date.parse(checkOutStr);

    let nights = 1;
    let valid = true;
    let error = "";

    if (!items.length) {
      valid = false;
      error = "Please select at least one heritage suite.";
    } else if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs <= inMs) {
      valid = false;
      error = "Check-out date must be after check-in date.";
    } else {
      nights = Math.round((outMs - inMs) / 86400000);
      if (nights < 1) {
        valid = false;
        nights = 1;
        error = "Stay must be at least 1 night.";
      } else if (nights > 90) {
        valid = false;
        error = "Reservations cannot exceed 90 nights.";
      }
    }

    let total = 0;
    let totalGuests = 0;
    let totalExtraGuests = 0;
    let combinedRate = 0;
    const extraBeddingRate = 35;

    items.forEach((it) => {
      const sInfo = getSuiteRecord(it.suite_code);
      const rate = sInfo ? Number(sInfo.nightly_rate) : getSuiteRate(it.suite_code);
      const maxG = sInfo ? Math.max(1, Number(sInfo.max_guests || 4)) : 4;
      const alloc = Math.max(1, Number(it.guests_allocated || 1));
      const extra = Math.max(0, alloc - maxG);
      totalGuests += alloc;
      totalExtraGuests += extra;
      combinedRate += rate;
      total += (rate * nights) + (extra * extraBeddingRate * nights);
    });

    return {
      valid,
      nights,
      combinedRate,
      total: Math.round(total * 100) / 100,
      totalGuests,
      totalExtraGuests,
      suiteCount: items.length,
      error,
    };
  }

  function renderAdminSuiteTray(containerEl, badgeEl, tray, options = {}) {
    const allowMaintenance = Boolean(options.allowMaintenance);
    const totalGuests = tray.reduce((s, i) => s + Number(i.guests_allocated || 1), 0);
    const sWord = tray.length === 1 ? "suite" : "suites";
    const gWord = totalGuests === 1 ? "guest" : "guests";

    if (badgeEl) {
      badgeEl.textContent = `${tray.length} ${sWord} · ${totalGuests} ${gWord}`;
    }
    if (!containerEl) return;

    const focused = document.activeElement;
    const focusedSuite = containerEl.contains(focused) ? focused.dataset.trayToggle || focused.dataset.trayStep : "";
    containerEl.innerHTML = state.suites
      .map((s) => {
        const sc = s.suite_code;
        const selected = tray.find((i) => i.suite_code === sc);
        const isSelected = Boolean(selected);
        const isAvailable = Number(s.is_available) === 1;
        const disabledToggle = !isAvailable && !allowMaintenance && !isSelected;
        const maxG = Math.max(1, Number(s.max_guests || 4));
        const maxAllowed = maxG + 10;
        const alloc = selected ? Number(selected.guests_allocated || 1) : Math.min(2, maxG);
        const extra = isSelected ? Math.max(0, alloc - maxG) : 0;
        const maintTag = !isAvailable ? " · Maintenance" : "";

        return `
          <div class="admin-tray-row ${isSelected ? "is-selected" : ""}">
            <button
              type="button"
              class="admin-tray-toggle"
              data-tray-toggle="${escapeHtml(sc)}"
              aria-pressed="${isSelected}"
              ${disabledToggle ? "disabled" : ""}
            >
              <span class="admin-tray-check" aria-hidden="true">${isSelected ? "✓" : ""}</span>
              <span class="admin-tray-info">
                <span class="admin-tray-name">${escapeHtml(s.name)}</span>
                <span class="admin-tray-meta tabular">€${Number(s.nightly_rate).toFixed(2)}/nt · Max ${maxG}${maintTag}</span>
                ${extra > 0 ? `<span class="admin-tray-extra">+${extra} extra bedding (+€${(extra * 35).toFixed(0)}/nt)</span>` : ""}
              </span>
            </button>
            ${
              isSelected
                ? `
                  <div class="admin-tray-stepper">
                    <button type="button" class="admin-step-btn" data-tray-step="${escapeHtml(sc)}" data-delta="-1" aria-label="Decrease guests for ${escapeHtml(s.name)}" ${alloc <= 1 ? "disabled" : ""}>−</button>
                    <span class="admin-step-val tabular">${alloc}</span>
                    <button type="button" class="admin-step-btn" data-tray-step="${escapeHtml(sc)}" data-delta="1" aria-label="Increase guests for ${escapeHtml(s.name)}" ${alloc >= maxAllowed ? "disabled" : ""}>+</button>
                  </div>
                `
                : ""
            }
          </div>
        `;
      })
      .join("");

    if (focusedSuite) {
      const suite = CSS.escape(focusedSuite);
      const step = focused.dataset.delta;
      const priorStep = step && containerEl.querySelector(`[data-tray-step="${suite}"][data-delta="${step}"]:not(:disabled)`);
      const toggle = containerEl.querySelector(`[data-tray-toggle="${suite}"]:not(:disabled)`);
      (priorStep || toggle)?.focus({ preventScroll: true });
    }
  }

  function bindAdminTrayInteractions(containerEl, getTray, setTray, options, onUpdate) {
    if (!containerEl) return;
    containerEl.addEventListener("click", (event) => {
      const stepBtn = event.target.closest("[data-tray-step]");
      if (stepBtn) {
        const sc = stepBtn.dataset.trayStep;
        const delta = Number(stepBtn.dataset.delta || 0);
        const tray = getTray();
        const item = tray.find((i) => i.suite_code === sc);
        if (item) {
          const sInfo = getSuiteRecord(sc);
          const maxAllowed = (sInfo ? Number(sInfo.max_guests || 4) : 4) + 10;
          item.guests_allocated = Math.max(1, Math.min(maxAllowed, Number(item.guests_allocated || 1) + delta));
          renderAdminSuiteTray(containerEl, options.badgeEl, tray, options);
          onUpdate();
        }
        return;
      }

      const toggleBtn = event.target.closest("[data-tray-toggle]");
      if (toggleBtn && !toggleBtn.disabled) {
        const sc = toggleBtn.dataset.trayToggle;
        let tray = getTray();
        const exists = tray.some((i) => i.suite_code === sc);
        if (exists) {
          if (tray.length <= 1) return;
          tray = tray.filter((i) => i.suite_code !== sc);
        } else {
          const sInfo = getSuiteRecord(sc);
          const maxG = sInfo ? Number(sInfo.max_guests || 4) : 4;
          tray = [...tray, { suite_code: sc, guests_allocated: Math.min(2, maxG) }];
        }
        setTray(tray);
        renderAdminSuiteTray(containerEl, options.badgeEl, tray, options);
        onUpdate();
      }
    });
  }

  function updateWalkinFolioPreview() {
    if (!walkinCheckIn || !walkinCheckOut) return;
    const calc = computeMultiSuiteFolio(walkinTray, walkinCheckIn.value, walkinCheckOut.value);
    if (walkinCalcDesc) {
      const sWord = calc.suiteCount === 1 ? "suite" : "suites";
      const nWord = calc.nights === 1 ? "night" : "nights";
      walkinCalcDesc.textContent = `${calc.suiteCount} ${sWord} × ${calc.nights} ${nWord} (€${calc.combinedRate.toFixed(2)}/nt)`;
    }
    if (walkinCalcNote) {
      walkinCalcNote.textContent = calc.totalExtraGuests > 0
        ? `Includes +${calc.totalExtraGuests} extra bedding (€${(calc.totalExtraGuests * 35 * calc.nights).toFixed(2)}) · Breakfast included`
        : "Max 90 nights · Includes artisan breakfast · Extra bedding €35/guest/nt";
    }
    if (walkinCalcTotal) {
      walkinCalcTotal.textContent = formatEuro(calc.total);
    }
    if (!calc.valid && walkinCheckOut.value) {
      setFormError(walkinError, calc.error);
    } else {
      setFormError(walkinError, "");
    }
  }

  function updateEditFolioPreview() {
    if (!editCheckIn || !editCheckOut) return;
    const calc = computeMultiSuiteFolio(editTray, editCheckIn.value, editCheckOut.value);
    if (editCalcDesc) {
      const sWord = calc.suiteCount === 1 ? "suite" : "suites";
      const nWord = calc.nights === 1 ? "night" : "nights";
      editCalcDesc.textContent = `${calc.suiteCount} ${sWord} × ${calc.nights} ${nWord} · ${calc.totalGuests} guests`;
    }
    if (editCalcNote) {
      editCalcNote.textContent = calc.totalExtraGuests > 0
        ? `Includes +${calc.totalExtraGuests} extra bedding (+€${(calc.totalExtraGuests * 35 * calc.nights).toFixed(2)})`
        : "Recalculated from assigned suites + extra bedding (€35/guest/nt)";
    }
    if (editCalcTotal) {
      editCalcTotal.textContent = formatEuro(calc.total);
    }
    if (!calc.valid && editCheckOut.value) {
      setFormError(editError, calc.error);
    } else {
      setFormError(editError, "");
    }
  }

  function openWalkinModal(opener, prefill = {}) {
    if (!walkinModal) return;
    setFormError(walkinError, "");

    const today = new Date();
    const outDate = new Date(today.getTime() + 86400000 * 2);

    if (walkinGuestName) walkinGuestName.value = prefill.guest_name || "";
    if (walkinGuestEmail) walkinGuestEmail.value = prefill.guest_email || "";
    if (walkinGuestPhone) walkinGuestPhone.value = prefill.guest_phone || "";
    if (walkinStatus) walkinStatus.value = prefill.status || "Confirmed";
    if (walkinCheckIn) walkinCheckIn.value = today.toISOString().slice(0, 10);
    if (walkinCheckOut) walkinCheckOut.value = outDate.toISOString().slice(0, 10);
    if (walkinRequests) walkinRequests.value = "";

    const bookableSuites = state.suites.filter((suite) => Number(suite.is_active) === 1 && Number(suite.is_available) === 1);
    const defaultSuite = bookableSuites.find((suite) => suite.suite_code === prefill.suite_code) || bookableSuites[0];
    walkinTray = defaultSuite
      ? [{ suite_code: defaultSuite.suite_code, guests_allocated: Math.min(2, Number(defaultSuite.max_guests || 4)) }]
      : [];
    renderAdminSuiteTray(walkinSuitesTray, walkinTrayBadge, walkinTray, { allowMaintenance: false });
    updateWalkinFolioPreview();
    openOverlay(walkinModal, opener, walkinGuestName);
  }

  function closeWalkinModal() {
    if (!walkinModal) return;
    closeOverlay(walkinModal);
    setFormError(walkinError, "");
  }

  function openEditDrawer(bookingId, opener) {
    const record =
      state.bookings.find((b) => Number(b.id) === Number(bookingId)) ||
      state.todayArrivals.find((b) => Number(b.id) === Number(bookingId)) ||
      state.todayDepartures.find((b) => Number(b.id) === Number(bookingId));

    if (!record || !editDrawer) return;
    setFormError(editError, "");

    if (editBookingId) editBookingId.value = String(record.id);
    if (editRefBadge) editRefBadge.textContent = record.booking_ref || `ID-${record.id}`;
    if (editGuestName) editGuestName.value = record.guest_name || "";
    if (editGuestEmail) editGuestEmail.value = record.guest_email || "";
    if (editGuestPhone) editGuestPhone.value = record.guest_phone || "";
    if (editStatus) editStatus.value = record.status || "Confirmed";
    if (editCheckIn) editCheckIn.value = record.check_in || "";
    if (editCheckOut) editCheckOut.value = record.check_out || "";
    if (editRequests) editRequests.value = record.special_requests || "";

    if (Array.isArray(record.items) && record.items.length > 0) {
      editTray = record.items.map((it) => ({
        suite_code: it.suite_code,
        guests_allocated: Math.max(1, Number(it.guests_allocated || 2)),
      }));
    } else {
      editTray = [{
        suite_code: record.suite_code || "malecon-terrace",
        guests_allocated: Math.max(1, Number(record.guests || 2)),
      }];
    }

    renderAdminSuiteTray(editSuitesTray, editTrayBadge, editTray, { allowMaintenance: true });
    updateEditFolioPreview();
    renderDrawerPayments(record);
    openOverlay(editDrawer, opener, editGuestName);
  }

  function renderDrawerPayments(record) {
    const statusBadge = document.getElementById("drawer-pay-status");
    const totalEl = document.getElementById("drawer-pay-total");
    const paidEl = document.getElementById("drawer-pay-paid");
    const balEl = document.getElementById("drawer-pay-balance");
    const listEl = document.getElementById("drawer-payments-list");
    const amountInput = document.getElementById("pay-amount");
    const errEl = document.getElementById("drawer-pay-error");
    if (!listEl) return;

    const payStatus = record.payment_status || "Unpaid";
    const total = Number(record.total_price || 0);
    const paid = Number(record.amount_paid || 0);
    const bal = Number(record.balance_due ?? Math.max(0, total - paid));

    if (statusBadge) {
      statusBadge.textContent = payStatus;
      statusBadge.dataset.payStatus = payStatus;
    }
    if (totalEl) totalEl.textContent = formatEuro(total);
    if (paidEl) paidEl.textContent = formatEuro(paid);
    if (balEl) balEl.textContent = formatEuro(bal);
    if (amountInput) amountInput.value = bal > 0 ? bal.toFixed(2) : "";
    if (errEl) setFormError(errEl, "");

    const rows = Array.isArray(record.payments) ? record.payments : [];
    if (!rows.length) {
      listEl.innerHTML = `<li class="drawer-pay-empty">No payments recorded yet.</li>`;
      return;
    }
    listEl.innerHTML = rows
      .map((p) => {
        const isRefund = p.entry_type === "Refund";
        const sign = isRefund ? "−" : "+";
        const refPart = p.reference_no ? ` · ${escapeHtml(p.reference_no)}` : "";
        return `
          <li class="drawer-pay-row">
            <div>
              <strong class="tabular ${isRefund ? "is-refund" : ""}">${sign}${formatEuro(p.amount)}</strong>
              <span class="drawer-pay-meta">${escapeHtml(p.entry_type)} · ${escapeHtml(p.method)}${refPart}</span>
            </div>
            <button class="btn-action-sm" type="button" data-delete-payment="${Number(p.id)}">Void</button>
          </li>
        `;
      })
      .join("");
  }

  function renderSuiteBlocks() {
    const selectEl = document.getElementById("block-suite-select");
    const listEl = document.getElementById("suite-blocks-list");
    const countEl = document.getElementById("suite-blocks-count");
    if (selectEl && Array.isArray(state.suites)) {
      const prev = selectEl.value;
      selectEl.innerHTML = state.suites
        .map((s) => `<option value="${escapeHtml(s.suite_code)}">${escapeHtml(s.name)}</option>`)
        .join("");
      if (prev && state.suites.some((s) => s.suite_code === prev)) {
        selectEl.value = prev;
      }
    }
    const blocks = Array.isArray(state.suiteBlocks) ? state.suiteBlocks : [];
    if (countEl) countEl.textContent = `${blocks.length} ${blocks.length === 1 ? "block" : "blocks"}`;
    if (!listEl) return;
    if (!blocks.length) {
      listEl.innerHTML = `<p class="ops-empty">No scheduled maintenance blocks. All active suites follow normal booking availability.</p>`;
      return;
    }
    listEl.innerHTML = blocks
      .map((blk) => `
        <div class="suite-block-item">
          <div>
            <strong>${escapeHtml(blk.suite_name || blk.suite_code)}</strong>
            <span class="tabular suite-block-dates">${escapeHtml(blk.start_date)} → ${escapeHtml(blk.end_date)}</span>
            <span class="suite-block-reason">${escapeHtml(blk.reason || "Scheduled maintenance")}</span>
          </div>
          <button class="btn-action-sm" type="button" data-delete-block="${Number(blk.id)}">Remove</button>
        </div>
      `)
      .join("");
  }

  function closeEditDrawer() {
    if (!editDrawer) return;
    closeOverlay(editDrawer);
    setFormError(editError, "");
  }

  function slugifySuiteCode(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
  }

  function openAddSuiteModal(opener) {
    if (!addSuiteModal) return;
    setFormError(addSuiteError, "");
    suiteSlugEditedManually = false;
    if (addSuiteForm) addSuiteForm.reset();
    if (addSuiteWing) addSuiteWing.value = "Old Quarter";
    if (addSuiteRate) addSuiteRate.value = "220";
    if (addSuiteMaxGuests) addSuiteMaxGuests.value = "4";
    if (addSuiteAvail) addSuiteAvail.value = "1";
    openOverlay(addSuiteModal, opener, addSuiteName);
  }

  function closeAddSuiteModal() {
    if (!addSuiteModal) return;
    closeOverlay(addSuiteModal);
    setFormError(addSuiteError, "");
  }

  function openDeleteSuiteModal(suite, opener) {
    if (!deleteSuiteModal) return;
    suiteToDelete = suite;
    deleteSuiteTitle.textContent = `Delete ${suite.name}?`;
    deleteSuiteDescription.textContent = "This permanently removes the suite from Suites & Rates and the guest booking site.";
    setFormError(deleteSuiteError, "");
    confirmDeleteSuiteBtn.hidden = false;
    viewSuiteReservationsBtn.hidden = true;
    openOverlay(deleteSuiteModal, opener, cancelDeleteSuiteBtn);
  }

  function closeDeleteSuiteModal() {
    if (activeOverlay !== deleteSuiteModal || deletingSuite) return;
    if (suiteToDelete && state.activeView === "suites" && !overlayOpener?.isConnected) {
      overlayOpener = getSuiteActions(suiteToDelete.id)?.querySelector("summary");
    }
    closeOverlay(deleteSuiteModal);
    suiteToDelete = null;
  }

  function setDeleteSuitePending(pending) {
    deletingSuite = pending;
    closeDeleteSuiteBtn.disabled = pending;
    cancelDeleteSuiteBtn.disabled = pending;
    confirmDeleteSuiteBtn.disabled = pending;
    confirmDeleteSuiteBtn.textContent = pending ? "Deleting…" : "Delete suite";
    if (pending) deleteSuiteModal.focus();
  }

  // ==========================================
  // 5. MUTATION HANDLERS & CSV EXPORT
  // ==========================================
  function broadcastHotelUpdate(type, payload = {}) {
    try {
      if (type === "suites_updated") {
        localStorage.setItem("nocheviva_suites_updated", String(Date.now()));
      } else {
        localStorage.setItem("nocheviva_reservations_updated", String(Date.now()));
      }
      if (typeof BroadcastChannel !== "undefined") {
        const bc = new BroadcastChannel("nocheviva_hotel_channel");
        bc.postMessage({ type, ...payload, timestamp: Date.now() });
        bc.close();
      }
    } catch (e) {
      /* ignore storage/broadcast exceptions */
    }
  }

  async function handleQuickStatusChange(bookingId, targetStatus, triggerBtn) {
    if (!bookingId || !targetStatus) return;
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const data = await writePortalData("update_status", { id: Number(bookingId), status: targetStatus });
      broadcastHotelUpdate("bookings_updated");
      showToast(data.message || `Status updated to ${targetStatus}.`);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function handleWalkinSubmit(event) {
    event.preventDefault();
    setFormError(walkinError, "");

    const calc = computeMultiSuiteFolio(walkinTray, walkinCheckIn.value, walkinCheckOut.value);
    if (!calc.valid) {
      setFormError(walkinError, calc.error, true);
      return;
    }

    if (submitWalkinBtn) submitWalkinBtn.disabled = true;
    try {
      const data = await writePortalData("create_booking", {
          guest_name: walkinGuestName.value.trim(),
          guest_email: walkinGuestEmail.value.trim(),
          guest_phone: walkinGuestPhone ? walkinGuestPhone.value.trim() : "",
          items: walkinTray.map((i) => ({
            suite_code: i.suite_code,
            guests_allocated: Number(i.guests_allocated || 2),
          })),
          status: walkinStatus.value,
          check_in: walkinCheckIn.value,
          check_out: walkinCheckOut.value,
          total_guests: calc.totalGuests,
          special_requests: walkinRequests.value.trim(),
      });
      broadcastHotelUpdate("bookings_updated");
      closeWalkinModal();
      showToast(data.message || "Walk-in reservation created.");
    } catch (err) {
      setFormError(walkinError, err.message, true);
    } finally {
      if (submitWalkinBtn) submitWalkinBtn.disabled = false;
    }
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    setFormError(editError, "");

    const calc = computeMultiSuiteFolio(editTray, editCheckIn.value, editCheckOut.value);
    if (!calc.valid) {
      setFormError(editError, calc.error, true);
      return;
    }

    if (submitEditBtn) submitEditBtn.disabled = true;
    try {
      const data = await writePortalData("update_booking", {
          id: Number(editBookingId.value),
          guest_name: editGuestName.value.trim(),
          guest_email: editGuestEmail.value.trim(),
          guest_phone: editGuestPhone ? editGuestPhone.value.trim() : "",
          items: editTray.map((i) => ({
            suite_code: i.suite_code,
            guests_allocated: Number(i.guests_allocated || 2),
          })),
          status: editStatus.value,
          check_in: editCheckIn.value,
          check_out: editCheckOut.value,
          total_guests: calc.totalGuests,
          special_requests: editRequests.value.trim(),
      });
      broadcastHotelUpdate("bookings_updated");
      closeEditDrawer();
      showToast(data.message || "Reservation changes saved.");
    } catch (err) {
      setFormError(editError, err.message, true);
    } finally {
      if (submitEditBtn) submitEditBtn.disabled = false;
    }
  }

  async function handleAddSuiteSubmit(event) {
    event.preventDefault();
    setFormError(addSuiteError, "");

    const nameVal = addSuiteName ? addSuiteName.value.trim() : "";
    const codeVal = addSuiteCode ? addSuiteCode.value.trim() : "";
    const wingVal = addSuiteWing ? addSuiteWing.value.trim() : "Old Quarter";
    const rateVal = addSuiteRate ? Number(addSuiteRate.value) : 220;
    const maxVal = addSuiteMaxGuests ? Number(addSuiteMaxGuests.value) : 4;
    const photoVal = addSuitePhoto ? addSuitePhoto.value : "assets/suites/malecon_terrace.jpg";
    const availVal = addSuiteAvail ? Number(addSuiteAvail.value) : 1;
    const descVal = addSuiteDesc ? addSuiteDesc.value.trim() : "";
    const amenitiesVal = addSuiteAmenities ? addSuiteAmenities.value.trim() : "";

    if (nameVal.length < 2) {
      setFormError(addSuiteError, "Enter a suite name between 2 and 120 characters.", true);
      return;
    }
    if (descVal.length < 5) {
      setFormError(addSuiteError, "Enter a description of at least 5 characters.", true);
      return;
    }

    if (submitAddSuiteBtn) submitAddSuiteBtn.disabled = true;
    try {
      const data = await writePortalData("create_suite", {
          name: nameVal,
          suite_code: codeVal,
          wing: wingVal,
          nightly_rate: rateVal,
          max_guests: maxVal,
          photo_url: photoVal,
          is_available: availVal,
          description: descVal,
          amenities: amenitiesVal,
      });
      broadcastHotelUpdate("suites_updated");
      closeAddSuiteModal();
      showToast(data.message || `Suite "${nameVal}" added.`);
    } catch (err) {
      setFormError(addSuiteError, err.message, true);
    } finally {
      if (submitAddSuiteBtn) submitAddSuiteBtn.disabled = false;
    }
  }

  async function handleDeleteBooking() {
    const id = Number(editBookingId?.value || 0);
    if (id <= 0) return;

    if (deleteBookingBtn) deleteBookingBtn.disabled = true;
    try {
      const data = await writePortalData("delete_booking", { id });
      broadcastHotelUpdate("bookings_updated");
      closeEditDrawer();
      showToast(data.message || "Reservation record deleted.");
    } catch (err) {
      setFormError(editError, err.message, true);
    } finally {
      if (deleteBookingBtn) deleteBookingBtn.disabled = false;
    }
  }

  async function handleDeleteSuite() {
    const suite = suiteToDelete;
    if (!suite || deletingSuite || confirmDeleteSuiteBtn.hidden) return;

    setFormError(deleteSuiteError, "");
    setDeleteSuitePending(true);
    try {
      const data = await writePortalData("delete_suite", { id: Number(suite.id) });
      setDeleteSuitePending(false);
      closeDeleteSuiteModal();
      viewHeadingEl?.focus({ preventScroll: true });
      broadcastHotelUpdate("suites_updated", { suite_code: data.deleted_suite_code || suite.suite_code });
      showToast(data.message || `${suite.name} was deleted.`);
    } catch (err) {
      setDeleteSuitePending(false);
      setFormError(
        deleteSuiteError,
        err instanceof TypeError ? "Unable to delete the suite. Check your connection and try again." : err.message,
        true
      );
      if (err.code === "suite_has_reservations") {
        confirmDeleteSuiteBtn.hidden = true;
        viewSuiteReservationsBtn.hidden = false;
        viewSuiteReservationsBtn.focus();
      } else if (err.code === "suite_not_found" || err.code === "suite_protected") {
        confirmDeleteSuiteBtn.hidden = true;
        cancelDeleteSuiteBtn.focus();
      } else {
        confirmDeleteSuiteBtn.focus();
      }
    }
  }

  async function handleSuiteUpdate(suiteCode, changes, triggerBtn) {
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const data = await writePortalData("update_suite", { suite_code: suiteCode, ...changes });
      broadcastHotelUpdate("suites_updated");
      showToast(data.message || "Suite configuration saved.");
    } catch (err) {
      showToast(err.message, true);
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  function exportReservationsCsv() {
    if (!canExportReservations()) return;

    if (!state.bookings.length) {
      showToast("No reservations in the current view to export.", true);
      return;
    }

    const params = new URLSearchParams({ action: "export_csv" });
    if (state.statusFilter && state.statusFilter !== "All") {
      params.set("status", state.statusFilter);
    }
    if (state.searchQuery) {
      params.set("q", state.searchQuery);
    }
    if (state.suiteFilter) {
      params.set("suite", state.suiteFilter);
    }

    const link = document.createElement("a");
    link.href = `admin-api.php?${params.toString()}`;
    link.download = `noche-viva-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Exporting ${state.bookings.length} reservations with folio balances to CSV.`);
  }

  // ==========================================
  // 6. EVENT LISTENERS & INITIALIZATION
  // ==========================================
  function bindEvents() {
    window.addEventListener("hashchange", () => {
      activateView(resolveRouteFromHash(), true);
    });
    document.querySelector(".sidebar-nav")?.addEventListener("click", (event) => {
      const navLink = event.target.closest(".nav-link");
      if (navLink?.dataset.view !== state.activeView) return;
      if (mobileSidebar.matches) {
        closeMobileDrawer({ returnFocus: false });
        viewHeadingEl?.focus({ preventScroll: true });
      }
    });

    if (sidebarBackdrop) {
      sidebarBackdrop.addEventListener("click", closeMobileDrawer);
    }
    mobileSidebar.addEventListener("change", () => closeMobileDrawer());
    mobileSidebarBtn?.addEventListener("click", openMobileDrawer);
    sidebarToggleBtn?.addEventListener("click", () => {
      if (mobileSidebar.matches) {
        closeMobileDrawer();
      } else {
        toggleDesktopSidebar();
      }
    });

    function applyAdminTheme(theme, persist = true) {
      const normalized = theme === "dark" ? "dark" : "light";
      document.documentElement.dataset.adminTheme = normalized;
      if (persist) {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
        } catch (e) {}
      }
      if (themeToggleBtn) {
        const isDark = normalized === "dark";
        const nextAction = isDark ? "Switch to light theme" : "Switch to dark theme";
        themeToggleBtn.setAttribute("aria-pressed", String(isDark));
        themeToggleBtn.setAttribute("aria-label", nextAction);
        themeToggleBtn.setAttribute("title", nextAction);
        if (themeLabelEl) themeLabelEl.textContent = isDark ? "Light theme" : "Dark theme";
      }
    }

    applyAdminTheme(
      document.documentElement.dataset.adminTheme ||
        (() => {
          try {
            return window.localStorage.getItem(THEME_STORAGE_KEY) || "light";
          } catch (e) {
            return "light";
          }
        })(),
      false
    );

    themeToggleBtn?.addEventListener("click", () => {
      const nextTheme = document.documentElement.dataset.adminTheme === "dark" ? "light" : "dark";
      applyAdminTheme(nextTheme, true);
    });

    if (refreshPortalBtn) {
      refreshPortalBtn.addEventListener("click", async () => {
        try {
          await loadPortalData();
          showToast("Operations telemetry synchronized.");
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    // Open the walk-in form from the top bar on any view.
    topbarWalkinBtn?.addEventListener("click", () => openWalkinModal(topbarWalkinBtn));
    if (closeWalkinBtn) closeWalkinBtn.addEventListener("click", closeWalkinModal);
    if (cancelWalkinBtn) cancelWalkinBtn.addEventListener("click", closeWalkinModal);
    if (walkinModal) {
      walkinModal.addEventListener("click", (e) => {
        if (e.target === walkinModal) closeWalkinModal();
      });
    }

    // Walk-in live price preview & multi-suite tray
    [walkinCheckIn, walkinCheckOut].forEach((el) => {
      if (el) el.addEventListener("change", updateWalkinFolioPreview);
    });
    bindAdminTrayInteractions(
      walkinSuitesTray,
      () => walkinTray,
      (next) => { walkinTray = next; },
      { allowMaintenance: false, badgeEl: walkinTrayBadge },
      updateWalkinFolioPreview
    );
    if (walkinForm) walkinForm.addEventListener("submit", handleWalkinSubmit);

    // Edit Drawer triggers & multi-suite tray
    if (closeDrawerBtn) closeDrawerBtn.addEventListener("click", closeEditDrawer);
    if (cancelDrawerBtn) cancelDrawerBtn.addEventListener("click", closeEditDrawer);
    if (editDrawer) {
      editDrawer.addEventListener("click", (e) => {
        if (e.target === editDrawer) closeEditDrawer();
      });
    }
    [editCheckIn, editCheckOut].forEach((el) => {
      if (el) el.addEventListener("change", updateEditFolioPreview);
    });
    bindAdminTrayInteractions(
      editSuitesTray,
      () => editTray,
      (next) => { editTray = next; },
      { allowMaintenance: true, badgeEl: editTrayBadge },
      updateEditFolioPreview
    );
    if (editForm) editForm.addEventListener("submit", handleEditSubmit);
    if (deleteBookingBtn) deleteBookingBtn.addEventListener("click", handleDeleteBooking);

    // Add New Suite Modal triggers
    if (openAddSuiteBtn) openAddSuiteBtn.addEventListener("click", () => openAddSuiteModal(openAddSuiteBtn));
    if (closeAddSuiteBtn) closeAddSuiteBtn.addEventListener("click", closeAddSuiteModal);
    if (cancelAddSuiteBtn) cancelAddSuiteBtn.addEventListener("click", closeAddSuiteModal);
    if (addSuiteModal) {
      addSuiteModal.addEventListener("click", (e) => {
        if (e.target === addSuiteModal) closeAddSuiteModal();
      });
    }
    if (addSuiteName && addSuiteCode) {
      addSuiteName.addEventListener("input", () => {
        if (!suiteSlugEditedManually) {
          addSuiteCode.value = slugifySuiteCode(addSuiteName.value);
        }
      });
      addSuiteCode.addEventListener("input", () => {
        suiteSlugEditedManually = addSuiteCode.value.trim() !== "";
      });
    }
    if (addSuiteForm) addSuiteForm.addEventListener("submit", handleAddSuiteSubmit);

    closeDeleteSuiteBtn?.addEventListener("click", closeDeleteSuiteModal);
    cancelDeleteSuiteBtn?.addEventListener("click", closeDeleteSuiteModal);
    deleteSuiteModal?.addEventListener("click", (event) => {
      if (event.target === deleteSuiteModal) closeDeleteSuiteModal();
    });
    confirmDeleteSuiteBtn?.addEventListener("click", handleDeleteSuite);
    viewSuiteReservationsBtn?.addEventListener("click", () => {
      const suite = suiteToDelete;
      if (!suite || deletingSuite) return;
      closeDeleteSuiteModal();
      openSuiteReservations(suite);
    });

    suitesGridEl?.addEventListener("error", (event) => {
      if (event.target.matches(".suite-card-photo")) event.target.remove();
    }, true);
    const closeSuiteActionsOutside = (event) => {
      const openActions = suitesGridEl?.querySelector(".suite-actions[open]");
      if (openActions && !openActions.contains(event.target)) openActions.open = false;
    };
    document.addEventListener("click", closeSuiteActionsOutside);
    document.addEventListener("focusin", closeSuiteActionsOutside);

    // Delegated clicks inside main content (1-click check-in/out, edit drawer, suite controls, repeat guest stay)
    document.addEventListener("click", (event) => {
      const deskJump = event.target.closest("a[data-desk-jump]");
      if (deskJump && event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const target = document.getElementById(deskJump.hash.slice(1));
        if (target) {
          event.preventDefault();
          target.focus({ preventScroll: true });
          target.scrollIntoView({
            block: "start",
            behavior: reducedMotion.matches || target.matches("main") ? "instant" : "smooth",
          });
          return;
        }
      }

      const quickBtn = event.target.closest("[data-quick-id]");
      if (quickBtn) {
        handleQuickStatusChange(Number(quickBtn.dataset.quickId), quickBtn.dataset.quickStatus, quickBtn);
        return;
      }

      const editBtn = event.target.closest("[data-edit-booking]");
      if (editBtn) {
        openEditDrawer(Number(editBtn.dataset.editBooking), editBtn);
        return;
      }

      const saveSuiteBtn = event.target.closest("[data-save-suite]");
      if (saveSuiteBtn) {
        const code = saveSuiteBtn.dataset.saveSuite;
        const rateInput = saveSuiteBtn.closest("[data-suite-card]")?.querySelector("[data-rate-input]");
        handleSuiteUpdate(code, { nightly_rate: Number(rateInput?.value) }, saveSuiteBtn);
        return;
      }

      const toggleAvailBtn = event.target.closest("[data-toggle-avail]");
      if (toggleAvailBtn) {
        const code = toggleAvailBtn.dataset.toggleAvail;
        const nextAvailability = Number(toggleAvailBtn.dataset.nextAvail);
        handleSuiteUpdate(code, { is_available: nextAvailability }, toggleAvailBtn);
        return;
      }

      const suiteAction = event.target.closest("[data-delete-suite], [data-view-suite-reservations]");
      if (suiteAction) {
        const suiteId = Number(suiteAction.dataset.deleteSuite ?? suiteAction.dataset.viewSuiteReservations);
        const suite = state.suites.find((item) => Number(item.id) === suiteId);
        const actions = suiteAction.closest(".suite-actions");
        if (!suite || !actions) return;

        actions.open = false;
        if (suiteAction.hasAttribute("data-delete-suite") && suite.can_delete) {
          openDeleteSuiteModal(suite, actions.querySelector("summary"));
        } else if (!suiteAction.hasAttribute("data-delete-suite")) {
          openSuiteReservations(suite);
        }
        return;
      }

      const repeatBtn = event.target.closest("[data-repeat-guest-email]");
      if (repeatBtn) {
        openWalkinModal(repeatBtn, {
          guest_name: repeatBtn.dataset.repeatGuestName || "",
          guest_email: repeatBtn.dataset.repeatGuestEmail || "",
          guest_phone: repeatBtn.dataset.repeatGuestPhone || "",
          suite_code: repeatBtn.dataset.repeatSuite,
          status: "Confirmed",
        });
      }
    });

    // Debounced Search on Reservations
    if (resSearchInput) {
      resSearchInput.addEventListener("input", () => {
        const query = resSearchInput.value.trim();
        if (state.search === query) return;
        state.search = query;
        // Invalidate held results before the debounced request starts.
        portalLoadVersion += 1;
        invalidateReservationResults();
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
          loadPortalData().catch((err) => showToast(err.message, true));
        }, 220);
      });
    }
    clearReservationSuiteFilterBtn?.addEventListener("click", () => {
      state.reservationSuiteFilter = null;
      resSearchInput?.focus();
      loadSuiteReservationResults();
    });

    // Status Filter Bar
    if (statusFilterBar) {
      statusFilterBar.addEventListener("click", (event) => {
        const tab = event.target.closest("[data-status]");
        if (!tab) return;
        state.statusFilter = tab.dataset.status || "All";
        renderReservationFilters();
        loadPortalData().catch((err) => showToast(err.message, true));
      });
    }

    // Reservation sorting shares one query across the table and mobile controls.
    resTable?.addEventListener("click", (event) => {
      const column = event.target.closest("[data-sort]")?.dataset.sort;
      if (!column) return;
      const descending = state.sortBy === column && state.sortDir === "ASC";
      setReservationSort(column, descending ? "DESC" : "ASC");
    });
    mobileReservationSort?.addEventListener("change", () => {
      if (mobileReservationSort.value) setReservationSort(mobileReservationSort.value, "ASC");
    });
    mobileReservationSortDirection?.addEventListener("click", () => {
      setReservationSort(state.sortBy, state.sortDir === "ASC" ? "DESC" : "ASC");
    });
    mobileReservationLedger.addEventListener("change", syncReservationSortLayout);

    // Export CSV
    if (exportCsvBtn) {
      exportCsvBtn.addEventListener("click", exportReservationsCsv);
    }

    // Record / Void Payment entries inside Edit Reservation Drawer
    const recordPaymentBtn = document.getElementById("record-payment-btn");
    const drawerPaymentsList = document.getElementById("drawer-payments-list");
    if (recordPaymentBtn) {
      recordPaymentBtn.addEventListener("click", async () => {
        const bookingId = Number(editBookingId?.value || 0);
        const entryType = document.getElementById("pay-entry-type")?.value || "Payment";
        const method = document.getElementById("pay-method")?.value || "Card";
        const amount = Number(document.getElementById("pay-amount")?.value || 0);
        const referenceNo = (document.getElementById("pay-reference")?.value || "").trim();
        const errEl = document.getElementById("drawer-pay-error");
        setFormError(errEl, "");

        if (!bookingId || !Number.isFinite(amount) || amount <= 0) {
          setFormError(errEl, "Enter a valid amount greater than €0.00.");
          return;
        }
        recordPaymentBtn.disabled = true;
        try {
          const data = await apiRequest("record_payment", {
            method: "POST",
            body: {
              booking_id: bookingId,
              entry_type: entryType,
              method,
              amount,
              reference_no: referenceNo,
            },
          });
          hydratePortalState(data, reservationQuery());
          const refInput = document.getElementById("pay-reference");
          if (refInput) refInput.value = "";
          showToast(data.message || "Payment recorded.");
        } catch (err) {
          setFormError(errEl, err.message || "Failed to record payment.");
        } finally {
          recordPaymentBtn.disabled = false;
        }
      });
    }
    if (drawerPaymentsList) {
      drawerPaymentsList.addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-delete-payment]");
        if (!btn) return;
        const paymentId = Number(btn.dataset.deletePayment);
        if (!paymentId) return;
        btn.disabled = true;
        try {
          const data = await apiRequest("delete_payment", { method: "POST", body: { payment_id: paymentId } });
          hydratePortalState(data, reservationQuery());
          showToast(data.message || "Payment entry removed.");
        } catch (err) {
          showToast(err.message || "Could not remove payment entry.", true);
        } finally {
          btn.disabled = false;
        }
      });
    }

    // Create / Remove Scheduled Suite Maintenance Blocks
    const suiteBlockForm = document.getElementById("suite-block-form");
    const suiteBlocksListEl = document.getElementById("suite-blocks-list");
    if (suiteBlockForm) {
      suiteBlockForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const suiteCode = document.getElementById("block-suite-select")?.value || "";
        const startDate = document.getElementById("block-start-date")?.value || "";
        const endDate = document.getElementById("block-end-date")?.value || "";
        const reason = (document.getElementById("block-reason-input")?.value || "").trim();
        const errEl = document.getElementById("suite-block-error");
        const submitBtn = document.getElementById("block-submit-btn");
        setFormError(errEl, "");

        if (!suiteCode || !startDate || !endDate) {
          setFormError(errEl, "Select a suite, start date, and end date.");
          return;
        }
        if (submitBtn) submitBtn.disabled = true;
        try {
          const data = await apiRequest("create_suite_block", {
            method: "POST",
            body: {
              suite_code: suiteCode,
              start_date: startDate,
              end_date: endDate,
              reason: reason || "Scheduled maintenance",
            },
          });
          hydratePortalState(data, reservationQuery());
          suiteBlockForm.reset();
          const reasonInput = document.getElementById("block-reason-input");
          if (reasonInput) reasonInput.value = "Scheduled maintenance";
          showToast(data.message || "Maintenance dates blocked.");
        } catch (err) {
          setFormError(errEl, err.message || "Could not block dates.");
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }
    if (suiteBlocksListEl) {
      suiteBlocksListEl.addEventListener("click", async (event) => {
        const btn = event.target.closest("[data-delete-block]");
        if (!btn) return;
        const blockId = Number(btn.dataset.deleteBlock);
        if (!blockId) return;
        btn.disabled = true;
        try {
          const data = await apiRequest("delete_suite_block", { method: "POST", body: { block_id: blockId } });
          hydratePortalState(data, reservationQuery());
          showToast(data.message || "Maintenance block removed.");
        } catch (err) {
          showToast(err.message || "Could not remove maintenance block.", true);
        } finally {
          btn.disabled = false;
        }
      });
    }

    // Guests & Audit Logs Instant Filter
    if (guestSearchInput) {
      guestSearchInput.addEventListener("input", () => {
        state.guestSearch = guestSearchInput.value.trim();
        renderGuests();
      });
    }
    if (logsSearchInput) {
      logsSearchInput.addEventListener("input", () => {
        state.logSearch = logsSearchInput.value.trim();
        renderLogs();
      });
    }

    // Logout & Login Form
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        logoutBtn.disabled = true;
        try {
          await apiRequest("logout", { method: "POST" });
          state.authenticated = false;
          portalLoadVersion += 1;
          updateCsvExportAvailability();
          window.location.replace("login.html");
        } catch (err) {
          showToast(err instanceof TypeError ? "Unable to sign out. Check your connection and try again." : err.message, true);
        } finally {
          logoutBtn.disabled = false;
        }
      });
    }

    // Escape key closes active modal/drawer
    window.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        if (activeOverlay) containTabFocus(event, activeOverlay);
        else if (sidebarEl && mobileSidebar.matches && layoutEl?.classList.contains("is-drawer-open")) {
          containTabFocus(event, sidebarEl);
        }
      }
      if (event.key === "Escape") {
        if (activeOverlay === walkinModal && walkinModal) closeWalkinModal();
        else if (activeOverlay === editDrawer && editDrawer) closeEditDrawer();
        else if (activeOverlay === addSuiteModal && addSuiteModal) closeAddSuiteModal();
        else if (activeOverlay === deleteSuiteModal && deleteSuiteModal) closeDeleteSuiteModal();
        else {
          const openActions = suitesGridEl?.querySelector(".suite-actions[open]");
          if (openActions) {
            openActions.open = false;
            openActions.querySelector("summary")?.focus();
          } else {
            closeMobileDrawer();
          }
        }
      }
    });

    // Cross-tab synchronization
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const adminBc = new BroadcastChannel("nocheviva_hotel_channel");
        adminBc.onmessage = (event) => {
          if (event.data && state.authenticated) {
            loadPortalData().catch((err) => showToast(err.message, true));
          }
        };
      } catch (e) {}
    }

    window.addEventListener("storage", (event) => {
      if (event.key === THEME_STORAGE_KEY && (event.newValue === "light" || event.newValue === "dark")) {
        document.documentElement.dataset.adminTheme = event.newValue;
        const isDark = event.newValue === "dark";
        themeToggleBtn?.setAttribute("aria-pressed", String(isDark));
        if (themeLabelEl) themeLabelEl.textContent = isDark ? "Light theme" : "Dark theme";
      }
      if (
        (event.key === "nocheviva_suites_updated" || event.key === "nocheviva_reservations_updated") &&
        state.authenticated
      ) {
        loadPortalData().catch((err) => showToast(err.message, true));
      }
    });
  }

  layoutEl?.classList.toggle("is-sidebar-collapsed", !desktopSidebarExpanded);
  activateView(resolveRouteFromHash());
  renderReservationSort();
  syncReservationSortLayout();
  updateCsvExportAvailability();
  bindEvents();
  bootstrapSession();
})();
