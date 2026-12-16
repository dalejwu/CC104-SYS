(() => {
  const section = document.querySelector(".cinema-scroll");
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const suiteScene = document.getElementById("suites");
  const bazaarScene = document.querySelector(".story-panel-bazaar");
  const storyLinks = [...document.querySelectorAll(".site-nav a[data-scroll-to]")];
  const chapterBtns = [...document.querySelectorAll(".nv-chapter-btn[data-chapter]")];
  const sceneStops = storyLinks.map((link) => Number(link.dataset.scrollTo));
  const suiteCards = suiteScene.querySelector(".suites-hover-container");
  const suiteGalleryTitle = document.getElementById("suite-gallery-title");
  const suiteGallerySummary = suiteScene.querySelector(".suite-gallery-header p");
  const suiteGalleryIntro = suiteGallerySummary.textContent;

  let targetMouseX = 0;
  let targetMouseY = 0;
  let mouseX = 0;
  let mouseY = 0;
  let targetScroll = 0;
  let smoothScroll = 0;
  let storyStart = 0;
  let storyLength = 0;
  let suitesStart = 0;
  let previousFrame = 0;
  let activeScene = -1;
  let initialized = false;
  let rafPending = false;

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const smoothstep = (e0, e1, v) => {
    const x = clamp((v - e0) / (e1 - e0));
    return x * x * (3 - 2 * x);
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const segmentInOut = (s, a, b, c, d) => {
    const enter = smoothstep(a, b, s);
    const exit = smoothstep(c, d, s);
    return { enter, exit, active: enter * (1 - exit) };
  };
  function measureStory() {
    storyStart = section.getBoundingClientRect().top + window.scrollY;
    storyLength = Math.max(0, section.offsetHeight - window.innerHeight);
    suitesStart = suiteScene.getBoundingClientRect().top + window.scrollY;
  }

  function scrollToScene(index, animate = false) {
    const actPositions = [0, storyLength * 0.42, storyLength * 0.94];
    const targetTop = index === 3 ? suitesStart : storyStart + (actPositions[index] ?? 0);
    window.scrollTo({
      top: targetTop,
      behavior: animate && !reduceMotion.matches ? "smooth" : "instant",
    });
  }

  function restoreSceneFromHash() {
    const hash = window.location.hash || "#cinema";
    const index = storyLinks.findIndex((link) => link.hash === hash);
    if (index !== -1) scrollToScene(index);
  }

  function setSceneInteractive(element, interactive, fallbackLink) {
    if (!element || element.inert === !interactive) return;
    if (!interactive && element.contains(document.activeElement)) {
      fallbackLink?.focus({ preventScroll: true });
    }
    element.inert = !interactive;
  }

  function update(timestamp) {
    rafPending = false;

    const elapsed = timestamp - previousFrame;
    const frameRatio = elapsed > 0 && elapsed < 70 ? elapsed / (1000 / 60) : 1;
    previousFrame = timestamp;
    targetScroll = clamp(window.scrollY - storyStart, 0, storyLength);
    if (!initialized || reduceMotion.matches) {
      smoothScroll = targetScroll;
      initialized = true;
    } else {
      smoothScroll = lerp(smoothScroll, targetScroll, 1 - 0.72 ** frameRatio);
    }
    if (Math.abs(smoothScroll - targetScroll) < 0.2) {
      smoothScroll = targetScroll;
    }

    mouseX = lerp(mouseX, targetMouseX, 1 - 0.88 ** frameRatio);
    mouseY = lerp(mouseY, targetMouseY, 1 - 0.88 ** frameRatio);

    const effMouseX = reduceMotion.matches ? 0 : mouseX;
    const effMouseY = reduceMotion.matches ? 0 : mouseY;

    const suitesVisible = window.scrollY >= suitesStart - window.innerHeight * 0.35;
    const progress = storyLength > 0 ? clamp(smoothScroll / storyLength) : 0;
    const scene = suitesVisible ? 3 : progress < 0.25 ? 0 : progress < 0.72 ? 1 : 2;
    const poseProgress = reduceMotion.matches ? 1 : progress;

    if (scene !== activeScene) {
      activeScene = scene;
      storyLinks.forEach((link, index) => {
        if (index === scene) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      chapterBtns.forEach((btn) => {
        const idx = Number(btn.dataset.chapter);
        btn.classList.toggle("is-active", idx === Math.min(scene, 2));
      });
    }

    // Pure 60fps GPU-composited Noche Viva 4-stage choreography (zero video decoding)
    const shutterOpen = smoothstep(0.02, 0.38, poseProgress);
    const shutterOpacity = 1 - smoothstep(0.32, 0.42, poseProgress);

    // Subtle dolly push through Old Havana street (1.07 -> 1.00 during shutter open, then 1.00 -> 1.05 into neon night)
    const streetSettle = smoothstep(0.05, 0.42, poseProgress);
    const streetNightPush = smoothstep(0.45, 0.92, poseProgress);
    const streetScale = 1.07 - streetSettle * 0.07 + streetNightPush * 0.05;
    const streetY = -streetNightPush * 12;

    // Pixel-aligned sunlit street -> glowing neon midnight crossfade + neon bloom
    const nightOpacity = smoothstep(0.42, 0.74, poseProgress);
    const bloomOpacity = smoothstep(0.56, 0.88, poseProgress) * 0.88;

    // Weathered stone balustrade + NOCHE VIVA rises cleanly from bottom edge
    const ledgeRise = smoothstep(0.62, 0.88, poseProgress);
    const ledgeY = (1 - ledgeRise) * 104;

    // Act 1 opening margins fade out cleanly as shutters part (0% -> 18%)
    const openingExit = smoothstep(0.02, 0.18, poseProgress);
    const titleOpacity = reduceMotion.matches ? 0 : 1 - openingExit;
    const titleY = openingExit * -24;

    // Act 2 Malecón centered daylight copy (25% -> 64%)
    const act2 = segmentInOut(poseProgress, 0.25, 0.36, 0.52, 0.64);
    const panel2Opacity = reduceMotion.matches ? 0 : act2.active;
    const panel2Y = (1 - act2.enter) * 16 - act2.exit * 12;

    // Act 3 La Vieja centered night copy + ledge CTA reveal (70% -> 86%)
    const panel3Opacity = reduceMotion.matches ? 1 : smoothstep(0.70, 0.86, poseProgress);
    const panel3Y = (1 - panel3Opacity) * 18;

    section.style.setProperty("--mx", effMouseX.toFixed(4));
    section.style.setProperty("--my", effMouseY.toFixed(4));
    section.style.setProperty("--nv-progress", Math.max(0.06, poseProgress).toFixed(4));

    section.style.setProperty("--nv-shutter-open", shutterOpen.toFixed(4));
    section.style.setProperty("--nv-shutter-opacity", shutterOpacity.toFixed(4));
    section.style.setProperty("--nv-street-scale", streetScale.toFixed(4));
    section.style.setProperty("--nv-street-y", `${streetY.toFixed(2)}px`);
    section.style.setProperty("--nv-night-opacity", nightOpacity.toFixed(4));
    section.style.setProperty("--nv-bloom-opacity", bloomOpacity.toFixed(4));
    section.style.setProperty("--nv-ledge-y", `${ledgeY.toFixed(2)}%`);

    section.style.setProperty("--title-y", `${titleY.toFixed(2)}px`);
    section.style.setProperty("--title-opacity", titleOpacity.toFixed(4));

    section.style.setProperty("--panel2-opacity", panel2Opacity.toFixed(4));
    section.style.setProperty("--panel2-y", `${panel2Y.toFixed(2)}px`);

    section.style.setProperty("--panel3-opacity", panel3Opacity.toFixed(4));
    section.style.setProperty("--panel3-y", `${panel3Y.toFixed(2)}px`);

    setSceneInteractive(bazaarScene, panel3Opacity >= 0.55, storyLinks[2]);

    if (
      Math.abs(smoothScroll - targetScroll) > 0.2 ||
      (!reduceMotion.matches && !suitesVisible && (
        Math.abs(mouseX - targetMouseX) > 0.004 ||
        Math.abs(mouseY - targetMouseY) > 0.004
      ))
    ) {
      requestTick();
    }
  }

  function requestTick() {
    if (!rafPending) {
      rafPending = true;
      window.requestAnimationFrame(update);
    }
  }

  /* =========================================================
     Guest Sanctuary Portal Controller (Multi-Suite + Occupancy Calendar)
     ========================================================= */
  const crudBackdrop = document.getElementById("crud-backdrop");
  const crudModal = document.querySelector(".crud-modal");
  const bookingBody = crudModal.querySelector(".crud-body");
  const modalTitle = document.getElementById("crud-modal-title");
  const bookingFooter = document.getElementById("booking-footer");
  const bookingFooterStay = document.getElementById("booking-footer-stay");
  const openHeaderBtn = document.getElementById("open-bookings-header");
  const openPanelBtn = document.getElementById("open-crud-panel-btn");
  const closeCrudBtn = document.getElementById("crud-close-btn");
  const tabBookBtn = document.getElementById("tab-book-btn");
  const tabManageBtn = document.getElementById("tab-manage-btn");
  const viewBookRoom = document.getElementById("view-book-room");
  const viewMyBookings = document.getElementById("view-my-bookings");

  const bookingForm = document.getElementById("booking-form");
  const bookingIdInput = document.getElementById("booking-id");
  const formModeTitle = document.getElementById("form-mode-title");
  const guestNameInput = document.getElementById("guest-name");
  const guestPhoneInput = document.getElementById("guest-phone");
  const guestEmailInput = document.getElementById("guest-email");
  const suiteSelectionGrid = document.getElementById("suite-selection-grid");
  const selectedSuiteList = document.getElementById("selected-suite-list");
  const availableSuiteList = document.getElementById("available-suite-list");
  const suiteAlternatives = document.getElementById("suite-alternatives");
  const suiteAlternativesLabel = document.getElementById("suite-alternatives-label");
  const suiteSelectionFeedback = document.createElement("p");
  const confirmSuiteSelectionBtn = document.createElement("button");

  const checkInInput = document.getElementById("check-in");
  const checkOutInput = document.getElementById("check-out");
  const guestCountInput = document.getElementById("guest-count");
  const guestNotesInput = document.getElementById("guest-notes");
  const feedbackEl = document.getElementById("crud-feedback");
  const bookingListFeedback = document.getElementById("booking-list-feedback");
  const calendarFeedback = document.getElementById("calendar-feedback");
  const calendarSelectionError = document.getElementById("calendar-selection-error");
  const submitBtn = document.getElementById("crud-submit-btn");
  const cancelEditBtn = document.getElementById("crud-cancel-edit");

  // Calendar & Time elements
  const calCheckinDisplay = document.getElementById("cal-checkin-display");
  const calCheckoutDisplay = document.getElementById("cal-checkout-display");
  const calDatePhaseButtons = [...document.querySelectorAll("[data-date-phase]")];
  const calInstruction = document.getElementById("cal-instruction");
  const calPrevMonthBtn = document.getElementById("cal-prev-month");
  const calNextMonthBtn = document.getElementById("cal-next-month");
  const calMonthLabel = document.getElementById("cal-month-label");
  const calDaysGrid = document.getElementById("cal-days-grid");

  // Billing breakdown elements
  const billingItemsList = document.getElementById("billing-items-list");
  const billingBreakdown = document.getElementById("billing-breakdown");
  const billingTotalSum = document.getElementById("billing-total-sum");

  // Receipt elements
  const receiptCard = document.getElementById("booking-receipt-card");
  const receiptRefCode = document.getElementById("receipt-ref-code");
  const receiptMsg = document.getElementById("receipt-msg");
  const receiptDetails = document.getElementById("receipt-details");
  const receiptEmailBanner = document.getElementById("receipt-email-banner");
  const receiptCopyBtn = document.getElementById("receipt-copy-btn");
  const receiptCopyStatus = document.getElementById("receipt-copy-status");
  const receiptPrintBtn = document.getElementById("receipt-print-btn");
  const receiptViewBookingsBtn = document.getElementById("receipt-view-bookings-btn");
  const receiptBookAnotherBtn = document.getElementById("receipt-book-another-btn");

  // Suite Preview Elements
  const suitePreviewContainer = document.getElementById("suite-preview-container");
  const suitePreviewDisclosure = document.getElementById("suite-preview-disclosure");
  const inlineSuitePreview = window.matchMedia("(max-width: 900px)");
  const scrollToSuitePreview = window.matchMedia("(max-width: 900px), (max-height: 740px)");
  const receiptCloseBtn = document.getElementById("receipt-close-btn");
  const receiptTitle = document.getElementById("receipt-card-title");

  // My Bookings Tab elements
  const searchInput = document.getElementById("booking-search");
  const clearBookingFiltersBtn = document.getElementById("clear-booking-filters");
  const retryBookingsBtn = document.getElementById("retry-bookings-btn");
  const bookingLoadingEl = document.getElementById("bookings-loading");
  const statsEl = document.getElementById("booking-stats");
  const bookingListEl = document.getElementById("booking-list");
  const emptyStateEl = document.getElementById("bookings-empty-state");
  const emptyBookBtn = document.getElementById("empty-book-btn");

  const SUITE_INFO = {
    __proto__: null,
    "malecon-terrace": {
      name: "Malecón Terrace Suite",
      kicker: "Oceanfront Wing · €240/nt",
      rate: 240,
      max_guests: 4,
      capacity: "Max 4 Guests",
      dimensions: "68 m² Seafront Balcony",
      photo: "assets/suites/malecon_terrace.jpg",
      desc: "Private colonial balcony overlooking the moonlit Malecón seawall with morning cortado service.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
      perks: [
        "68 m² Seafront Balcony",
        "Direct Malecón Horizon View",
        "Artisan Cuban Breakfast",
        "Private Rainfall Plunge Bath"
      ]
    },
    "habana-vieja": {
      name: "Habana Vieja Loft",
      kicker: "Old Quarter · €185/nt",
      rate: 185,
      max_guests: 3,
      capacity: "Max 3 Guests",
      dimensions: "54 m² Mahogany Loft",
      photo: "assets/suites/habana_vieja_loft.jpg",
      desc: "Mahogany-beamed colonial loft above lantern-lit cobblestones and live son cubana clubs.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png",
      perks: [
        "54 m² Mahogany Loft",
        "Lantern Street Balcony",
        "Curated Cuban Rum Cabinet",
        "Acoustic Cedar Louvers"
      ]
    },
    "capitolio-penthouse": {
      name: "Capitolio Rooftop Penthouse",
      kicker: "Skyline Wing · €310/nt",
      rate: 310,
      max_guests: 4,
      capacity: "Max 4 Guests",
      dimensions: "86 m² Rooftop Sanctuary",
      photo: "assets/suites/capitolio_penthouse.jpg",
      desc: "Top-floor candlelit sanctuary with arched stone loggia framing the glowing Havana skyline.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230448_825949c9-ccdb-4857-b4a6-e349eccc9010.png",
      perks: [
        "86 m² Rooftop Sanctuary",
        "360° Old Havana Night Skyline",
        "Private Sunset & Rum Deck",
        "Dedicated Night Concierge"
      ]
    },
    "prado-courtyard": {
      name: "Paseo del Prado Courtyard",
      kicker: "Colonial Villa · €275/nt",
      rate: 275,
      max_guests: 6,
      capacity: "Max 6 Guests",
      dimensions: "115 m² Walled Courtyard",
      photo: "assets/suites/prado_courtyard.jpg",
      desc: "Restored 18th-century residence with palm-shaded courtyard, twilight plunge pool, and lounge.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
      perks: [
        "115 m² Walled Courtyard",
        "Candlelit Palm Plunge Pool",
        "Restored Colonial Parlor",
        "Private Patio Dining Table"
      ]
    },
    "vedado-studio": {
      name: "Vedado Velvet Studio",
      kicker: "Art Deco Wing · €150/nt",
      rate: 150,
      max_guests: 2,
      capacity: "Max 2 Guests",
      dimensions: "42 m² Art Deco Studio",
      photo: "assets/suites/vedado_studio.jpg",
      desc: "Intimate 1950s Art Deco studio with crimson velvet seating, brass lamps, and evening terrace.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png",
      perks: [
        "42 m² Art Deco Studio",
        "Curated Cuban Jazz Vinyl Set",
        "Brass-Louvered Night Terrace",
        "Artisan Espresso & Rum Tray"
      ]
    }
  };

  const suitesWithLocalPhotos = new Set(Object.keys(SUITE_INFO));
  // Keep suite details for past reservations after a code leaves the live catalog.
  let liveSuiteCodes = new Set(suitesWithLocalPhotos);
  let bookingSession;
  let portalOpener;
  let portalVersion = 0;
  let cachedBookings = [];
  let bookingListRequestId = 0;
  let bookingSearchTimer;
  let activeBookingStatus = "All";
  let pendingCancellationId = null;
  let cancellingBookingId = null;
  let lastBookingStats;
  let bookingNotice;
  let renderedBookingQuery;
  let renderedBookingMarkup = "";
  let catalogLoaded = false;

  // Multi-Suite Booking Tray state
  let selectedTray = [{ suite_code: "malecon-terrace", guests_allocated: 2 }];
  let focusedSuiteCode = "malecon-terrace";
  const removedDraftSuiteNames = new Set();

  // Occupancy Calendar state
  const nowInit = new Date();
  let calYear = nowInit.getFullYear();
  let calMonth = nowInit.getMonth();
  let occupiedDateSet = new Set();
  let occupiedRequestId = 0;
  let availabilityKey = "";
  let availabilityState = "";
  let selectingPhase = "checkin";
  let calendarFocusDate = "";
  const calendarDateLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "UTC" });
  const stayDateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  function escapeHtml(value) {
    const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(value ?? "").replace(/[&<>"']/g, (character) => escapes[character]);
  }

  function suiteImageUrl(value) {
    try {
      const url = new URL(value, document.baseURI);
      if (url.protocol === "https:" || (url.protocol === "http:" && url.origin === window.location.origin)) {
        return url.href;
      }
    } catch {
      // Fall back to a bundled suite image.
    }
    return "assets/suites/malecon_terrace.jpg";
  }

  function getBookingSession() {
    if (!bookingSession) {
      bookingSession = fetch("api.php?action=csrf_token", { headers: { Accept: "application/json" } })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok || !data.csrf_token) {
            throw new Error(data.error || "Unable to start a booking session.");
          }
          return data.csrf_token;
        })
        .catch((error) => {
          bookingSession = undefined;
          throw error;
        });
    }
    return bookingSession;
  }

  async function postBookingChange(action, payload) {
    const send = (token) => fetch(`api.php?action=${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": token },
      body: JSON.stringify(payload),
    });
    const session = getBookingSession();
    const response = await send(await session);
    if (response.status !== 403) return response;

    // CSRF rejections happen before a write. Renew the session and try once.
    if (bookingSession === session) bookingSession = undefined;
    return send(await getBookingSession());
  }

  function getCombinedMaxGuests() {
    return selectedTray.reduce((acc, item) => {
      const info = SUITE_INFO[item.suite_code];
      return acc + (info ? info.max_guests : 4);
    }, 0);
  }

  function isSuiteBookable(code) {
    return liveSuiteCodes.has(code) && SUITE_INFO[code].is_available !== false;
  }

  function selectDefaultSuite(preferredCode) {
    const code = isSuiteBookable(preferredCode) ? preferredCode : [...liveSuiteCodes].find(isSuiteBookable);
    const guests = code ? Math.min(2, SUITE_INFO[code].max_guests) : 1;
    selectedTray = code ? [{ suite_code: code, guests_allocated: guests }] : [];
    focusedSuiteCode = code || "";
    guestCountInput.value = String(guests);
  }

  function syncAllocationsToTotalGuests() {
    const totalG = Math.max(selectedTray.length, Number(guestCountInput.value || 1));
    let rem = totalG;
    selectedTray.forEach((item, idx) => {
      const maxG = SUITE_INFO[item.suite_code]?.max_guests || 4;
      if (idx === selectedTray.length - 1) {
        item.guests_allocated = Math.min(maxG, Math.max(1, rem));
      } else {
        const remainingSuites = selectedTray.length - idx - 1;
        item.guests_allocated = Math.min(maxG, Math.max(1, Math.min(item.guests_allocated || 2, rem - remainingSuites)));
      }
      rem = Math.max(0, rem - item.guests_allocated);
    });
    if (rem > 0) {
      selectedTray.forEach((item) => {
        if (rem <= 0) return;
        const maxG = SUITE_INFO[item.suite_code]?.max_guests || 4;
        const maxAllowed = maxG + 10;
        const spare = Math.max(0, maxAllowed - item.guests_allocated);
        if (spare > 0) {
          const add = Math.min(spare, rem);
          item.guests_allocated += add;
          rem -= add;
        }
      });
    }
  }

  function reconcileDraftSuites() {
    const removedItems = selectedTray.filter((item) => !liveSuiteCodes.has(item.suite_code));
    if (!removedItems.length) return false;

    for (const { suite_code } of removedItems) {
      removedDraftSuiteNames.add(SUITE_INFO[suite_code]?.name || suite_code);
    }
    selectedTray = selectedTray.filter((item) => liveSuiteCodes.has(item.suite_code));
    if (!liveSuiteCodes.has(focusedSuiteCode)) focusedSuiteCode = selectedTray[0]?.suite_code || "";
    syncAllocationsToTotalGuests();
    suiteAlternatives.open = true;
    return true;
  }

  function renderSuiteSelectionFeedback() {
    const needsReview = removedDraftSuiteNames.size > 0;
    let message = "";
    if (needsReview) {
      const names = [...removedDraftSuiteNames].join(", ");
      const unavailable = removedDraftSuiteNames.size === 1 ? "is" : "are";
      message = `${names} ${unavailable} no longer available. `;
      if (![...liveSuiteCodes].some(isSuiteBookable)) message += "There are no suites to reserve right now.";
      else message += selectedTray.length ? "Choose a replacement or confirm the suites you want to keep." : "Choose a replacement suite.";
    } else if (!liveSuiteCodes.size) {
      message = "There are no suites to reserve right now.";
    }
    suiteSelectionFeedback.hidden = !message;
    if (suiteSelectionFeedback.textContent !== message) suiteSelectionFeedback.textContent = message;
    confirmSuiteSelectionBtn.hidden = !needsReview || !selectedTray.length;
    confirmSuiteSelectionBtn.disabled = submitBtn.disabled || selectedTray.some((item) => !isSuiteBookable(item.suite_code));
  }

  function renderBookingTray() {
    const standardCapacity = getCombinedMaxGuests();
    const guestTotal = selectedTray.reduce((total, item) => total + item.guests_allocated, 0);
    const maxGuests = Math.min(25, standardCapacity + selectedTray.length * 10);

    guestCountInput.min = String(Math.max(1, selectedTray.length));
    guestCountInput.max = String(Math.max(1, maxGuests));
    billingBreakdown.hidden = !selectedTray.length;

    const focusedControl = document.activeElement.closest("[data-tray-action]");
    const focusedCode = focusedControl?.closest("[data-suite-tile]")?.dataset.suiteTile;
    const focusedAction = focusedControl?.dataset.trayAction;
    const selectedTiles = [];
    const availableTiles = [];
    liveSuiteCodes.forEach((code) => {
      const info = SUITE_INFO[code];
      const item = selectedTray.find((entry) => entry.suite_code === code);
      const selected = Boolean(item);
      const available = isSuiteBookable(code);
      const isFocused = selected && code === focusedSuiteCode;
      const safeCode = escapeHtml(code);
      const safeName = escapeHtml(info.name);
      const allocation = item?.guests_allocated || 1;
      const extras = Math.max(0, allocation - info.max_guests);
      const occupancy = selected ? `Sleeps ${info.max_guests}` : `Up to ${info.max_guests} guests`;
      const meta = available ? `€${info.rate.toFixed(2)} / night · ${occupancy}` : "Under maintenance";
      const action = selected
        ? `<button type="button" class="suite-tile-view-btn" data-view-suite="${safeCode}" data-tray-action="view" aria-label="View ${safeName} details" aria-pressed="${isFocused}">Details</button>
           <button type="button" class="suite-tile-remove-btn" data-remove-suite="${safeCode}" data-tray-action="remove" aria-label="Remove ${safeName}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`
        : `<button type="button" class="suite-tile-add-btn" data-select-suite="${safeCode}" data-tray-action="add" aria-label="Add ${safeName}" ${available ? "" : "disabled"}>Add</button>`;

      const markup = `
        <div class="suite-tile ${selected ? "is-selected" : "is-unselected"} ${isFocused ? "is-focused-suite" : ""}" data-suite-tile="${safeCode}">
          <div class="suite-tile-header">
            <img class="suite-tile-photo" src="${escapeHtml(suiteImageUrl(info.photo))}" alt="" width="56" height="48" loading="lazy" decoding="async">
            <div class="suite-tile-text">
              <strong class="suite-tile-title">${safeName}</strong>
              <span class="suite-tile-meta">${meta}</span>
            </div>
            <div class="suite-tile-controls">${action}</div>
          </div>
          ${selected ? `
            <div class="suite-tile-footer">
              <div class="suite-stepper">
                <span class="stepper-label">Guests</span>
                <button type="button" class="stepper-btn" data-step-suite="${safeCode}" data-delta="-1" data-tray-action="fewer" aria-label="Fewer guests in ${safeName}" ${allocation <= 1 ? "disabled" : ""}>−</button>
                <span class="stepper-val tabular" aria-live="polite">${allocation}</span>
                <button type="button" class="stepper-btn" data-step-suite="${safeCode}" data-delta="1" data-tray-action="more" aria-label="More guests in ${safeName}" ${allocation >= info.max_guests + 10 || guestTotal >= 25 ? "disabled" : ""}>+</button>
              </div>
              ${extras ? `<span class="suite-rollaway-badge">${extras} extra bedding · €${extras * 35} / night</span>` : ""}
            </div>` : ""}
        </div>`;
      (selected ? selectedTiles : availableTiles).push(markup);
    });
    selectedSuiteList.innerHTML = selectedTiles.join("");
    availableSuiteList.innerHTML = availableTiles.join("");
    suiteAlternatives.hidden = !availableTiles.length;
    suiteAlternativesLabel.textContent = selectedTiles.length ? "Add another suite" : "Choose a suite";
    if (!selectedTiles.length || focusedAction === "remove") suiteAlternatives.open = true;

    const confirmHadFocus = document.activeElement === confirmSuiteSelectionBtn;
    renderSuiteSelectionFeedback();
    if (confirmHadFocus && confirmSuiteSelectionBtn.hidden) formModeTitle.focus({ preventScroll: true });
    if (focusedCode) {
      const tile = suiteSelectionGrid.querySelector(`[data-suite-tile="${CSS.escape(focusedCode)}"]`);
      const replacement = tile?.querySelector(`[data-tray-action="${focusedAction}"]:enabled`)
        || tile?.querySelector("button:enabled");
      const focusTarget = replacement || selectedSuiteList.querySelector("button:enabled")
        || (suiteAlternatives.open && availableSuiteList.querySelector("button:enabled")) || formModeTitle;
      focusTarget.focus({ preventScroll: focusedAction !== "add" && focusedAction !== "remove" });
    }
    updatePricePreview();
    updateSuitePreview();
  }

  function addSuiteToTray(suiteCode) {
    if (!isSuiteBookable(suiteCode)) return;
    const exists = selectedTray.find((i) => i.suite_code === suiteCode);
    if (!exists) {
      const reservedGuestSlots = removedDraftSuiteNames.size
        ? selectedTray.length
        : selectedTray.reduce((sum, item) => sum + item.guests_allocated, 0);
      const remainingGuests = 25 - reservedGuestSlots;
      if (remainingGuests < 1) {
        showFeedback("Reduce the guest count before adding another suite.", true);
        return;
      }
      selectedTray.push({
        suite_code: suiteCode,
        guests_allocated: Math.min(2, remainingGuests, SUITE_INFO[suiteCode].max_guests),
      });
      focusedSuiteCode = suiteCode;
      const totalAllocated = selectedTray.reduce((s, i) => s + Number(i.guests_allocated || 1), 0);
      if (removedDraftSuiteNames.size) {
        syncAllocationsToTotalGuests();
      } else if (Number(guestCountInput.value) < totalAllocated) {
        guestCountInput.value = String(totalAllocated);
      }
    } else {
      focusedSuiteCode = suiteCode;
    }
    renderBookingTray();
    fetchOccupiedDatesForTray();
  }

  function removeSuiteFromTray(suiteCode) {
    selectedTray = selectedTray.filter((i) => i.suite_code !== suiteCode);
    if (focusedSuiteCode === suiteCode) {
      focusedSuiteCode = selectedTray[0]?.suite_code || "";
    }
    if (removedDraftSuiteNames.size) {
      syncAllocationsToTotalGuests();
    } else {
      guestCountInput.value = String(Math.max(1, selectedTray.reduce((sum, item) => sum + item.guests_allocated, 0)));
    }
    renderBookingTray();
    fetchOccupiedDatesForTray();
  }

  /* =========================================================
     Occupancy Calendar Picker
     ========================================================= */
  function formatIsoDate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function hasOccupiedBetween(startIso, endIso) {
    const startMs = Date.parse(startIso);
    const endMs = Date.parse(endIso);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return true;
    }
    for (let t = startMs; t < endMs; t += 86400000) {
      const dStr = new Date(t).toISOString().slice(0, 10);
      if (occupiedDateSet.has(dStr)) {
        return true;
      }
    }
    return false;
  }

  function findNextAvailableRange(minStartDaysAhead = 3, stayNights = 2) {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    for (let offset = minStartDaysAhead; offset < 120; offset += 1) {
      const start = new Date(base);
      start.setDate(start.getDate() + offset);
      const end = new Date(start);
      end.setDate(end.getDate() + stayNights);
      const sIso = formatIsoDate(start);
      const eIso = formatIsoDate(end);
      if (!hasOccupiedBetween(sIso, eIso)) {
        return { checkIn: sIso, checkOut: eIso, year: start.getFullYear(), month: start.getMonth() };
      }
    }
    const fallbackStart = new Date(base.getTime() + 86400000 * 3);
    const fallbackEnd = new Date(base.getTime() + 86400000 * 5);
    return {
      checkIn: formatIsoDate(fallbackStart),
      checkOut: formatIsoDate(fallbackEnd),
      year: fallbackStart.getFullYear(),
      month: fallbackStart.getMonth(),
    };
  }

  async function fetchOccupiedDatesForTray() {
    const requestId = ++occupiedRequestId;
    const selectedCodes = selectedTray.map((item) => item.suite_code).join(",");
    const excludeId = Number(bookingIdInput ? bookingIdInput.value : 0);
    const key = `${selectedCodes}:${excludeId}`;
    if (key !== availabilityKey) {
      occupiedDateSet = new Set();
      availabilityState = "loading";
      availabilityKey = key;
    }
    renderOccupancyCalendar();
    if (!selectedCodes) return;

    try {
      await getBookingSession();
      if (requestId !== occupiedRequestId) return;
      const res = await fetch(
        `api.php?action=occupied_dates&suites=${encodeURIComponent(selectedCodes)}&exclude_id=${excludeId}`,
        { headers: { Accept: "application/json" } }
      );
      const data = await res.json();
      if (requestId !== occupiedRequestId) return;
      if (!res.ok || !data.ok || !Array.isArray(data.occupied_dates)) throw new Error("Availability unavailable.");
      occupiedDateSet = new Set(data.occupied_dates);
      availabilityState = "ready";
    } catch {
      if (requestId !== occupiedRequestId) return;
      occupiedDateSet = new Set();
      availabilityState = "error";
    }
    renderOccupancyCalendar();
    updatePricePreview();
  }

  function renderOccupancyCalendar() {
    if (!calDaysGrid || !calMonthLabel) return;
    const hadDayFocus = calDaysGrid.contains(document.activeElement);
    if (!Number.isFinite(calYear) || !Number.isFinite(calMonth)) {
      const now = new Date();
      calYear = now.getFullYear();
      calMonth = now.getMonth();
    }

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    calMonthLabel.textContent = `${monthNames[calMonth]} ${calYear}`;
    const inVal = checkInInput ? checkInInput.value : "";
    const outVal = checkOutInput ? checkOutInput.value : "";

    const activeSuite = SUITE_INFO[focusedSuiteCode] || SUITE_INFO["malecon-terrace"];
    const calFocusNameEl = document.getElementById("cal-focused-suite-name");
    if (calFocusNameEl) {
      if (selectedTray.length > 1) {
        calFocusNameEl.textContent = `${selectedTray.length} selected suites`;
      } else {
        calFocusNameEl.textContent = selectedTray.length ? activeSuite.name : "No suites selected";
      }
    }
    if (calendarFeedback) {
      let message = "";
      if (!selectedTray.length) {
        message = "Select a suite to see its availability.";
      } else if (availabilityState === "loading") {
        message = "Checking availability…";
      } else if (availabilityState === "error") {
        message = "The calendar could not refresh. Availability will be checked when you submit.";
      } else if (inVal && outVal && hasOccupiedBetween(inVal, outVal)) {
        message = "The selected stay includes occupied nights. Choose different dates or suites.";
      }
      calendarFeedback.hidden = !message;
      calendarFeedback.textContent = message;
    }

    const firstOfMonth = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    // Monday-first index (0 = Mon ... 6 = Sun)
    const startWeekday = (firstOfMonth.getDay() + 6) % 7;

    const todayIso = formatIsoDate(new Date());

    if (calCheckinDisplay) calCheckinDisplay.textContent = inVal ? stayDateLabel.format(new Date(inVal)) : "Select date";
    if (calCheckoutDisplay) calCheckoutDisplay.textContent = outVal ? stayDateLabel.format(new Date(outVal)) : "Select date";
    calDatePhaseButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.datePhase === selectingPhase)));
    calInstruction.textContent = selectingPhase === "checkout" ? "Choose a check-out date" : "Choose a check-in date";

    const cells = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push(`<span class="cal-day is-empty" aria-hidden="true"></span>`);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateIso = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const isPast = dateIso < todayIso;
      const isOccupied = occupiedDateSet.has(dateIso);
      const isSelected = dateIso === inVal || dateIso === outVal;
      const isInRange = Boolean(inVal && outVal && dateIso > inVal && dateIso < outVal);

      const classes = ["cal-day"];
      if (isPast) classes.push("is-past");
      if (isOccupied) classes.push("is-occupied");
      if (isSelected) classes.push("is-selected");
      if (isInRange) classes.push("is-in-range");

      const disabledAttr = isPast || !selectedTray.length ? `disabled aria-disabled="true"` : "";
      const states = [
        calendarDateLabel.format(new Date(dateIso)),
        dateIso === inVal ? "Check-in" : "",
        dateIso === outVal ? "Check-out" : "",
        isInRange ? "Within selected stay" : "",
        isOccupied ? "Booked night" : "",
      ].filter(Boolean).join(", ");

      cells.push(
        `<button type="button" class="${classes.join(" ")}" data-cal-date="${dateIso}" aria-label="${escapeHtml(states)}" aria-pressed="${isSelected}" tabindex="-1" ${disabledAttr}>${day}</button>`
      );
    }

    calDaysGrid.innerHTML = cells.join("");
    const enabledDays = [...calDaysGrid.querySelectorAll("button:enabled")];
    const focusDay = enabledDays.find((day) => day.dataset.calDate === calendarFocusDate)
      || enabledDays.find((day) => day.dataset.calDate === inVal)
      || enabledDays[0];
    if (focusDay) {
      focusDay.tabIndex = 0;
      if (hadDayFocus) focusDay.focus({ preventScroll: true });
    }
  }

  function showCalendarSelectionError(message = "") {
    calendarSelectionError.hidden = !message;
    calendarSelectionError.textContent = message;
  }

  function handleCalendarDateClick(dateIso) {
    if (!dateIso || !checkInInput || !checkOutInput) return;
    clearFeedback();
    showCalendarSelectionError();

    const currentIn = checkInInput.value;
    if (selectingPhase === "checkin" || !currentIn) {
      if (occupiedDateSet.has(dateIso)) {
        showCalendarSelectionError("Check-in is unavailable on this date. Choose another night.");
        return;
      }
      checkInInput.value = dateIso;
      // Checkout day is outside the stay, so it can also be another guest's check-in.
      checkOutInput.value = new Date(Date.parse(dateIso) + 86400000).toISOString().slice(0, 10);
      selectingPhase = "checkout";
      renderOccupancyCalendar();
      updatePricePreview();
      return;
    }

    // Selecting check-out date strictly after check-in
    if (dateIso <= currentIn || hasOccupiedBetween(currentIn, dateIso)) {
      showCalendarSelectionError(dateIso <= currentIn ? "Choose a check-out date after check-in."
        : "This stay includes a booked night. Choose an earlier check-out or change check-in.");
      return;
    }

    checkOutInput.value = dateIso;
    selectingPhase = "checkin";
    renderOccupancyCalendar();
    updatePricePreview();
  }

  function setActiveTab(tab) {
    clearFeedback();
    const isBook = tab === "book";
    const changed = crudModal.dataset.activeTab !== tab;
    if (changed) portalVersion += 1;
    crudModal.dataset.activeTab = tab;
    modalTitle.textContent = isBook ? "Book your stay" : "My bookings";
    for (const [button, selected] of [[tabBookBtn, isBook], [tabManageBtn, !isBook]]) {
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }

    viewBookRoom.hidden = !isBook;
    viewBookRoom.classList.toggle("is-active", isBook);
    viewMyBookings.hidden = isBook;
    viewMyBookings.classList.toggle("is-active", !isBook);
    bookingFooter.hidden = !isBook;
    bookingBody.scrollTop = 0;
    if (changed && crudBackdrop.open) emphasizeChange(isBook ? viewBookRoom : viewMyBookings);

    if (isBook) {
      setBookingCancellation();
      renderOccupancyCalendar();
      updateSuitePreview();
    } else {
      loadBookings();
    }
    showBookingNotice();
  }

  function revealBookingControl(control, animate = false) {
    if (!control) return;
    const position = control.getBoundingClientRect();
    const viewport = bookingBody.getBoundingClientRect();
    control.focus({ preventScroll: true });
    if (!animate && position.top >= viewport.top + 6 && position.bottom <= viewport.bottom - 6) return;
    const top = position.top - viewport.top + bookingBody.scrollTop;
    bookingBody.scrollTo({ top: Math.max(0, top - 20), behavior: animate && !reduceMotion.matches ? "smooth" : "instant" });
  }

  function updateSuitePreview() {
    const active = document.activeElement;
    const focusedItem = selectedTray.find((item) => item.suite_code === focusedSuiteCode) || selectedTray[0];
    if (!focusedItem) {
      const hadFocus = suitePreviewContainer.contains(active);
      suitePreviewContainer.innerHTML = '<p class="preview-empty">Choose a suite to see room details.</p>';
      if (hadFocus) formModeTitle.focus({ preventScroll: true });
      return;
    }
    const code = focusedItem.suite_code;
    const info = SUITE_INFO[code];
    const activeAmenities = suitePreviewContainer.contains(active) && active.matches(".preview-amenities summary");
    const activeTitle = suitePreviewContainer.contains(active) && active.matches(".preview-title");
    const oldCard = suitePreviewContainer.querySelector(".suite-preview-card");
    const amenitiesOpen = oldCard?.dataset.suiteCode === code && Boolean(oldCard.querySelector(".preview-amenities[open]"));

    suitePreviewContainer.innerHTML = `
      <article class="suite-preview-card" data-suite-code="${escapeHtml(code)}">
        <div class="preview-photo-frame">
          <img class="preview-photo" src="${escapeHtml(suiteImageUrl(info.photo))}" alt="${escapeHtml(info.name)} interior" width="640" height="400" decoding="async">
        </div>
        <div class="preview-content">
          <div>
            <span class="preview-kicker">${escapeHtml(info.kicker.split("·")[0].trim())}</span>
            <h3 class="preview-title" tabindex="-1">${escapeHtml(info.name)}</h3>
          </div>
          <div class="preview-rate-row">
            <span>Up to ${info.max_guests} guests</span>
            <span class="tabular"><strong>€${info.rate.toFixed(2)}</strong> / night</span>
          </div>
          <p class="preview-desc">${escapeHtml(info.desc)}</p>
          ${info.perks?.length ? `
            <details class="preview-amenities" ${amenitiesOpen ? "open" : ""}>
              <summary>Amenities</summary>
              <ul class="preview-perks">${info.perks.map((perk) => `<li>${escapeHtml(perk)}</li>`).join("")}</ul>
            </details>` : ""}
        </div>
      </article>`;

    if (oldCard && oldCard.dataset.suiteCode !== code && crudBackdrop.open && !viewBookRoom.hidden) {
      emphasizeChange(suitePreviewContainer.querySelector(".suite-preview-card"));
    }
    if (activeAmenities) {
      const replacement = suitePreviewContainer.querySelector(".preview-amenities summary");
      (replacement || suitePreviewContainer.querySelector(".preview-title")).focus({ preventScroll: true });
    } else if (activeTitle) {
      suitePreviewContainer.querySelector(".preview-title")?.focus({ preventScroll: true });
    }
  }

  function setDefaultDates() {
    selectingPhase = "checkin";
    showCalendarSelectionError();
    const cleanRange = findNextAvailableRange(3, 2);
    if (checkInInput) checkInInput.value = cleanRange.checkIn;
    if (checkOutInput) checkOutInput.value = cleanRange.checkOut;
    calYear = cleanRange.year;
    calMonth = cleanRange.month;
    renderBookingTray();
    renderOccupancyCalendar();
    updatePricePreview();
    updateSuitePreview(false);
  }

  function showFeedback(message, isError = false) {
    const region = viewMyBookings.hidden ? feedbackEl : bookingListFeedback;
    if (!region) return;
    delete region.dataset.refreshError;
    region.hidden = false;
    region.textContent = message;
    region.className = `crud-feedback ${isError ? "is-error" : "is-success"}`;
  }

  function clearFeedback() {
    for (const region of [feedbackEl, bookingListFeedback]) {
      if (!region) continue;
      delete region.dataset.refreshError;
      region.hidden = true;
      region.textContent = "";
    }
  }

  function showBookingNotice() {
    if (!bookingNotice || crudModal.hidden) return;
    showFeedback(bookingNotice.message, bookingNotice.isError);
    bookingNotice = undefined;
  }

  function reportBookingResult(message, isError = false) {
    bookingNotice = { message, isError };
    if (crudBackdrop.open) showBookingNotice();
  }

  function updatePricePreview() {
    if (!checkInInput || !checkOutInput) return;
    const inTime = Date.parse(checkInInput.value);
    const outTime = Date.parse(checkOutInput.value);

    let nights = 1;
    let validDates = true;

    if (!Number.isFinite(inTime) || !Number.isFinite(outTime) || outTime <= inTime) {
      validDates = false;
      nights = 1;
    } else {
      nights = Math.max(1, Math.round((outTime - inTime) / 86400000));
    }

    let grandTotal = 0;
    const lines = [];

    selectedTray.forEach((item) => {
      const info = SUITE_INFO[item.suite_code] || SUITE_INFO["malecon-terrace"];
      const baseSub = nights * info.rate;
      grandTotal += baseSub;
      lines.push(`
        <div class="billing-line">
          <span>${escapeHtml(info.name)} (${nights} night${nights === 1 ? "" : "s"} × €${info.rate.toFixed(2)})</span>
          <span class="tabular">€${baseSub.toFixed(2)}</span>
        </div>
      `);

      const alloc = Number(item.guests_allocated || 1);
      const extraG = Math.max(0, alloc - info.max_guests);
      if (extraG > 0) {
        const extraFee = extraG * 35.00 * nights;
        grandTotal += extraFee;
        lines.push(`
          <div class="billing-line">
            <span>${escapeHtml(info.name)} extra bedding (${extraG} × ${nights} nights × €35.00)</span>
            <span class="tabular">€${extraFee.toFixed(2)}</span>
          </div>
        `);
      }
    });

    if (billingItemsList) {
      billingItemsList.innerHTML = lines.join("");
    }
    if (billingTotalSum) {
      billingTotalSum.textContent = `€${grandTotal.toFixed(2)}`;
    }
    const suiteCount = selectedTray.length;
    const guestTotal = selectedTray.reduce((sum, item) => sum + Number(item.guests_allocated || 1), 0);
    bookingFooterStay.hidden = !suiteCount || !validDates;
    bookingFooterStay.textContent = bookingFooterStay.hidden ? "" :
      `${suiteCount} ${suiteCount === 1 ? "suite" : "suites"} · ${nights} ${nights === 1 ? "night" : "nights"} · ${guestTotal} ${guestTotal === 1 ? "guest" : "guests"}`;

    if (!validDates && checkOutInput.value) {
      showFeedback("Check-out date must be at least one day after check-in.", true);
    }
  }

  function applySuitesData(suites) {
    if (!Array.isArray(suites)) return;

    const container = suiteCards;
    const nextSuiteCodes = new Set();

    suites.forEach((s) => {
      const code = s?.suite_code;
      if (typeof code !== "string" || !code) return;
      nextSuiteCodes.add(code);

      const newRate = Number(s.nightly_rate);
      const newAvail = s.is_available !== undefined ? Number(s.is_available) === 1 : true;
      const newMax = s.max_guests ? Number(s.max_guests) : 4;
      const newKicker = s.kicker || `Havana Wing · €${Math.round(newRate)}/nt`;
      const newName = s.name || code;
      const newDesc = s.description || "Restored colonial residence in Old Havana.";
      const galleryArr = Array.isArray(s.gallery_list) && s.gallery_list.length
        ? s.gallery_list
        : (typeof s.gallery_json === "string" && s.gallery_json ? (() => { try { return JSON.parse(s.gallery_json); } catch { return []; } })() : []);
      const amenitiesArr = Array.isArray(s.amenities_list) && s.amenities_list.length
        ? s.amenities_list
        : String(s.amenities || "").split(",").map((p) => p.trim()).filter(Boolean);

      if (!SUITE_INFO[code]) {
        SUITE_INFO[code] = {
          name: newName,
          kicker: newKicker,
          rate: newRate,
          max_guests: newMax,
          capacity: `Max ${newMax} Guests`,
          dimensions: amenitiesArr[0] || "Colonial Residence",
          photo: galleryArr[0] || "assets/suites/malecon_terrace.jpg",
          desc: newDesc,
          pin: s.pin_icon_url || "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
          perks: amenitiesArr.length ? amenitiesArr : ["Candlelit Colonial Terrace", "Artisan Cuban Breakfast"],
          is_available: newAvail,
        };
      } else {
        SUITE_INFO[code].rate = newRate;
        SUITE_INFO[code].kicker = newKicker;
        SUITE_INFO[code].name = newName;
        SUITE_INFO[code].desc = newDesc;
        SUITE_INFO[code].max_guests = newMax;
        SUITE_INFO[code].capacity = `Max ${newMax} Guests`;
        if (galleryArr[0] && !suitesWithLocalPhotos.has(code)) SUITE_INFO[code].photo = galleryArr[0];
        if (amenitiesArr.length) SUITE_INFO[code].perks = amenitiesArr;
        SUITE_INFO[code].is_available = newAvail;
      }

      // Dynamically create front-page showcase card if a new suite was added by Admin
      if (container && !container.querySelector(`.suite-hover-card[data-suite-code="${CSS.escape(code)}"]`)) {
        const card = document.createElement("li");
        card.className = "suite-hover-card";
        card.dataset.suiteCode = code;
        card.innerHTML = `
          <div class="suite-hover-media"><img alt="" width="840" height="480" loading="lazy" decoding="async"></div>
          <div class="suite-hover-content">
            <h3 class="suite-hover-title"></h3>
            <div class="suite-hover-meta"><span class="suite-hover-subtitle"></span><span class="suite-hover-guests"></span></div>
            <p class="suite-hover-desc"></p>
            <div class="suite-hover-footer">
              <span class="suite-hover-rate"></span>
              <button type="button" class="suite-hover-btn">Reserve suite</button>
            </div>
          </div>`;
        container.appendChild(card);
      }
    });

    liveSuiteCodes = nextSuiteCodes;
    const gallerySummary = liveSuiteCodes.size ? suiteGalleryIntro : "There are no suites to reserve right now.";
    if (suiteGallerySummary.textContent !== gallerySummary) suiteGallerySummary.textContent = gallerySummary;

    const cards = suiteCards.querySelectorAll(".suite-hover-card");
    cards.forEach((card) => {
      const code = card.dataset.suiteCode;
      if (!liveSuiteCodes.has(code)) {
        if (card.contains(portalOpener)) portalOpener = suiteGalleryTitle;
        const hadFocus = card.contains(document.activeElement);
        card.remove();
        if (hadFocus) suiteGalleryTitle.focus({ preventScroll: true });
        return;
      }
      const info = SUITE_INFO[code];

      const image = card.querySelector(".suite-hover-media img");
      const photo = suiteImageUrl(info.photo);
      if (image.src !== photo) image.src = photo;
      const rate = card.querySelector(".suite-hover-rate");
      if (rate) {
        const rateText = Number.isInteger(info.rate) ? info.rate : info.rate.toFixed(2);
        rate.innerHTML = `€${rateText} <small>/ night</small>`;
      }

      const guests = card.querySelector(".suite-hover-guests");
      if (guests) guests.textContent = `Up to ${info.max_guests} guests`;
      const name = card.querySelector(".suite-hover-title");
      if (name) name.textContent = info.name;
      const wing = card.querySelector(".suite-hover-subtitle");
      if (wing) wing.textContent = info.kicker.split("·")[0].trim();
      const description = card.querySelector(".suite-hover-desc");
      if (description) description.textContent = info.desc;

      const available = isSuiteBookable(code);
      card.classList.toggle("is-maintenance", !available);
      const button = card.querySelector(".suite-hover-btn");
      if (button) {
        button.disabled = !available;
        button.textContent = available ? "Reserve suite" : "Under maintenance";
        button.setAttribute("aria-label", available ? `Reserve suite: ${info.name}` : `Under maintenance: ${info.name}`);
      }
    });

    const replaceInitialDefault = !catalogLoaded && portalVersion === 0 && !isSuiteBookable(focusedSuiteCode);
    if (replaceInitialDefault) selectDefaultSuite("malecon-terrace");
    const draftChanged = reconcileDraftSuites();
    catalogLoaded = true;
    renderBookingTray();
    if (replaceInitialDefault || draftChanged) fetchOccupiedDatesForTray();
  }

  function populateReceiptCard(bookingObj, emailBannerText = "") {
    if (!bookingObj) return;
    const refCode = bookingObj.booking_ref || "";
    const nights = Number(bookingObj.total_nights || bookingObj.nights || 1);
    const guests = Number(bookingObj.total_guests || bookingObj.guests || 2);
    const items = Array.isArray(bookingObj.items) && bookingObj.items.length
      ? bookingObj.items
      : [{
          suite_code: bookingObj.suite_code,
          suite_name: SUITE_INFO[bookingObj.suite_code]?.name || bookingObj.suite_name || bookingObj.suite_code || "Heritage Suite",
          guests_allocated: guests,
          nightly_rate: bookingObj.nightly_rate || null,
          subtotal: bookingObj.total_price,
        }];

    const total = Number(bookingObj.total_price || items.reduce((s, i) => s + Number(i.subtotal || 0), 0)).toFixed(2);

    if (receiptRefCode) receiptRefCode.textContent = refCode;
    if (receiptMsg) {
      receiptMsg.textContent = bookingObj.status
        ? `Booking status · ${bookingObj.status}` : "Keep your reference for check-in.";
    }
    if (receiptEmailBanner) {
      receiptEmailBanner.textContent =
        emailBannerText || "You can print or save this reservation record.";
    }

    if (receiptDetails) {
      const rowsHtml = items
        .map((it) => {
          const sName = it.suite_name || SUITE_INFO[it.suite_code]?.name || it.suite_code;
          const rate = it.nightly_rate == null ? "—" : `€${Number(it.nightly_rate).toFixed(2)}`;
          const sub = Number(it.subtotal ?? Number(it.nightly_rate || 0) * nights).toFixed(2);
          const bedding = Number(it.extra_bedding_fee ?? it.extra_fee ?? 0);
          return `
            <tr>
              <th scope="row">${escapeHtml(sName)}</th>
              <td class="num">${Number(it.guests_allocated || 1)}</td>
              <td class="num">${rate}</td>
              <td class="num"><strong>€${sub}</strong>${bedding > 0 ? `<br><small>Includes €${bedding.toFixed(2)} extra bedding</small>` : ""}</td>
            </tr>
          `;
        })
        .join("");

      receiptDetails.innerHTML = `
        <dl class="receipt-stay-details">
          <div><dt>Guest</dt><dd>${escapeHtml(bookingObj.guest_name)}</dd><dd>${escapeHtml(bookingObj.guest_email)}</dd>${bookingObj.guest_phone ? `<dd>${escapeHtml(bookingObj.guest_phone)}</dd>` : ""}</div>
          <div><dt>Stay dates</dt><dd>${escapeHtml(stayDateLabel.format(new Date(bookingObj.check_in)))} – ${escapeHtml(stayDateLabel.format(new Date(bookingObj.check_out)))}</dd><dd>${nights} night${nights === 1 ? "" : "s"} · ${guests} guest${guests === 1 ? "" : "s"}</dd></div>
        </dl>
        <table class="receipt-folio-table">
          <caption>Suite charges</caption>
          <thead>
            <tr>
              <th scope="col">Suite</th>
              <th scope="col" class="num">Guests</th>
              <th scope="col" class="num">Per night</th>
              <th scope="col" class="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="3"><strong>Reservation total</strong></td>
              <td class="num"><strong>€${total}</strong></td>
            </tr>
          </tfoot>
        </table>
      `;
    }
  }

  function resetFormToCreate(preselectedSuite = "") {
    portalVersion += 1;
    removedDraftSuiteNames.clear();
    bookingIdInput.value = "";
    formModeTitle.textContent = "Choose your suites";
    submitBtn.textContent = "Confirm reservation";
    cancelEditBtn.hidden = true;
    guestNameInput.value = "";
    guestPhoneInput.value = "";
    guestEmailInput.value = "";
    guestNotesInput.value = "";
    selectDefaultSuite(preselectedSuite || "malecon-terrace");
    setDefaultDates();
    fetchOccupiedDatesForTray();
  }

  function showBookingPanel(tab) {
    receiptCard.classList.remove("is-visible");
    receiptCard.hidden = true;
    crudModal.hidden = false;
    crudBackdrop.setAttribute("aria-labelledby", modalTitle.id);
    setActiveTab(tab);
  }

  function openBookingModal(suiteCode = "", defaultTab = "book", opener = document.activeElement) {
    if (isSuiteBookable(suiteCode)) {
      if (removedDraftSuiteNames.size) {
        addSuiteToTray(suiteCode);
      } else {
        suiteAlternatives.open = false;
        if (bookingIdInput.value) resetFormToCreate(suiteCode);
        else selectDefaultSuite(suiteCode);
      }
    }
    showBookingPanel(defaultTab);
    if (!crudBackdrop.open) {
      suitePreviewDisclosure.open = !inlineSuitePreview.matches;
      portalOpener = opener;
      portalVersion += 1;
      crudBackdrop.showModal();
      document.body.classList.add("booking-dialog-open");
    }
    modalTitle.focus({ preventScroll: true });
    renderBookingTray();
    fetchOccupiedDatesForTray();
    if (defaultTab === "book") loadBookings();
  }

  function closeBookingModal() {
    if (!crudBackdrop.open) return;
    portalVersion += 1;
    crudBackdrop.close();
    document.body.classList.remove("booking-dialog-open");
    if (portalOpener?.isConnected && !portalOpener.disabled && !portalOpener.closest("[inert]")) {
      portalOpener.focus({ preventScroll: true });
    }
    if (document.activeElement !== portalOpener) {
      const fallback = suiteScene.contains(portalOpener) ? suiteGalleryTitle : openHeaderBtn;
      fallback?.focus({ preventScroll: true });
    }
  }

  function showBookingReceipt(booking, emailNote) {
    populateReceiptCard(booking, emailNote);
    receiptTitle.textContent = booking.status ? "Reservation receipt" : "Reservation confirmed";
    receiptCard.hidden = false;
    receiptCard.scrollTop = 0;
    receiptCopyStatus.textContent = "";
    receiptCard.classList.add("is-visible");
    emphasizeChange(receiptCard);
    crudBackdrop.setAttribute("aria-labelledby", receiptTitle.id);
    crudModal.hidden = true;
    receiptTitle.focus({ preventScroll: true });
  }

  function emphasizeChange(element) {
    if (reduceMotion.matches || element.hasAttribute("data-motion-enter")) return;
    element.setAttribute("data-motion-enter", "");
    const clear = (event) => {
      if (event.target !== element || event.animationName !== "noche-arrive") return;
      element.removeAttribute("data-motion-enter");
      element.removeEventListener("animationend", clear);
      element.removeEventListener("animationcancel", clear);
    };
    element.addEventListener("animationend", clear);
    element.addEventListener("animationcancel", clear);
  }

  function setBookingFilter(status) {
    activeBookingStatus = status;
    document.querySelectorAll(".booking-filter-pills [data-filter]").forEach((button) => {
      const selected = button.dataset.filter === status;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function resetBookingFilters() {
    searchInput.value = "";
    setBookingFilter("All");
  }

  function setBookingCancellation(id = null) {
    pendingCancellationId = id;
    bookingListEl.querySelectorAll("[data-booking-id]").forEach((card) => {
      const confirmation = card.querySelector(".crud-card-confirm");
      if (!confirmation) return;
      const expanded = Number(card.dataset.bookingId) === id;
      card.querySelector("[data-delete-id]").setAttribute("aria-expanded", String(expanded));
      confirmation.hidden = !expanded;
    });
  }

  function showBookingsPlaceholder(kind, detail = "") {
    const messages = {
      empty: ["No bookings yet", "Stays booked in this browser appear here. Contact the front desk for other reservations."],
      filtered: ["No matching bookings", "Try a different search or clear the status filter."],
      failed: ["Bookings couldn’t load", "Try again to refresh your reservations."],
    };
    const [title, description] = messages[kind];
    emptyStateEl.dataset.bookingState = kind;
    emptyStateEl.querySelector("#empty-title").textContent = title;
    emptyStateEl.querySelector("#empty-desc").textContent = detail || description;
    emptyBookBtn.hidden = kind !== "empty";
    clearBookingFiltersBtn.hidden = kind !== "filtered";
    retryBookingsBtn.hidden = kind !== "failed";
    const wasHidden = emptyStateEl.hidden;
    emptyStateEl.hidden = false;
    if (wasHidden && !viewMyBookings.hidden && !crudModal.hidden) emphasizeChange(emptyStateEl);
  }

  function bookingCardMarkup(item) {
    const id = Number(item.id);
    const canManage = item.status === "Confirmed" || item.status === "Pending";
    const pending = pendingCancellationId === id;
    const cancelling = cancellingBookingId === id;
    const total = Number(item.total_price).toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const suites = Array.isArray(item.items) ? item.items : [];
    const info = SUITE_INFO[item.suite_code];
    const names = suites.map((suite) => suite.suite_name || SUITE_INFO[suite.suite_code]?.name).filter(Boolean);
    const title = names.length ? names.join(" + ") : item.suite_name || info?.name || "Suite reservation";
    const nights = Number(item.total_nights || item.nights);
    const guests = Number(item.total_guests || item.guests);
    const reference = escapeHtml(item.booking_ref || "");
    const payStatus = escapeHtml(item.payment_status || "Unpaid");
    const paidNum = Number(item.amount_paid || 0);
    const balNum = Number(item.balance_due ?? item.total_price ?? 0);
    const payLine = paidNum > 0
      ? `€${paidNum.toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} paid · €${balNum.toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} due`
      : "Pay at property or desk";
    const dateText = (date) => date ? escapeHtml(stayDateLabel.format(new Date(date))) : "";
    const photo = suiteImageUrl(info?.photo || SUITE_INFO["malecon-terrace"].photo);

    return `
      <article class="crud-card" data-booking-id="${id}" data-booking-ref="${reference}">
        <div class="crud-card-icon-col"><img src="${escapeHtml(photo)}" alt="" width="200" height="250" loading="lazy" decoding="async"></div>
        <div class="crud-card-main">
          <div class="crud-card-head">
            <span class="crud-status-tag" data-status="${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
            <span class="crud-pay-tag" data-pay-status="${payStatus}">${payStatus}</span>
            <span class="crud-ref-badge tabular">${reference}</span>
          </div>
          <h3 class="crud-guest-name">${escapeHtml(title)}</h3>
          <p class="crud-card-suite-meta">${escapeHtml(item.guest_name)} · ${nights} ${nights === 1 ? "night" : "nights"} · ${guests} ${guests === 1 ? "guest" : "guests"}</p>
          <dl class="crud-card-timeline">
            <div><dt>Check-in</dt><dd><time datetime="${escapeHtml(item.check_in)}">${dateText(item.check_in)}</time></dd></div>
            <div><dt>Check-out</dt><dd><time datetime="${escapeHtml(item.check_out)}">${dateText(item.check_out)}</time></dd></div>
            <div><dt>Stay total</dt><dd class="timeline-total">€${total}</dd></div>
            <div><dt>Folio balance</dt><dd class="tabular">${escapeHtml(payLine)}</dd></div>
          </dl>
          ${item.special_requests ? `<p class="crud-card-request">${escapeHtml(item.special_requests)}</p>` : ""}
        </div>
        <div class="crud-card-actions">
          <button class="crud-btn-print" type="button" data-print-id="${id}">View receipt</button>
          ${canManage ? `<button class="crud-btn-edit" type="button" data-edit-id="${id}">Edit booking</button>
          <button class="crud-btn-delete" type="button" data-delete-id="${id}" aria-controls="cancel-booking-${id}" aria-expanded="${pending}">Cancel booking</button>` : ""}
        </div>
        ${canManage ? `<div class="crud-card-confirm" id="cancel-booking-${id}" ${pending ? "" : "hidden"}>
          <p role="status">${cancelling ? "Cancelling your reservation…" : "Cancel this reservation? The suite will be released for these dates."}</p>
          <button class="crud-btn-edit" type="button" data-keep-booking aria-disabled="${cancelling}">Keep booking</button>
          <button class="crud-btn-delete" type="button" data-confirm-delete-id="${id}" aria-disabled="${cancelling}">Confirm cancellation</button>
        </div>` : ""}
      </article>`;
  }

  function renderBookingList(bookings, stats) {
    cachedBookings = Array.isArray(bookings) ? bookings : [];
    lastBookingStats = stats;
    const totalCount = Number(stats?.total_count || 0);
    const counts = {
      "pill-count-all": totalCount,
      "pill-count-confirmed": Number(stats?.confirmed_count || 0),
      "pill-count-checkedin": Number(stats?.checked_in_count || 0),
      "pill-count-pending": Number(stats?.pending_count || 0),
    };
    for (const [id, count] of Object.entries(counts)) {
      document.getElementById(id).textContent = String(count);
    }

    const visibleCount = cachedBookings.length;
    const summary = visibleCount === totalCount
      ? `${totalCount} ${totalCount === 1 ? "booking" : "bookings"}`
      : `${visibleCount} of ${totalCount} bookings`;
    if (statsEl.textContent !== summary) statsEl.textContent = summary;
    bookingLoadingEl.hidden = true;

    const focused = document.activeElement;
    const focusedCard = bookingListEl.contains(focused) ? focused.closest("[data-booking-id]") : null;
    if (!visibleCount) {
      bookingListEl.hidden = true;
      bookingListEl.replaceChildren();
      renderedBookingMarkup = "";
      pendingCancellationId = null;
      showBookingsPlaceholder(totalCount ? "filtered" : "empty");
      if (focusedCard) revealBookingControl(totalCount ? clearBookingFiltersBtn : emptyBookBtn);
      return;
    }

    const nextMarkup = cachedBookings.map(bookingCardMarkup).join("");
    const wasHidden = bookingListEl.hidden;
    emptyStateEl.hidden = true;
    bookingListEl.hidden = false;
    if (nextMarkup === renderedBookingMarkup) {
      if (wasHidden && !viewMyBookings.hidden && !crudModal.hidden) emphasizeChange(bookingListEl);
      return;
    }
    bookingListEl.innerHTML = nextMarkup;
    renderedBookingMarkup = nextMarkup;

    if (focusedCard) {
      const replacement = bookingListEl.querySelector(`[data-booking-id="${CSS.escape(focusedCard.dataset.bookingId)}"]`);
      const action = ["data-print-id", "data-edit-id", "data-delete-id", "data-keep-booking", "data-confirm-delete-id"]
        .find((name) => focused.hasAttribute(name));
      const target = action ? replacement?.querySelector(`button[${action}]:not(:disabled)`) : null;
      revealBookingControl(target && !target.closest("[hidden]") ? target : searchInput);
    }
    if (!viewMyBookings.hidden && !crudModal.hidden) emphasizeChange(bookingListEl);
  }

  async function loadBookings(savedMessage = "") {
    window.clearTimeout(bookingSearchTimer);
    const requestId = ++bookingListRequestId;
    const query = new URLSearchParams({ search: searchInput.value.trim(), status: activeBookingStatus }).toString();
    const switchingQuery = query !== renderedBookingQuery;
    if (!viewMyBookings.hidden && !crudModal.hidden && switchingQuery) {
      bookingLoadingEl.hidden = false;
      bookingListEl.hidden = true;
      emptyStateEl.hidden = true;
      statsEl.textContent = "Loading bookings…";
    }
    bookingListEl.setAttribute("aria-busy", "true");

    try {
      await getBookingSession();
      if (requestId !== bookingListRequestId) return;
      const response = await fetch(`api.php?action=list&${query}`, { headers: { Accept: "application/json" } });
      const data = await response.json();
      if (requestId !== bookingListRequestId) return;
      if (!response.ok || !data.ok) throw new Error(data.error || "Unable to fetch bookings.");
      applySuitesData(data.suites);

      if (bookingListFeedback.dataset.refreshError === "true") {
        bookingListFeedback.hidden = true;
        delete bookingListFeedback.dataset.refreshError;
      }
      renderedBookingQuery = query;
      renderBookingList(data.bookings, data.stats);
    } catch (error) {
      if (requestId !== bookingListRequestId) return;
      if (!viewMyBookings.hidden && !crudModal.hidden) {
        if (switchingQuery || bookingListEl.hidden) {
          bookingListEl.hidden = true;
          statsEl.textContent = "Bookings unavailable";
          showBookingsPlaceholder("failed", savedMessage
            ? `${savedMessage} Try again to refresh your bookings.`
            : error.message);
        } else if (bookingListFeedback.hidden || bookingListFeedback.dataset.refreshError === "true") {
          bookingListFeedback.dataset.refreshError = "true";
          bookingListFeedback.textContent = savedMessage
            ? `${savedMessage} My bookings could not refresh.`
            : error.message;
          bookingListFeedback.className = "crud-feedback is-error";
          bookingListFeedback.hidden = false;
        }
      }
    } finally {
      if (requestId === bookingListRequestId) {
        bookingLoadingEl.hidden = true;
        bookingListEl.removeAttribute("aria-busy");
      }
    }
  }

  function startEditBooking(id) {
    const record = cachedBookings.find((b) => Number(b.id) === Number(id));
    if (!record) return;
    portalVersion += 1;
    removedDraftSuiteNames.clear();
    showBookingPanel("book");

    bookingIdInput.value = String(record.id);
    formModeTitle.textContent = `Edit reservation ${record.booking_ref || `#${record.id}`}`;
    submitBtn.textContent = "Save changes";
    cancelEditBtn.hidden = false;

    guestNameInput.value = record.guest_name || "";
    if (guestPhoneInput) guestPhoneInput.value = record.guest_phone || "";
    guestEmailInput.value = record.guest_email || "";

    if (Array.isArray(record.items) && record.items.length > 0) {
      selectedTray = record.items.map((it) => ({
        suite_code: it.suite_code,
        guests_allocated: Number(it.guests_allocated || 1),
      }));
    } else {
      selectedTray = [{ suite_code: record.suite_code || "malecon-terrace", guests_allocated: Number(record.guests || 2) }];
    }

    if (selectedTray[0]) {
      focusedSuiteCode = selectedTray[0].suite_code;
    }

    checkInInput.value = record.check_in;
    checkOutInput.value = record.check_out;
    const inParts = (record.check_in || "").split("-").map(Number);
    if (inParts.length === 3) {
      calYear = inParts[0];
      calMonth = inParts[1] - 1;
    }

    guestCountInput.value = String(record.total_guests || record.guests || 2);
    guestNotesInput.value = record.special_requests || "";

    reconcileDraftSuites();
    renderBookingTray();
    fetchOccupiedDatesForTray();
    formModeTitle.focus();
  }

  function openFolioReceiptForBooking(id) {
    const record = cachedBookings.find((b) => Number(b.id) === Number(id));
    if (!record) return;
    showBookingReceipt(record);
  }

  function notifyBookingChange() {
    try {
      localStorage.setItem("nocheviva_reservations_updated", String(Date.now()));
    } catch {
      // The current tab still refreshes when storage is unavailable.
    }
  }

  function updateCancellationControls(id, cancelling) {
    const confirmation = document.getElementById(`cancel-booking-${id}`);
    if (!confirmation) return;
    confirmation.querySelector("[role=status]").textContent = cancelling
      ? "Cancelling your reservation…"
      : "Cancel this reservation? The suite will be released for these dates.";
    confirmation.querySelectorAll("button").forEach((control) => {
      control.setAttribute("aria-disabled", String(cancelling));
    });
  }

  async function handleDeleteBooking(id) {
    if (pendingCancellationId !== id || cancellingBookingId !== null) return;
    clearFeedback();
    cancellingBookingId = id;
    updateCancellationControls(id, true);

    try {
      const response = await postBookingChange("delete", { id: Number(id) });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Failed to cancel reservation.");
      }
      if (Number(bookingIdInput.value) === Number(id)) {
        resetFormToCreate();
      }
      notifyBookingChange();
      const visible = !viewMyBookings.hidden && !crudModal.hidden && crudBackdrop.open;
      const restoreListFocus = visible && bookingListEl.contains(document.activeElement);
      setBookingCancellation();
      if (restoreListFocus) {
        bookingBody.scrollTop = 0;
        searchInput.focus({ preventScroll: true });
      }
      const updatedBookings = cachedBookings.filter((item) => Number(item.id) !== id);
      const updatedStats = { ...lastBookingStats };
      const deletedBooking = cachedBookings.find((item) => Number(item.id) === id);
      if (deletedBooking) {
        const statusCount = deletedBooking.status === "Pending" ? "pending_count" : "confirmed_count";
        updatedStats.total_count = Math.max(0, Number(updatedStats.total_count || 0) - 1);
        updatedStats[statusCount] = Math.max(0, Number(updatedStats[statusCount] || 0) - 1);
      }
      renderBookingList(updatedBookings, data.stats || updatedStats);
      reportBookingResult("Your reservation was cancelled.");
      loadBookings("Your reservation was cancelled.");
      fetchOccupiedDatesForTray();
    } catch (err) {
      reportBookingResult(err.message || "Unable to cancel your booking. Try again.", true);
    } finally {
      cancellingBookingId = null;
      updateCancellationControls(id, false);
    }
  }

  function readBookingDraft() {
    const id = Number(bookingIdInput.value) || undefined;
    const totalGuests = Number(guestCountInput.value || 1);
    return {
      id,
      guest_name: guestNameInput.value.trim(),
      guest_phone: guestPhoneInput.value.trim(),
      guest_email: guestEmailInput.value.trim(),
      suite_code: selectedTray[0]?.suite_code || "",
      items: selectedTray.map((item) => ({
        suite_code: item.suite_code,
        guests_allocated: Number(item.guests_allocated || 1),
      })),
      check_in: checkInInput.value,
      check_out: checkOutInput.value,
      guests: totalGuests,
      total_guests: totalGuests,
      special_requests: guestNotesInput.value.trim(),
    };
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    if (submitBtn.disabled) return;
    clearFeedback();

    if (removedDraftSuiteNames.size) {
      showFeedback("Review your updated suite selection before saving.", true);
      revealBookingControl(confirmSuiteSelectionBtn.hidden || confirmSuiteSelectionBtn.disabled ? formModeTitle : confirmSuiteSelectionBtn);
      return;
    }

    if (!selectedTray.length || selectedTray.some((item) => !isSuiteBookable(item.suite_code))) {
      showFeedback("Select an available suite before booking.", true);
      revealBookingControl(formModeTitle);
      return;
    }

    const inTime = Date.parse(checkInInput.value);
    const outTime = Date.parse(checkOutInput.value);
    if (!Number.isFinite(inTime) || !Number.isFinite(outTime) || outTime <= inTime) {
      showFeedback("Check-out date must be strictly after check-in date.", true);
      revealBookingControl(document.getElementById("stay-dates-title"));
      return;
    }

    if (hasOccupiedBetween(checkInInput.value, checkOutInput.value)) {
      showFeedback("Selected dates include occupied nights for one or more chosen suites. Please pick available dates.", true);
      revealBookingControl(document.getElementById("stay-dates-title"));
      return;
    }

    const totalGuests = Number(guestCountInput.value || 1);
    const combinedMax = getCombinedMaxGuests();
    const maxAllowedGuests = Math.min(25, combinedMax + selectedTray.length * 10);
    if (!Number.isInteger(totalGuests) || totalGuests < selectedTray.length || totalGuests > maxAllowedGuests) {
      showFeedback(`Enter between ${selectedTray.length} and ${maxAllowedGuests} guests for the selected suites.`, true);
      revealBookingControl(guestCountInput);
      return;
    }

    const payload = readBookingDraft();
    const action = payload.id ? "update" : "create";

    if (!bookingForm.reportValidity()) return;
    const submittedVersion = portalVersion;
    const submitLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving…";
    try {
      const response = await postBookingChange(action, payload);
      const data = await response.json();
      if (!response.ok || !data.ok) {
        if (response.status === 422 && data.error === "One or more selected heritage suites do not exist.") {
          await loadBookings();
          if (payload.items.some(({ suite_code }) => !liveSuiteCodes.has(suite_code))) {
            if (crudBackdrop.open && !viewBookRoom.hidden && !crudModal.hidden && submittedVersion === portalVersion) {
              revealBookingControl(formModeTitle);
            }
            return;
          }
        }
        throw new Error(data.error || "Could not confirm booking.");
      }

      const refCode = data.booking_ref;
      notifyBookingChange();
      loadBookings("Your reservation was saved.");
      fetchOccupiedDatesForTray();
      const sameDraft = JSON.stringify(payload) === JSON.stringify(readBookingDraft());
      if (!crudBackdrop.open || submittedVersion !== portalVersion || !sameDraft) {
        if (sameDraft) resetFormToCreate(payload.suite_code);
        reportBookingResult(`Reservation ${refCode} was saved. You can find it in My bookings.`);
        return;
      }
      submitBtn.textContent = submitLabel;

      if (action === "create") {
        const nights = Math.max(1, Math.round((outTime - inTime) / 86400000));
        const createdBookingObj = {
          booking_ref: refCode,
          suite_code: payload.suite_code,
          guest_name: payload.guest_name,
          guest_email: payload.guest_email,
          guest_phone: payload.guest_phone,
          check_in: payload.check_in,
          check_out: payload.check_out,
          total_nights: nights,
          total_guests: totalGuests,
          total_price: data.created_total,
          items: data.created_items,
        };
        const emailNote = data.email_dispatch?.dispatched
          ? `Confirmation email accepted for delivery to ${data.email_dispatch.recipient}.`
          : "Email confirmation could not be sent. You can print this receipt.";

        resetFormToCreate(payload.suite_code);
        showBookingReceipt(createdBookingObj, emailNote);
      } else {
        resetFormToCreate(payload.suite_code);
        showFeedback("Your stay changes have been saved.");
      }
    } catch (err) {
      reportBookingResult(err.message || "Please check your reservation details.", true);
    } finally {
      if (submitBtn.textContent === "Saving…") submitBtn.textContent = submitLabel;
      submitBtn.disabled = false;
      renderSuiteSelectionFeedback();
    }
  }

  function initBookingCRUD() {
    suiteSelectionFeedback.id = "suite-selection-feedback";
    suiteSelectionFeedback.className = "crud-feedback is-error";
    suiteSelectionFeedback.setAttribute("role", "status");
    confirmSuiteSelectionBtn.type = "button";
    confirmSuiteSelectionBtn.className = "crud-btn-edit";
    confirmSuiteSelectionBtn.setAttribute("aria-describedby", suiteSelectionFeedback.id);
    confirmSuiteSelectionBtn.textContent = "Confirm revised suite selection";
    confirmSuiteSelectionBtn.addEventListener("click", () => {
      removedDraftSuiteNames.clear();
      syncAllocationsToTotalGuests();
      clearFeedback();
      renderBookingTray();
      submitBtn.focus({ preventScroll: true });
    });
    suiteSelectionGrid.prepend(suiteSelectionFeedback);
    suiteSelectionGrid.append(confirmSuiteSelectionBtn);
    billingBreakdown.open = window.matchMedia("(min-width: 761px)").matches;
    inlineSuitePreview.addEventListener("change", ({ matches }) => {
      if (!matches || document.activeElement === suitePreviewDisclosure.firstElementChild) {
        suitePreviewDisclosure.open = true;
        if (!matches && document.activeElement === suitePreviewDisclosure.firstElementChild) {
          (suitePreviewContainer.querySelector(".preview-title") || formModeTitle).focus({ preventScroll: true });
        }
      } else if (!suitePreviewDisclosure.contains(document.activeElement)) {
        suitePreviewDisclosure.open = false;
      }
    });
    setDefaultDates();
    renderBookingTray();
    loadBookings().then(() => fetchOccupiedDatesForTray());

    suiteCards.addEventListener("click", (event) => {
      const button = event.target.closest(".suite-hover-btn");
      if (!button || button.disabled) return;
      const code = button.closest("[data-suite-code]").dataset.suiteCode;
      if (isSuiteBookable(code)) openBookingModal(code, "book", button);
    });
    openHeaderBtn?.addEventListener("click", (event) => openBookingModal("", "book", event.currentTarget));
    openPanelBtn?.addEventListener("click", (event) => openBookingModal("", "book", event.currentTarget));
    closeCrudBtn?.addEventListener("click", closeBookingModal);
    receiptCloseBtn?.addEventListener("click", closeBookingModal);
    crudBackdrop.addEventListener("cancel", (event) => {
      event.preventDefault();
      if (pendingCancellationId !== null && pendingCancellationId !== cancellingBookingId && !viewMyBookings.hidden && !crudModal.hidden) {
        const toggle = bookingListEl.querySelector(`[data-delete-id="${pendingCancellationId}"]`);
        setBookingCancellation();
        toggle?.focus();
        return;
      }
      closeBookingModal();
    });
    let backdropPress = false;
    crudBackdrop.addEventListener("pointerdown", (event) => {
      backdropPress = event.target === crudBackdrop;
    });
    crudBackdrop.addEventListener("click", (event) => {
      if (backdropPress && event.target === crudBackdrop) closeBookingModal();
      backdropPress = false;
    });

    const bookingTabs = [tabBookBtn, tabManageBtn];
    bookingTabs.forEach((button, index) => {
      button.addEventListener("click", () => setActiveTab(index === 0 ? "book" : "manage"));
      button.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const target = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
        setActiveTab(target === 0 ? "book" : "manage");
        bookingTabs[target].focus({ preventScroll: true });
      });
    });

    suiteSelectionGrid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-tray-action]");
      if (!button) return;
      if (button.dataset.removeSuite) {
        removeSuiteFromTray(button.dataset.removeSuite);
      } else if (button.dataset.selectSuite) {
        addSuiteToTray(button.dataset.selectSuite);
      } else if (button.dataset.viewSuite) {
        focusedSuiteCode = button.dataset.viewSuite;
        renderBookingTray();
        if (scrollToSuitePreview.matches) {
          suitePreviewDisclosure.open = true;
          revealBookingControl(suitePreviewContainer.querySelector(".preview-title"), true);
        }
      } else if (button.dataset.stepSuite) {
        const item = selectedTray.find((entry) => entry.suite_code === button.dataset.stepSuite);
        if (!item) return;
        const maxGuests = SUITE_INFO[item.suite_code].max_guests + 10;
        item.guests_allocated = Math.max(1, Math.min(maxGuests, item.guests_allocated + Number(button.dataset.delta)));
        guestCountInput.value = String(selectedTray.reduce((total, entry) => total + entry.guests_allocated, 0));
        renderBookingTray();
      }
    });

    if (guestCountInput) {
      guestCountInput.addEventListener("input", () => {
        syncAllocationsToTotalGuests();
        renderBookingTray();
      });
    }

    // Calendar navigation & day selection
    if (calPrevMonthBtn) {
      calPrevMonthBtn.addEventListener("click", () => {
        calMonth -= 1;
        if (calMonth < 0) {
          calMonth = 11;
          calYear -= 1;
        }
        renderOccupancyCalendar();
      });
    }
    if (calNextMonthBtn) {
      calNextMonthBtn.addEventListener("click", () => {
        calMonth += 1;
        if (calMonth > 11) {
          calMonth = 0;
          calYear += 1;
        }
        renderOccupancyCalendar();
      });
    }
    if (calDaysGrid) {
      calDaysGrid.addEventListener("focusin", (event) => {
        const day = event.target.closest("[data-cal-date]");
        if (!day) return;
        calendarFocusDate = day.dataset.calDate;
        for (const dateButton of calDaysGrid.querySelectorAll("button:enabled")) {
          dateButton.tabIndex = dateButton === day ? 0 : -1;
        }
      });
      calDaysGrid.addEventListener("keydown", (event) => {
        const shift = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
        if (!shift) return;
        const days = [...calDaysGrid.querySelectorAll("button:enabled")];
        const index = days.indexOf(event.target);
        if (index < 0) return;
        event.preventDefault();
        days[Math.max(0, Math.min(days.length - 1, index + shift))]?.focus();
      });
      calDaysGrid.addEventListener("click", (event) => {
        const dayBtn = event.target.closest("[data-cal-date]");
        if (dayBtn && !dayBtn.disabled) {
          const date = dayBtn.dataset.calDate;
          handleCalendarDateClick(date);
          const selected = calDaysGrid.querySelector(`[data-cal-date="${date}"][aria-pressed="true"]`);
          if (selected) emphasizeChange(selected);
        }
      });
    }

    if (bookingForm) {
      bookingForm.addEventListener("submit", handleFormSubmit);
    }
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener("click", () => {
        clearFeedback();
        resetFormToCreate();
        formModeTitle.focus();
      });
    }

    calDatePhaseButtons.forEach((button) => {
      button.addEventListener("click", () => {
        selectingPhase = button.dataset.datePhase;
        showCalendarSelectionError();
        renderOccupancyCalendar();
      });
    });

    // Receipt card actions
    receiptCopyBtn.addEventListener("click", async () => {
      const code = receiptRefCode.textContent;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        receiptCopyStatus.textContent = "Reference copied.";
      } catch {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(receiptRefCode);
          selection.removeAllRanges();
          selection.addRange(range);
        }
        receiptCopyStatus.textContent = "Reference selected for copying.";
      }
    });

    if (receiptPrintBtn) {
      receiptPrintBtn.addEventListener("click", () => {
        window.print();
      });
    }

    receiptViewBookingsBtn?.addEventListener("click", () => {
      resetBookingFilters();
      showBookingPanel("manage");
      modalTitle.focus({ preventScroll: true });
    });
    receiptBookAnotherBtn?.addEventListener("click", () => {
      resetFormToCreate();
      showBookingPanel("book");
      modalTitle.focus({ preventScroll: true });
    });
    emptyBookBtn?.addEventListener("click", () => {
      setActiveTab("book");
      formModeTitle.focus();
    });

    searchInput.addEventListener("input", () => {
      window.clearTimeout(bookingSearchTimer);
      bookingListRequestId += 1;
      setBookingCancellation();
      bookingSearchTimer = window.setTimeout(loadBookings, 220);
    });
    clearBookingFiltersBtn.addEventListener("click", () => {
      resetBookingFilters();
      revealBookingControl(searchInput);
      loadBookings();
    });
    retryBookingsBtn.addEventListener("click", () => {
      revealBookingControl(searchInput);
      loadBookings();
    });

    document.querySelector(".booking-filter-pills").addEventListener("click", (event) => {
      const button = event.target.closest("[data-filter]");
      if (!button || button.dataset.filter === activeBookingStatus) return;
      setBookingCancellation();
      setBookingFilter(button.dataset.filter);
      loadBookings();
    });

    if (bookingListEl) {
      bookingListEl.addEventListener("click", (event) => {
        const printBtn = event.target.closest("[data-print-id]");
        if (printBtn) {
          openFolioReceiptForBooking(Number(printBtn.dataset.printId));
          return;
        }
        const editBtn = event.target.closest("[data-edit-id]");
        if (editBtn) {
          startEditBooking(Number(editBtn.dataset.editId));
          return;
        }
        const confirmBtn = event.target.closest("[data-confirm-delete-id]");
        if (confirmBtn) {
          handleDeleteBooking(Number(confirmBtn.dataset.confirmDeleteId));
          return;
        }
        const keepBtn = event.target.closest("[data-keep-booking]");
        if (keepBtn) {
          if (keepBtn.getAttribute("aria-disabled") === "true") return;
          const card = keepBtn.closest("[data-booking-id]");
          setBookingCancellation();
          card.querySelector("[data-delete-id]").focus();
          return;
        }
        const deleteBtn = event.target.closest("[data-delete-id]");
        if (deleteBtn && cancellingBookingId === null) {
          setBookingCancellation(Number(deleteBtn.dataset.deleteId));
          const confirmation = deleteBtn.closest("[data-booking-id]").querySelector(".crud-card-confirm");
          emphasizeChange(confirmation);
          confirmation.querySelector("[data-keep-booking]").focus();
        }
      });
    }

    [...storyLinks, ...document.querySelectorAll("[data-scene-link], .nv-cta-secondary[data-scroll-to]")].forEach((link) => {
      link.addEventListener("click", (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const index = storyLinks.findIndex((sceneLink) => sceneLink.hash === link.hash);
        if (index < 0) return;
        event.preventDefault();
        if (window.location.hash !== link.hash) history.pushState(null, "", link.hash);
        if (event.detail === 0 && index === 3) {
          suiteGalleryTitle.focus({ preventScroll: true });
        }
        scrollToScene(index, true);
      });
    });

    chapterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.chapter);
        if (!Number.isFinite(idx)) return;
        const targetLink = storyLinks[idx];
        if (targetLink && window.location.hash !== targetLink.hash) {
          history.pushState(null, "", targetLink.hash);
        }
        scrollToScene(idx, true);
      });
    });

    // Cross-device reservation lookup by reference + email
    const guestLookupForm = document.getElementById("guest-lookup-form");
    const lookupRefInput = document.getElementById("lookup-ref-input");
    const lookupEmailInput = document.getElementById("lookup-email-input");
    const lookupSubmitBtn = document.getElementById("lookup-submit-btn");
    if (guestLookupForm && lookupRefInput && lookupEmailInput) {
      guestLookupForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const ref = lookupRefInput.value.trim();
        const email = lookupEmailInput.value.trim();
        if (!ref || !email) {
          showFeedback("Enter both your booking reference and email address.", true);
          return;
        }
        if (lookupSubmitBtn) lookupSubmitBtn.disabled = true;
        clearFeedback();
        try {
          const res = await postBookingChange("lookup", { booking_ref: ref, email });
          const data = await res.json();
          if (data.csrf_token) csrfToken = data.csrf_token;
          if (!res.ok || !data.ok) {
            showFeedback(data.error || "Reservation not found.", true);
            return;
          }
          resetBookingFilters();
          if (Array.isArray(data.bookings)) {
            renderBookingList(data.bookings, data.stats);
          }
          showFeedback(data.message || "Reservation loaded.", false);
          lookupRefInput.value = "";
          lookupEmailInput.value = "";
        } catch {
          showFeedback("Could not reach reservation lookup. Please try again.", true);
        } finally {
          if (lookupSubmitBtn) lookupSubmitBtn.disabled = false;
        }
      });
    }

    // Cross-tab real-time price & booking sync
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const hotelChannel = new BroadcastChannel("nocheviva_hotel_channel");
        hotelChannel.onmessage = (event) => {
          if (event.data && (event.data.type === "suites_updated" || event.data.type === "bookings_updated")) {
            loadBookings();
            fetchOccupiedDatesForTray();
          }
        };
      } catch (e) {}
    }

    window.addEventListener("storage", (event) => {
      if (event.key === "nocheviva_suites_updated" || event.key === "nocheviva_reservations_updated") {
        loadBookings();
        fetchOccupiedDatesForTray();
      }
    });

    window.addEventListener("focus", () => {
      loadBookings();
      fetchOccupiedDatesForTray();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        loadBookings();
        fetchOccupiedDatesForTray();
      }
    });

    // Background interval sync fallback
    setInterval(() => {
      if (document.visibilityState === "visible") {
        loadBookings();
      }
    }, 10000);
  }

  window.addEventListener("scroll", requestTick, { passive: true });
  window.addEventListener("resize", () => {
    measureStory();
    requestTick();
  });
  reduceMotion.addEventListener("change", requestTick);
  window.addEventListener(
    "pointermove",
    (event) => {
      targetMouseX = event.clientX / window.innerWidth - 0.5;
      targetMouseY = event.clientY / window.innerHeight - 0.5;
      requestTick();
    },
    { passive: true }
  );

  initBookingCRUD();
  measureStory();
  if (window.location.hash) restoreSceneFromHash();
  window.addEventListener("hashchange", restoreSceneFromHash);
  requestTick();
})();
