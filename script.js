(() => {
  const section = document.querySelector(".cinema-scroll");
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const track = document.querySelector(".sights-track") || document.querySelector(".suites-hover-container");
  const isHoverRevealGrid = Boolean(document.querySelector(".suites-hover-container"));
  const originalCards = Array.from(document.querySelectorAll(".suite-hover-card"));

  let targetMouseX = 0;
  let targetMouseY = 0;
  let mouseX = 0;
  let mouseY = 0;
  let targetScroll = 0;
  let smoothScroll = 0;
  let initialized = false;
  let rafPending = false;
  let sightCards = [];
  const originalSightCount = originalCards.length;
  let activeSight = originalSightCount;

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
  const getScrollDistance = () =>
    clamp(
      -section.getBoundingClientRect().top,
      0,
      section.offsetHeight - window.innerHeight
    );

  function update() {
    rafPending = false;

    targetScroll = getScrollDistance();
    if (!initialized || reduceMotion.matches) {
      smoothScroll = targetScroll;
      initialized = true;
    } else {
      smoothScroll = lerp(smoothScroll, targetScroll, 0.14);
    }
    if (Math.abs(smoothScroll - targetScroll) < 0.08) {
      smoothScroll = targetScroll;
    }

    mouseX = lerp(mouseX, targetMouseX, 0.12);
    mouseY = lerp(mouseY, targetMouseY, 0.12);

    const effMouseX = reduceMotion.matches ? 0 : mouseX;
    const effMouseY = reduceMotion.matches ? 0 : mouseY;

    const frame2 = segmentInOut(smoothScroll, 560, 900, 1300, 1620);
    const frame3 = segmentInOut(smoothScroll, 1760, 2140, 2540, 2700);
    const progress = clamp(smoothScroll / 2700);
    const introExit = smoothstep(90, 650, smoothScroll);
    const sightsEnterRaw = smoothstep(2760, 3560, smoothScroll);
    const sightsEnter = Math.pow(sightsEnterRaw, 1.55);
    const blurActive = clamp(frame2.active + frame3.active);
    const frame2Opacity = frame2.active * (1 - frame3.enter);
    const splitDrift = Math.pow(frame2.enter, 1.5);
    const panel2Opacity = frame2.active * (1 - frame2.exit);
    const panel3Opacity = frame3.active * (1 - frame3.exit);
    const backScale =
      0.76 + progress * 0.2 + frame2.enter * 0.18 + frame3.enter * 0.16;
    const sharedHeroY = progress * -74;
    const sharedHeroScale = progress * 0.23;
    const sightsScreenTop =
      Math.min(180, Math.max(96, window.innerHeight * 0.15)) - 30;
    const sightsParentTop =
      window.innerHeight - (window.innerHeight - sightsScreenTop) / backScale;

    root.style.setProperty("--mx", effMouseX.toFixed(4));
    root.style.setProperty("--my", effMouseY.toFixed(4));

    root.style.setProperty("--back-opacity", (1 - frame2.active * 0.06).toFixed(4));
    root.style.setProperty("--back-x", `${(effMouseX * -12).toFixed(2)}px`);
    root.style.setProperty("--back-y", `${(effMouseY * -4).toFixed(2)}px`);
    root.style.setProperty("--back-scale", backScale.toFixed(4));
    root.style.setProperty("--four-y", `${(10 + progress * 10).toFixed(3)}vh`);
    root.style.setProperty("--four-scale", (0.78 + progress * 0.16).toFixed(4));
    root.style.setProperty("--bazaar-y", `${(20 - progress * 8).toFixed(3)}vh`);
    root.style.setProperty("--blur-px", `${(blurActive * 14).toFixed(2)}px`);
    root.style.setProperty("--back-brightness", (1 - blurActive * 0.255).toFixed(4));
    root.style.setProperty("--bazaar-blur-px", `${(frame2.active * 14).toFixed(2)}px`);
    root.style.setProperty(
      "--bazaar-brightness",
      (1 - frame2.active * 0.255 - frame3.active * 0.06).toFixed(4)
    );
    root.style.setProperty(
      "--bazaar-saturation",
      (1 + frame3.active * 0.18).toFixed(4)
    );
    root.style.setProperty("--shade-opacity", "1");
    root.style.setProperty("--shade-z", frame2.active > 0.02 ? "2" : "0");
    root.style.setProperty("--shade-top-alpha", (blurActive * 0.465).toFixed(4));
    root.style.setProperty("--shade-mid-alpha", (blurActive * 0.42).toFixed(4));
    root.style.setProperty("--shade-bottom-alpha", (blurActive * 0.51).toFixed(4));

    root.style.setProperty("--title-y", `${(introExit * -210).toFixed(2)}px`);
    root.style.setProperty("--title-scale", (1 - introExit * 0.08).toFixed(4));
    root.style.setProperty("--title-opacity", (1 - introExit).toFixed(4));

    root.style.setProperty(
      "--bridge-x",
      `calc(-50% + ${(effMouseX * 18).toFixed(2)}px)`
    );
    root.style.setProperty(
      "--bridge-y",
      `${(effMouseY * 8 + sharedHeroY - frame2.exit * 760).toFixed(2)}px`
    );
    root.style.setProperty(
      "--bridge-bottom",
      `${(5 - frame2.enter * 13).toFixed(3)}vh`
    );
    root.style.setProperty(
      "--bridge-width",
      `${(67.2 + frame2.enter * 37.8).toFixed(3)}vw`
    );
    root.style.setProperty(
      "--bridge-scale",
      (1.02 + sharedHeroScale + frame2.exit * 0.46).toFixed(4)
    );

    root.style.setProperty(
      "--split-left-x",
      `calc(-50% + ${(-splitDrift * 46).toFixed(3)}vw + ${(effMouseX * 22).toFixed(2)}px)`
    );
    root.style.setProperty(
      "--split-left-y",
      `${(effMouseY * 10 + sharedHeroY - splitDrift * 180).toFixed(2)}px`
    );
    root.style.setProperty(
      "--split-left-scale",
      (1 + sharedHeroScale + frame2.enter * 0.74).toFixed(4)
    );
    root.style.setProperty(
      "--split-right-x",
      `calc(-50% + ${(splitDrift * 46).toFixed(3)}vw + ${(effMouseX * 22).toFixed(2)}px)`
    );
    root.style.setProperty(
      "--split-right-y",
      `${(effMouseY * 10 + sharedHeroY - splitDrift * 180).toFixed(2)}px`
    );
    root.style.setProperty(
      "--split-right-scale",
      (1 + sharedHeroScale + frame2.enter * 0.74).toFixed(4)
    );

    root.style.setProperty("--frame2-opacity", frame2Opacity.toFixed(4));
    root.style.setProperty(
      "--frame2-x",
      `calc(-50% + ${(effMouseX * 10).toFixed(2)}px)`
    );
    root.style.setProperty(
      "--frame2-y",
      `calc(-50% + ${(effMouseY * 8 - frame2.exit * 150).toFixed(2)}px)`
    );
    root.style.setProperty(
      "--frame2-scale",
      (1.06 + frame2.enter * 0.08 + frame2.exit * 0.08).toFixed(4)
    );

    root.style.setProperty("--intro-copy-y", `${(introExit * 90).toFixed(2)}px`);
    root.style.setProperty("--intro-copy-opacity", (1 - introExit).toFixed(4));
    root.style.setProperty("--panel2-opacity", panel2Opacity.toFixed(4));
    root.style.setProperty(
      "--panel2-y",
      `calc(-50% + ${(-frame2.exit * 86 + (1 - frame2.enter) * 58).toFixed(2)}px)`
    );
    root.style.setProperty("--panel3-opacity", panel3Opacity.toFixed(4));
    root.style.setProperty(
      "--panel3-y",
      `calc(-50% + ${(-frame3.exit * 86 + (1 - frame3.enter) * 58).toFixed(2)}px)`
    );

    root.style.setProperty("--sights-opacity", sightsEnter.toFixed(4));
    root.style.setProperty(
      "--sights-visibility",
      sightsEnter > 0.01 ? "visible" : "hidden"
    );
    root.style.setProperty("--sights-y", "0px");
    root.style.setProperty(
      "--sights-enter-x",
      `${((1 - sightsEnter) * 420).toFixed(3)}vw`
    );
    root.style.setProperty("--sights-scale", (1 / backScale).toFixed(4));
    root.style.setProperty("--sights-top", `${sightsParentTop.toFixed(2)}px`);
    root.style.setProperty(
      "--sights-screen-top",
      `${sightsScreenTop.toFixed(2)}px`
    );

    if (
      Math.abs(smoothScroll - targetScroll) > 0.08 ||
      Math.abs(mouseX - targetMouseX) > 0.001 ||
      Math.abs(mouseY - targetMouseY) > 0.001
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

  function updateSightSlider() {
    if (!sightCards.length || !track) return;
    if (isHoverRevealGrid) {
      sightCards.forEach((card, idx) => {
        const isActive = idx === activeSight;
        card.classList.toggle("is-active", isActive);
        card.classList.toggle("is-selected", isActive);
        const btn = card.querySelector(".suite-hover-btn");
        if (btn && !card.classList.contains("is-maintenance")) {
          btn.textContent = "Reserve Suite";
        }
      });
      return;
    }
    const cardWidth = sightCards[0].offsetWidth;
    const gap = parseFloat(window.getComputedStyle(track).columnGap || "0");
    root.style.setProperty(
      "--sights-shift",
      `${-(cardWidth + gap) * activeSight}px`
    );
    sightCards.forEach((card, idx) => {
      card.classList.toggle("is-active", idx === activeSight);
    });
  }

  function selectSightCard(card) {
    const index = Number(card.dataset.sightIndex);
    if (Number.isFinite(index)) {
      activeSight = index;
      updateSightSlider();
    }
    const suiteCode = card.dataset.suiteCode;
    if (suiteCode) {
      openBookingModal(suiteCode);
    }
  }

  function jumpSightSlider(i) {
    if (!track || isHoverRevealGrid) return;
    track.classList.add("is-jumping");
    activeSight = i;
    updateSightSlider();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        track.classList.remove("is-jumping");
      });
    });
  }

  function normalizeSightSlider() {
    if (isHoverRevealGrid) return;
    if (activeSight >= originalSightCount * 2) {
      jumpSightSlider(activeSight - originalSightCount);
    } else if (activeSight < originalSightCount) {
      jumpSightSlider(activeSight + originalSightCount);
    }
  }

  function setupSightSlider() {
    if (!track || !originalSightCount) return;
    if (isHoverRevealGrid) {
      sightCards = Array.from(track.querySelectorAll(".suite-hover-card"));
      sightCards.forEach((card, cardIndex) => {
        card.dataset.sightIndex = String(cardIndex);
        
        card.addEventListener("click", () => selectSightCard(card));

        const btn = card.querySelector(".suite-hover-btn");
        if (btn) {
          btn.addEventListener("click", (event) => {
            event.stopPropagation();
            const suiteCode = card.dataset.suiteCode || "stari-most";
            openBookingModal(suiteCode);
          });
        }

        card.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectSightCard(card);
          }
        });
      });
      activeSight = -1;
      updateSightSlider();
      return;
    }
    track.replaceChildren();
    for (let setIndex = 0; setIndex < 3; setIndex += 1) {
      originalCards.forEach((card, cardIndex) => {
        const clone = card.cloneNode(true);
        clone.dataset.sightIndex = String(
          setIndex * originalSightCount + cardIndex
        );
        clone.addEventListener("click", () => selectSightCard(clone));
        clone.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectSightCard(clone);
          }
        });
        track.appendChild(clone);
      });
    }
    sightCards = Array.from(track.querySelectorAll(".sight-card"));
    activeSight = originalSightCount;
    track.addEventListener("transitionend", normalizeSightSlider);
    updateSightSlider();
  }

  /* =========================================================
     Guest Sanctuary Portal Controller (Multi-Suite + Occupancy Calendar)
     ========================================================= */
  const crudBackdrop = document.getElementById("crud-backdrop");
  const crudModal = document.querySelector(".crud-modal");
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
  const trayCapacityBadgeEl = document.getElementById("tray-capacity-badge");

  const checkInInput = document.getElementById("check-in");
  const checkOutInput = document.getElementById("check-out");
  const guestCountInput = document.getElementById("guest-count");
  const bookingStatusInput = document.getElementById("booking-status");
  const guestNotesInput = document.getElementById("guest-notes");
  const feedbackEl = document.getElementById("crud-feedback");
  const submitBtn = document.getElementById("crud-submit-btn");
  const cancelEditBtn = document.getElementById("crud-cancel-edit");

  // Calendar & Time elements
  const calCheckinDisplay = document.getElementById("cal-checkin-display");
  const calCheckoutDisplay = document.getElementById("cal-checkout-display");
  const calNightsBadge = document.getElementById("cal-nights-badge");
  const calPrevMonthBtn = document.getElementById("cal-prev-month");
  const calNextMonthBtn = document.getElementById("cal-next-month");
  const calMonthLabel = document.getElementById("cal-month-label");
  const calDaysGrid = document.getElementById("cal-days-grid");

  // Billing breakdown elements
  const billingItemsList = document.getElementById("billing-items-list");
  const billingTotalSum = document.getElementById("billing-total-sum");

  // Receipt elements
  const receiptCard = document.getElementById("booking-receipt-card");
  const receiptRefCode = document.getElementById("receipt-ref-code");
  const receiptMsg = document.getElementById("receipt-msg");
  const receiptDetails = document.getElementById("receipt-details");
  const receiptEmailBanner = document.getElementById("receipt-email-banner");
  const receiptCopyBtn = document.getElementById("receipt-copy-btn");
  const receiptPrintBtn = document.getElementById("receipt-print-btn");
  const receiptViewBookingsBtn = document.getElementById("receipt-view-bookings-btn");
  const receiptBookAnotherBtn = document.getElementById("receipt-book-another-btn");

  // Suite Preview Elements
  const suitePreviewContainer = document.getElementById("suite-preview-container");
  const previewSuitesCount = document.getElementById("preview-suites-count");

  // My Bookings Tab elements
  const searchInput = document.getElementById("booking-search");
  const filterSelect = document.getElementById("booking-filter");
  const statsEl = document.getElementById("booking-stats");
  const guestCountBadge = document.getElementById("guest-booking-count");
  const bookingListEl = document.getElementById("booking-list");
  const emptyStateEl = document.getElementById("bookings-empty-state");
  const emptyBookBtn = document.getElementById("empty-book-btn");

  const SUITE_INFO = {
    "stari-most": {
      name: "Stari Most Suite",
      kicker: "Bridge View · €240/nt",
      rate: 240,
      max_guests: 4,
      capacity: "Max 4 Guests",
      dimensions: "68 m² Riverfront Loggia",
      photo: "assets/suites/stari_most_suite.jpg",
      desc: "Private stone terrace overlooking the Neretva arch with artisan breakfast included.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
      perks: [
        "68 m² Riverfront Loggia",
        "Direct Stari Most Arch View",
        "Artisan Bosnian Breakfast",
        "Private Hammam Steam Bath"
      ]
    },
    "kujundziluk": {
      name: "Kujundziluk Loft",
      kicker: "Bazaar Wing · €185/nt",
      rate: 185,
      max_guests: 3,
      capacity: "Max 3 Guests",
      dimensions: "54 m² Timber Duplex",
      photo: "assets/suites/kujundziluk_loft.jpg",
      desc: "Artisanal timber loft perched directly above the historic copper bazaar lane.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png",
      perks: [
        "54 m² Timber Duplex",
        "Old Bazaar Cobblestone View",
        "Handcrafted Copper Coffee Bar",
        "Soundproofed Heritage Shutters"
      ]
    },
    "koski-suite": {
      name: "Koski Panorama Suite",
      kicker: "Penthouse · €310/nt",
      rate: 310,
      max_guests: 4,
      capacity: "Max 4 Guests",
      dimensions: "86 m² Rooftop Sanctuary",
      photo: "assets/suites/koski_suite.jpg",
      desc: "Top-floor sanctuary with panoramic minaret and emerald river vistas.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230448_825949c9-ccdb-4857-b4a6-e349eccc9010.png",
      perks: [
        "86 m² Rooftop Sanctuary",
        "360° Emerald Neretva Panorama",
        "Private Minaret Viewing Deck",
        "Dedicated Heritage Concierge"
      ]
    },
    "kajtaz-villa": {
      name: "Kajtaz Courtyard",
      kicker: "Ottoman Villa · €275/nt",
      rate: 275,
      max_guests: 6,
      capacity: "Max 6 Guests",
      dimensions: "115 m² Walled Estate",
      photo: "assets/suites/kajtaz_villa.jpg",
      desc: "Preserved 16th-century residence with walled courtyard garden & plunge fountain.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
      perks: [
        "115 m² Walled Estate",
        "Secluded Stone Fountain Garden",
        "Authentic Ottoman Divan Salon",
        "Private Family Dining Loggia"
      ]
    },
    "neretva-studio": {
      name: "Neretva Cliff Studio",
      kicker: "Riverfront · €150/nt",
      rate: 150,
      max_guests: 2,
      capacity: "Max 2 Guests",
      dimensions: "42 m² Cliffside Studio",
      photo: "assets/suites/neretva_studio.jpg",
      desc: "Quiet cliffside studio cantilevered directly above the emerald river bend.",
      pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230442_140bc25b-b165-4249-904a-f708bff6970e.png",
      perks: [
        "42 m² Cliffside Studio",
        "Cantilevered River Balcony",
        "Direct Emerald Water Steps",
        "Artisan Pomegranate & Wine Tray"
      ]
    }
  };

  const STORAGE_KEY_GUEST_REFS = "mostar_guest_reservation_refs";
  let csrfToken = "";
  let cachedBookings = [];
  let fullBookingsCache = [];

  // Multi-Suite Booking Tray state
  let selectedTray = [{ suite_code: "stari-most", guests_allocated: 2 }];
  let focusedSuiteCode = "stari-most";

  // Occupancy Calendar state
  const nowInit = new Date();
  let calYear = nowInit.getFullYear();
  let calMonth = nowInit.getMonth();
  let occupiedDateSet = new Set();
  let occupiedRanges = [];
  let selectingPhase = "checkin";

  function getMyReservationRefs() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_GUEST_REFS);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  function addMyReservationRef(refCode) {
    if (!refCode) return;
    try {
      const refs = getMyReservationRefs();
      if (!refs.includes(refCode)) {
        refs.push(refCode);
        localStorage.setItem(STORAGE_KEY_GUEST_REFS, JSON.stringify(refs));
      }
    } catch {
      // ignore
    }
  }

  function removeMyReservationRef(refCode) {
    if (!refCode) return;
    try {
      let refs = getMyReservationRefs();
      refs = refs.filter((r) => r !== refCode);
      localStorage.setItem(STORAGE_KEY_GUEST_REFS, JSON.stringify(refs));
    } catch {
      // ignore
    }
  }

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = String(value ?? "");
    return div.innerHTML;
  }

  function getCombinedMaxGuests() {
    return selectedTray.reduce((acc, item) => {
      const info = SUITE_INFO[item.suite_code];
      return acc + (info ? info.max_guests : 4);
    }, 0);
  }

  function syncAllocationsToTotalGuests() {
    const totalG = Math.max(1, Number(guestCountInput ? guestCountInput.value : 2));
    let rem = totalG;
    selectedTray.forEach((item, idx) => {
      const maxG = SUITE_INFO[item.suite_code]?.max_guests || 4;
      if (idx === selectedTray.length - 1) {
        item.guests_allocated = Math.min(maxG, Math.max(1, rem));
      } else {
        item.guests_allocated = Math.min(maxG, Math.max(1, Math.min(item.guests_allocated || 2, rem)));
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

  function renderBookingTray() {
    const combinedMax = getCombinedMaxGuests();
    const suiteWord = selectedTray.length === 1 ? "Suite" : "Suites";
    const totalAllocated = selectedTray.reduce((s, i) => s + Number(i.guests_allocated || 1), 0);
    const extraTotal = Math.max(0, totalAllocated - combinedMax);

    if (trayCapacityBadgeEl) {
      if (extraTotal > 0) {
        trayCapacityBadgeEl.textContent = `${selectedTray.length} ${suiteWord} · ${totalAllocated} Guests (Std ${combinedMax} + ${extraTotal} Extra)`;
      } else {
        trayCapacityBadgeEl.textContent = `${selectedTray.length} ${suiteWord} · Max ${combinedMax} Guests (+up to ${selectedTray.length * 10} Extra)`;
      }
    }
    if (guestCountInput) {
      guestCountInput.max = String(combinedMax + selectedTray.length * 10);
    }

    if (suiteSelectionGrid) {
      suiteSelectionGrid.innerHTML = Object.entries(SUITE_INFO)
        .map(([code, info]) => {
          const selectedItem = selectedTray.find((i) => i.suite_code === code);
          const isSelected = Boolean(selectedItem);
          const isFocused = (code === focusedSuiteCode);
          const alloc = selectedItem ? Number(selectedItem.guests_allocated || 1) : Math.min(2, info.max_guests);
          const maxG = info.max_guests;
          const maxAllowed = maxG + 10; // Allow exceeding capacity by up to +10 extra guests (rollaway beds)
          const extraG = Math.max(0, alloc - maxG);
          const canRemove = selectedTray.length > 1;

          if (isSelected) {
            return `
              <div class="suite-tile is-selected ${isFocused ? "is-focused-suite" : ""}" data-suite-tile="${escapeHtml(code)}" role="button" tabindex="0" title="Click to view ${escapeHtml(info.name)} in calendar">
                <div class="suite-tile-header">
                  <div class="suite-tile-badge-check" aria-hidden="true">✓</div>
                  <div class="suite-tile-text">
                    <strong class="suite-tile-title">${escapeHtml(info.name)}</strong>
                    <span class="suite-tile-meta">€${info.rate.toFixed(2)}/nt · Standard: up to ${info.max_guests} guests</span>
                  </div>
                  <div class="suite-tile-status-col">
                    ${isFocused ? '<span class="suite-tile-active-badge">Active in Calendar</span>' : '<span class="suite-tile-switch-hint">Click to view in calendar</span>'}
                    ${canRemove ? `<button type="button" class="suite-tile-remove-btn" data-remove-suite="${escapeHtml(code)}" aria-label="Remove ${escapeHtml(info.name)}" title="Remove suite">×</button>` : ''}
                  </div>
                </div>

                <div class="suite-tile-footer">
                  <div class="suite-stepper">
                    <span class="stepper-label">Guests</span>
                    <button type="button" class="stepper-btn" data-step-suite="${escapeHtml(code)}" data-delta="-1" aria-label="Decrease guests" ${alloc <= 1 ? "disabled" : ""}>−</button>
                    <span class="stepper-val tabular">${alloc}</span>
                    <button type="button" class="stepper-btn" data-step-suite="${escapeHtml(code)}" data-delta="1" aria-label="Increase guests" ${alloc >= maxAllowed ? "disabled" : ""}>+</button>
                  </div>
                  ${extraG > 0 ? `<span class="suite-rollaway-badge">⚠️ +${extraG} Extra Bedding (+€${(extraG * 35).toFixed(0)}/nt)</span>` : ''}
                </div>
              </div>
            `;
          } else {
            return `
              <div class="suite-tile is-unselected" data-suite-tile="${escapeHtml(code)}" role="button" tabindex="0" title="Click to select ${escapeHtml(info.name)}">
                <div class="suite-tile-header">
                  <div class="suite-tile-badge-add" aria-hidden="true">+</div>
                  <div class="suite-tile-text">
                    <strong class="suite-tile-title">${escapeHtml(info.name)}</strong>
                    <span class="suite-tile-meta">€${info.rate.toFixed(2)}/nt · Up to ${info.max_guests} guests</span>
                  </div>
                  <button type="button" class="suite-tile-add-btn" data-select-suite="${escapeHtml(code)}">+ Add</button>
                </div>
              </div>
            `;
          }
        })
        .join("");
    }

    updatePricePreview();
    updateSuitePreview();
  }

  function addSuiteToTray(suiteCode) {
    if (!suiteCode || !SUITE_INFO[suiteCode]) return;
    const exists = selectedTray.find((i) => i.suite_code === suiteCode);
    if (!exists) {
      selectedTray.push({
        suite_code: suiteCode,
        guests_allocated: Math.min(2, SUITE_INFO[suiteCode].max_guests),
      });
      focusedSuiteCode = suiteCode;
      const totalAllocated = selectedTray.reduce((s, i) => s + Number(i.guests_allocated || 1), 0);
      if (guestCountInput && Number(guestCountInput.value) < totalAllocated) {
        guestCountInput.value = String(totalAllocated);
      }
    } else {
      focusedSuiteCode = suiteCode;
    }
    renderBookingTray();
    fetchOccupiedDatesForTray();
  }

  function removeSuiteFromTray(suiteCode) {
    if (selectedTray.length <= 1) return;
    selectedTray = selectedTray.filter((i) => i.suite_code !== suiteCode);
    if (focusedSuiteCode === suiteCode && selectedTray[0]) {
      focusedSuiteCode = selectedTray[0].suite_code;
    }
    const combinedMax = getCombinedMaxGuests();
    if (guestCountInput && Number(guestCountInput.value) > combinedMax) {
      guestCountInput.value = String(combinedMax);
    }
    syncAllocationsToTotalGuests();
    renderBookingTray();
    fetchOccupiedDatesForTray();
  }

  function toggleSuiteInTray(suiteCode) {
    if (!suiteCode || !SUITE_INFO[suiteCode]) return;
    const exists = selectedTray.some((i) => i.suite_code === suiteCode);
    if (exists) {
      if (selectedTray.length > 1) {
        removeSuiteFromTray(suiteCode);
      } else {
        focusedSuiteCode = suiteCode;
        renderBookingTray();
      }
    } else {
      addSuiteToTray(suiteCode);
    }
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
      const start = new Date(base.getTime() + offset * 86400000);
      const end = new Date(start.getTime() + stayNights * 86400000);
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
    const activeCode = focusedSuiteCode || (selectedTray[0] ? selectedTray[0].suite_code : "stari-most");
    const excludeId = Number(bookingIdInput ? bookingIdInput.value : 0);
    try {
      const res = await fetch(
        `api.php?action=occupied_dates&suites=${encodeURIComponent(activeCode)}&exclude_id=${excludeId}`,
        { headers: { Accept: "application/json" } }
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.csrf_token) csrfToken = data.csrf_token;
        occupiedDateSet = new Set(Array.isArray(data.occupied_dates) ? data.occupied_dates : []);
        occupiedRanges = Array.isArray(data.ranges) ? data.ranges : [];

        // If current selected range overlaps newly loaded occupied dates, auto-advance to clean dates
        if (
          checkInInput &&
          checkOutInput &&
          checkInInput.value &&
          checkOutInput.value &&
          !excludeId &&
          hasOccupiedBetween(checkInInput.value, checkOutInput.value)
        ) {
          const nextClean = findNextAvailableRange(1, 2);
          checkInInput.value = nextClean.checkIn;
          checkOutInput.value = nextClean.checkOut;
          calYear = nextClean.year;
          calMonth = nextClean.month;
        }
        renderOccupancyCalendar();
        updatePricePreview();
      }
    } catch {
      renderOccupancyCalendar();
    }
  }

  function renderOccupancyCalendar() {
    if (!calDaysGrid || !calMonthLabel) return;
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

    const activeSuite = SUITE_INFO[focusedSuiteCode] || SUITE_INFO["stari-most"];
    const calFocusNameEl = document.getElementById("cal-focused-suite-name");
    if (calFocusNameEl) {
      calFocusNameEl.textContent = activeSuite.name;
    }

    const firstOfMonth = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    // Monday-first index (0 = Mon ... 6 = Sun)
    const startWeekday = (firstOfMonth.getDay() + 6) % 7;

    const todayIso = formatIsoDate(new Date());
    const inVal = checkInInput ? checkInInput.value : "";
    const outVal = checkOutInput ? checkOutInput.value : "";

    if (calCheckinDisplay) calCheckinDisplay.textContent = inVal || "Select date";
    if (calCheckoutDisplay) calCheckoutDisplay.textContent = outVal || "Select date";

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

      const disabledAttr = isPast ? `disabled aria-disabled="true"` : "";
      const titleText = isOccupied
        ? `Occupied on ${dateIso}`
        : `Select ${dateIso}`;

      cells.push(
        `<button type="button" class="${classes.join(" ")}" data-cal-date="${dateIso}" title="${escapeHtml(titleText)}" ${disabledAttr}>${day}</button>`
      );
    }

    calDaysGrid.innerHTML = cells.join("");
  }

  function handleCalendarDateClick(dateIso) {
    if (!dateIso || !checkInInput || !checkOutInput) return;
    clearFeedback();

    const currentIn = checkInInput.value;
    const currentOut = checkOutInput.value;

    if (selectingPhase === "checkin" || !currentIn || dateIso <= currentIn) {
      if (occupiedDateSet.has(dateIso)) {
        showFeedback(`Check-in unavailable on ${dateIso}: one or more selected suites are already reserved.`, true);
        return;
      }
      checkInInput.value = dateIso;
      // Find next day if unoccupied
      const nextDayObj = new Date(Date.parse(dateIso) + 86400000);
      const nextDayIso = nextDayObj.toISOString().slice(0, 10);
      if (!occupiedDateSet.has(nextDayIso)) {
        checkOutInput.value = nextDayIso;
      } else {
        checkOutInput.value = "";
      }
      selectingPhase = "checkout";
      renderOccupancyCalendar();
      updatePricePreview();
      return;
    }

    // Selecting check-out date strictly after check-in
    if (hasOccupiedBetween(currentIn, dateIso)) {
      showFeedback(
        `Cannot select ${dateIso} for check-out because one or more chosen suites are occupied during that stay range.`,
        true
      );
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
    if (crudModal) {
      crudModal.setAttribute("data-active-tab", tab);
    }
    const modalTitleEl = document.getElementById("crud-modal-title");
    if (modalTitleEl) {
      modalTitleEl.textContent = isBook ? "Guest Room Booking" : "My Stays & Reservations";
    }
    if (tabBookBtn && tabManageBtn) {
      tabBookBtn.classList.toggle("is-active", isBook);
      tabBookBtn.setAttribute("aria-selected", isBook ? "true" : "false");
      tabManageBtn.classList.toggle("is-active", !isBook);
      tabManageBtn.setAttribute("aria-selected", !isBook ? "true" : "false");
    }

    if (viewBookRoom && viewMyBookings) {
      if (isBook) {
        viewBookRoom.classList.add("is-active");
        viewBookRoom.hidden = false;
        viewMyBookings.classList.remove("is-active");
        viewMyBookings.hidden = true;
        renderOccupancyCalendar();
        updateSuitePreview(false);
      } else {
        viewBookRoom.classList.remove("is-active");
        viewBookRoom.hidden = true;
        viewMyBookings.classList.add("is-active");
        viewMyBookings.hidden = false;
        loadBookings();
      }
    }
  }

  function updateSuitePreview() {
    if (!suitePreviewContainer) return;

    if (previewSuitesCount) {
      previewSuitesCount.textContent = String(selectedTray.length);
    }

    const cardsHtml = selectedTray.map((item) => {
      const code = item.suite_code;
      const info = SUITE_INFO[code] || SUITE_INFO["stari-most"];
      const isFocused = (code === focusedSuiteCode);
      const alloc = Number(item.guests_allocated || 1);
      const maxG = info.max_guests;
      const extraG = Math.max(0, alloc - maxG);

      return `
        <div class="suite-preview-card ${isFocused ? "is-focused-suite" : ""}" data-preview-suite="${escapeHtml(code)}" role="button" tabindex="0" title="Click to edit ${escapeHtml(info.name)} in calendar">
          <div class="preview-photo-frame">
            <img class="preview-photo" src="${info.photo}" alt="${escapeHtml(info.name)} luxury interior photograph" />
            <span class="preview-dimensions-badge">${escapeHtml(info.dimensions)}</span>
          </div>
          <div class="preview-badge-row">
            <span class="preview-kicker">${escapeHtml(info.kicker)}</span>
            <span class="preview-capacity">${escapeHtml(info.capacity)}</span>
          </div>
          <div class="preview-header">
            <h4 class="preview-title">${escapeHtml(info.name)}</h4>
            <img class="preview-pin" src="${info.pin}" alt="" width="54" height="54" />
          </div>
          <p class="preview-desc">${escapeHtml(info.desc)}</p>

          ${extraG > 0 ? `
            <div style="margin: 6px 0 10px; padding: 7px 11px; border-radius: 8px; background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(217, 119, 6, 0.3); font-size: 11.5px; color: #b45309; font-weight: 600;">
              ✨ Configured for ${alloc} guests (+${extraG} rollaway bedding & amenities · €${(extraG * 35).toFixed(2)}/nt).
            </div>
          ` : ''}

          <div class="preview-perks-title">Signature Suite Amenities</div>
          <ul class="preview-perks">
            ${(info.perks || []).map((p) => `<li>${escapeHtml(p)}</li>`).join("")}
          </ul>

          <div class="preview-pricing-callout">
            <span class="callout-label">Direct Suite Rate</span>
            <span class="callout-val tabular">€${info.rate.toFixed(2)} / night</span>
          </div>
        </div>
      `;
    }).join("");

    suitePreviewContainer.innerHTML = cardsHtml;
  }

  function setDefaultDates() {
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
    if (!feedbackEl) return;
    feedbackEl.hidden = false;
    feedbackEl.textContent = message;
    feedbackEl.className = `crud-feedback ${isError ? "is-error" : "is-success"}`;
  }

  function clearFeedback() {
    if (!feedbackEl) return;
    feedbackEl.hidden = true;
    feedbackEl.textContent = "";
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

    if (calNightsBadge) {
      calNightsBadge.textContent = `${nights} night${nights === 1 ? "" : "s"}`;
    }

    let grandTotal = 0;
    const lines = [];

    selectedTray.forEach((item) => {
      const info = SUITE_INFO[item.suite_code] || SUITE_INFO["stari-most"];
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
          <div class="billing-line" style="color: #b45309; font-weight: 500;">
            <span>↳ ${escapeHtml(info.name)} Extra Bedding (${extraG} guest${extraG > 1 ? "s" : ""} × ${nights} nt × €35.00)</span>
            <span class="tabular" style="color: #b45309;">€${extraFee.toFixed(2)}</span>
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

    if (!validDates && checkOutInput.value) {
      showFeedback("Check-out date must be at least one day after check-in.", true);
    }
  }

  function applySuitesData(suites) {
    if (!Array.isArray(suites) || !suites.length) return;

    const container = document.querySelector(".suites-hover-container");

    suites.forEach((s) => {
      const code = s.suite_code;
      if (!code) return;

      const newRate = Number(s.nightly_rate);
      const newAvail = s.is_available !== undefined ? Number(s.is_available) === 1 : true;
      const newMax = s.max_guests ? Number(s.max_guests) : 4;
      const newKicker = s.kicker || `Heritage Wing · €${Math.round(newRate)}/nt`;
      const newName = s.name || code;
      const newDesc = s.description || "Handcrafted riverfront heritage sanctuary in Mostar.";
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
          dimensions: amenitiesArr[0] || "Heritage Sanctuary",
          photo: galleryArr[0] || "assets/suites/stari_most_suite.jpg",
          desc: newDesc,
          pin: s.pin_icon_url || "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
          perks: amenitiesArr.length ? amenitiesArr : ["Riverfront Heritage Terrace", "Artisan Bosnian Breakfast"],
          is_available: newAvail,
        };
      } else {
        SUITE_INFO[code].rate = newRate;
        SUITE_INFO[code].kicker = newKicker;
        SUITE_INFO[code].name = newName;
        SUITE_INFO[code].desc = newDesc;
        SUITE_INFO[code].max_guests = newMax;
        SUITE_INFO[code].capacity = `Max ${newMax} Guests`;
        if (galleryArr[0]) SUITE_INFO[code].photo = galleryArr[0];
        if (amenitiesArr.length) SUITE_INFO[code].perks = amenitiesArr;
        SUITE_INFO[code].is_available = newAvail;
      }

      // Dynamically create front-page showcase card if a new suite was added by Admin
      if (container && !container.querySelector(`.suite-hover-card[data-suite-code="${CSS.escape(code)}"]`)) {
        const info = SUITE_INFO[code];
        const wingSub = info.kicker.split("·")[0].trim() || "Heritage Wing";
        const perkPills = (info.perks || []).slice(0, 2)
          .map((p) => `<span class="suite-perk-pill">${escapeHtml(p)}</span>`)
          .join("");
        const article = document.createElement("article");
        article.className = "suite-hover-card";
        article.setAttribute("role", "listitem");
        article.setAttribute("tabindex", "0");
        article.setAttribute("data-suite-code", code);
        article.setAttribute("data-rate", String(info.rate));
        article.style.backgroundImage = `url('${info.photo}')`;
        article.dataset.sightIndex = String(container.querySelectorAll(".suite-hover-card").length);
        article.innerHTML = `
          <div class="suite-hover-overlay" aria-hidden="true"></div>
          <div class="suite-hover-top">
            <span class="suite-hover-rate">€${Math.round(info.rate)}/nt</span>
            <span class="suite-hover-guests">Up to ${info.max_guests} Guests</span>
          </div>
          <div class="suite-hover-content">
            <p class="suite-hover-subtitle">${escapeHtml(wingSub)}</p>
            <h3 class="suite-hover-title" title="${escapeHtml(info.name)}">${escapeHtml(info.name)}</h3>
            <p class="suite-hover-desc">${escapeHtml(info.desc)}</p>
            <div class="suite-hover-perks-row" aria-label="Suite perks">${perkPills}</div>
            <button type="button" class="suite-hover-btn">Reserve Suite</button>
          </div>
        `;
        article.addEventListener("click", () => selectSightCard(article));
        const newBtn = article.querySelector(".suite-hover-btn");
        if (newBtn) {
          newBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            openBookingModal(code);
          });
        }
        article.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            selectSightCard(article);
          }
        });
        container.appendChild(article);
      }
    });

    if (container) {
      container.classList.toggle("has-many-suites", suites.length > 5);
      if (isHoverRevealGrid) {
        sightCards = Array.from(container.querySelectorAll(".suite-hover-card"));
      }
    }

    // 1. Update front-page showcase cards (.suite-hover-card, .sight-card)
    const cards = document.querySelectorAll(".suite-hover-card, .sight-card");
    cards.forEach((card) => {
      const code = card.dataset.suiteCode || card.getAttribute("data-suite-code");
      if (!code || !SUITE_INFO[code]) return;
      const info = SUITE_INFO[code];

      card.dataset.rate = String(info.rate);
      card.setAttribute("data-rate", String(info.rate));

      const rateEl = card.querySelector(".suite-hover-rate, .sight-rate");
      if (rateEl) {
        rateEl.textContent = `€${Math.round(info.rate)}/nt`;
      }

      const guestsEl = card.querySelector(".suite-hover-guests, .sight-guests");
      if (guestsEl) {
        guestsEl.textContent = `Up to ${info.max_guests} Guests`;
      }

      const titleEl = card.querySelector(".suite-hover-title, .sight-title");
      if (titleEl) {
        titleEl.textContent = info.name;
        titleEl.title = info.name;
      }

      const subtitleEl = card.querySelector(".suite-hover-subtitle, .sight-subtitle");
      const subText = subtitleEl ? subtitleEl.textContent.trim() : (info.kicker ? info.kicker.split("·")[0].trim() : "");
      card.setAttribute("aria-label", `${info.name}, ${subText}, €${Math.round(info.rate)}/nt`);

      const btn = card.querySelector(".suite-hover-btn");
      if (info.is_available === false) {
        card.classList.add("is-maintenance");
        if (btn) {
          btn.textContent = "Under Maintenance";
          btn.setAttribute("aria-disabled", "true");
        }
      } else {
        card.classList.remove("is-maintenance");
        if (btn) {
          btn.textContent = "Reserve Suite";
          btn.removeAttribute("aria-disabled");
        }
      }
    });

    // 2. Re-render modal tray & tiles
    renderBookingTray();

    // 3. Update preview card
    updateSuitePreview(false);

    // 4. Update billing breakdown & total calculation
    updatePricePreview();
  }

  function populateReceiptCard(bookingObj, emailBannerText = "") {
    if (!bookingObj) return;
    const refCode = bookingObj.booking_ref || "MST-7821";
    const nights = Number(bookingObj.total_nights || bookingObj.nights || 1);
    const guests = Number(bookingObj.total_guests || bookingObj.guests || 2);
    const items = Array.isArray(bookingObj.items) && bookingObj.items.length
      ? bookingObj.items
      : selectedTray.map((it) => {
          const info = SUITE_INFO[it.suite_code] || SUITE_INFO["stari-most"];
          return {
            suite_code: it.suite_code,
            suite_name: info.name,
            guests_allocated: it.guests_allocated || guests,
            nightly_rate: info.rate,
            subtotal: info.rate * nights,
          };
        });

    const total = Number(bookingObj.total_price || items.reduce((s, i) => s + Number(i.subtotal || 0), 0)).toFixed(2);

    if (receiptRefCode) receiptRefCode.textContent = refCode;
    if (receiptMsg) {
      receiptMsg.textContent = `We are preparing ${items.length > 1 ? `your ${items.length} reserved suites` : "your suite"} above the Neretva.`;
    }
    if (receiptEmailBanner) {
      receiptEmailBanner.textContent =
        emailBannerText || `Confirmation folio dispatched to ${bookingObj.guest_email || "guest email"} & archived for printing.`;
    }

    if (receiptDetails) {
      const rowsHtml = items
        .map((it) => {
          const sName = it.suite_name || SUITE_INFO[it.suite_code]?.name || it.suite_code;
          const rate = Number(it.nightly_rate || 240).toFixed(2);
          const sub = Number(it.subtotal || rate * nights).toFixed(2);
          return `
            <tr>
              <td><strong>${escapeHtml(sName)}</strong></td>
              <td class="num">${Number(it.guests_allocated || 1)}</td>
              <td class="num">€${rate} × ${nights} nt</td>
              <td class="num"><strong>€${sub}</strong></td>
            </tr>
          `;
        })
        .join("");

      receiptDetails.innerHTML = `
        <div><strong>Guest:</strong> ${escapeHtml(bookingObj.guest_name)} &nbsp;|&nbsp; <strong>Contact:</strong> ${escapeHtml(bookingObj.guest_email)}${bookingObj.guest_phone ? ` · ${escapeHtml(bookingObj.guest_phone)}` : ""}</div>
        <div><strong>Stay Dates:</strong> ${escapeHtml(bookingObj.check_in)} → ${escapeHtml(bookingObj.check_out)} &nbsp;|&nbsp; ${nights} night${nights === 1 ? "" : "s"} · ${guests} guest${guests === 1 ? "" : "s"}</div>
        <table class="receipt-folio-table" aria-label="Itemized suite folio">
          <thead>
            <tr>
              <th>Suite Sanctuary</th>
              <th class="num">Guests</th>
              <th class="num">Nightly Rate</th>
              <th class="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="3"><strong>Total Settled Folio (Breakfast &amp; Taxes Included)</strong></td>
              <td class="num"><strong>€${total}</strong></td>
            </tr>
          </tfoot>
        </table>
      `;
    }
  }

  function resetFormToCreate(preselectedSuite = "") {
    if (receiptCard) {
      receiptCard.classList.remove("is-visible");
      receiptCard.hidden = true;
    }
    if (crudModal) {
      crudModal.classList.remove("is-fading-out");
      crudModal.hidden = false;
    }
    if (bookingForm) bookingForm.hidden = false;

    if (bookingIdInput) bookingIdInput.value = "";
    if (bookingStatusInput) bookingStatusInput.value = "Confirmed";
    if (formModeTitle) formModeTitle.textContent = "Reserve Your Suite";
    if (submitBtn) submitBtn.textContent = "Confirm Suite Reservation";
    if (cancelEditBtn) cancelEditBtn.hidden = true;
    if (guestNameInput) guestNameInput.value = "";
    if (guestPhoneInput) guestPhoneInput.value = "";
    if (guestEmailInput) guestEmailInput.value = "";

    const initialCode = preselectedSuite && SUITE_INFO[preselectedSuite] ? preselectedSuite : "stari-most";
    selectedTray = [{ suite_code: initialCode, guests_allocated: 2 }];
    focusedSuiteCode = initialCode;
    if (guestCountInput) guestCountInput.value = "2";
    if (guestNotesInput) guestNotesInput.value = "";
    setDefaultDates();
    renderBookingTray();
    fetchOccupiedDatesForTray();
  }

  function openBookingModal(suiteCode = "", defaultTab = "book") {
    clearFeedback();
    if (receiptCard) {
      receiptCard.classList.remove("is-visible");
      receiptCard.hidden = true;
    }
    if (crudModal) {
      crudModal.classList.remove("is-fading-out");
      crudModal.hidden = false;
    }
    if (bookingForm) bookingForm.hidden = false;

    setActiveTab(defaultTab);
    if (suiteCode && !bookingIdInput.value && SUITE_INFO[suiteCode]) {
      selectedTray = [{ suite_code: suiteCode, guests_allocated: Math.min(2, SUITE_INFO[suiteCode].max_guests) }];
      focusedSuiteCode = suiteCode;
    }
    renderBookingTray();
    updateSuitePreview(false);
    crudBackdrop.classList.add("is-open");
    crudBackdrop.setAttribute("aria-hidden", "false");
    renderOccupancyCalendar();
    fetchOccupiedDatesForTray();
    loadBookings();
  }

  function closeBookingModal() {
    crudBackdrop.classList.remove("is-open");
    crudBackdrop.setAttribute("aria-hidden", "true");
    if (receiptCard) {
      receiptCard.classList.remove("is-visible");
      receiptCard.hidden = true;
    }
    if (crudModal) {
      crudModal.classList.remove("is-fading-out");
      crudModal.hidden = false;
    }
  }

  function renderBookingList(bookings, stats, allUnfilteredBookings = null) {
    const myRefs = getMyReservationRefs();
    const rawAll = Array.isArray(allUnfilteredBookings)
      ? allUnfilteredBookings
      : (fullBookingsCache.length ? fullBookingsCache : (Array.isArray(bookings) ? bookings : []));
    const rawList = Array.isArray(bookings) ? bookings : [];

    const guestScopedAll = myRefs.length
      ? rawAll.filter((b) => myRefs.includes(b.booking_ref))
      : rawAll;
    const guestScopedList = myRefs.length
      ? rawList.filter((b) => myRefs.includes(b.booking_ref))
      : rawList;

    cachedBookings = guestScopedList;
    const totalCount = guestScopedAll.length;
    const countConfirmed = guestScopedAll.filter((b) => b.status === "Confirmed").length;
    const countCheckedIn = guestScopedAll.filter((b) => b.status === "Checked-In").length;
    const countPending = guestScopedAll.filter((b) => b.status === "Pending").length;

    if (guestCountBadge) guestCountBadge.textContent = String(totalCount);
    if (statsEl) {
      const activeFilter = filterSelect ? filterSelect.value : "All";
      const filterLabel = activeFilter === "All" ? "" : ` (${activeFilter})`;
      statsEl.textContent = `${cachedBookings.length}${filterLabel} of ${totalCount} stay${totalCount === 1 ? "" : "s"} reserved`;
    }

    const pillAll = document.getElementById("pill-count-all");
    const pillConf = document.getElementById("pill-count-confirmed");
    const pillCheck = document.getElementById("pill-count-checkedin");
    const pillPend = document.getElementById("pill-count-pending");
    if (pillAll) pillAll.textContent = String(totalCount);
    if (pillConf) pillConf.textContent = String(countConfirmed);
    if (pillCheck) pillCheck.textContent = String(countCheckedIn);
    if (pillPend) pillPend.textContent = String(countPending);

    if (!cachedBookings.length) {
      if (bookingListEl) {
        bookingListEl.innerHTML = "";
        bookingListEl.style.display = "none";
      }
      if (emptyStateEl) {
        emptyStateEl.hidden = false;
        emptyStateEl.style.display = "flex";
        const emptyTitle = document.getElementById("empty-title");
        const emptyDesc = document.getElementById("empty-desc");
        const hasSearch = searchInput && searchInput.value.trim() !== "";
        const hasFilter = filterSelect && filterSelect.value !== "All";
        if (hasSearch || hasFilter) {
          if (emptyTitle) emptyTitle.textContent = "No Matching Reservations";
          if (emptyDesc) emptyDesc.textContent = "No personal stays match your current search or status filter.";
        } else {
          if (emptyTitle) emptyTitle.textContent = "No Stays Reserved Yet";
          if (emptyDesc) emptyDesc.textContent = "Reserve your sanctuary above the Neretva to begin your heritage stay.";
        }
      }
      return;
    }

    if (emptyStateEl) {
      emptyStateEl.hidden = true;
      emptyStateEl.style.display = "none";
    }
    if (bookingListEl) {
      bookingListEl.style.display = "flex";
      bookingListEl.innerHTML = cachedBookings
        .map((item) => {
          const totalFormatted = Number(item.total_price).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });
          const suiteData = SUITE_INFO[item.suite_code] || {
            name: "Stari Most Arch Suite",
            pin: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260730_230438_d526b8b6-8a2e-4e3b-9993-3908acae03a7.png",
            kicker: "Bridge View · €240/nt",
          };
          const itemsArr = Array.isArray(item.items) ? item.items : [];
          const suiteBreakdownText = itemsArr.length > 1
            ? `${itemsArr.length} Suites (${itemsArr.map((i) => `${i.suite_name} [${i.guests_allocated}g]`).join(" + ")})`
            : (item.suite_name || suiteData.name);

          const notesHtml = item.special_requests
            ? `<div class="crud-card-request">Your Request: ${escapeHtml(item.special_requests)}</div>`
            : "";
          const refDisplay = item.booking_ref
            ? `<span class="crud-ref-badge tabular">${escapeHtml(item.booking_ref.slice(0, 12).toUpperCase())}</span>`
            : "";

          return `
            <article class="crud-card" data-booking-id="${Number(item.id)}" data-booking-ref="${escapeHtml(item.booking_ref || "")}">
              <div class="crud-card-icon-col">
                <img src="${escapeHtml(suiteData.pin)}" alt="" width="38" height="38" />
              </div>
              <div class="crud-card-main">
                <div class="crud-card-head">
                  ${refDisplay}
                  <h4 class="crud-guest-name">${escapeHtml(item.guest_name)}</h4>
                  <span class="crud-status-tag" data-status="${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
                </div>
                <div class="crud-card-suite-row">
                  <span class="crud-card-suite-name">${escapeHtml(suiteBreakdownText)}</span>
                  <span class="crud-card-suite-meta">· ${escapeHtml(suiteData.kicker || "Bridge View · €240/nt")}</span>
                </div>
                <div class="crud-card-timeline">
                  <div class="timeline-dates">
                    <span>${escapeHtml(item.check_in)}</span>
                    <span class="timeline-arrow" aria-hidden="true">→</span>
                    <span>${escapeHtml(item.check_out)}</span>
                  </div>
                  <div class="timeline-stats">
                    <span>${Number(item.total_nights || item.nights)} nights</span>
                    <span>·</span>
                    <span>${Number(item.total_guests || item.guests)} guests</span>
                    <span>·</span>
                    <span class="timeline-total">€${totalFormatted}</span>
                  </div>
                </div>
                <div class="crud-card-perks">
                  <span>✨ Direct Neretva arch panoramas · Ottoman stonework & private loggia</span>
                </div>
                ${notesHtml}
              </div>
              <div class="crud-card-actions">
                <button class="crud-btn-edit" type="button" data-edit-id="${Number(item.id)}" title="Modify stay dates or suites">✏️ Modify Dates</button>
                <button class="crud-btn-delete" type="button" data-delete-id="${Number(item.id)}" data-ref="${escapeHtml(item.booking_ref || "")}" title="Cancel this reservation">Cancel Stay</button>
              </div>
            </article>
          `;
        })
        .join("");
    }
  }

  async function loadBookings() {
    const search = encodeURIComponent(searchInput ? searchInput.value.trim() : "");
    const status = encodeURIComponent(filterSelect ? filterSelect.value : "All");
    try {
      const response = await fetch(
        `api.php?action=list&search=${search}&status=${status}`,
        { headers: { Accept: "application/json" } }
      );
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Unable to fetch bookings.");
      }
      if (data.csrf_token) {
        csrfToken = data.csrf_token;
      }

      if (Array.isArray(data.suites) && data.suites.length > 0) {
        applySuitesData(data.suites);
      }

      if (search === "" && (status === "All" || status === "")) {
        fullBookingsCache = data.bookings;
      }
      renderBookingList(data.bookings, data.stats, fullBookingsCache.length ? fullBookingsCache : data.bookings);
    } catch (err) {
      showFeedback(err.message || "Unable to connect to reservation service.", true);
    }
  }

  function startEditBooking(id) {
    const record = cachedBookings.find((b) => Number(b.id) === Number(id));
    if (!record) return;
    clearFeedback();
    setActiveTab("book");
    if (receiptCard) {
      receiptCard.classList.remove("is-visible");
      receiptCard.hidden = true;
    }
    if (crudModal) {
      crudModal.classList.remove("is-fading-out");
      crudModal.hidden = false;
    }
    if (bookingForm) bookingForm.hidden = false;

    bookingIdInput.value = String(record.id);
    bookingStatusInput.value = record.status || "Confirmed";
    formModeTitle.textContent = `Modify Stay Dates — Reservation ${record.booking_ref || `#${record.id}`}`;
    submitBtn.textContent = "Save Stay Changes";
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
      selectedTray = [{ suite_code: record.suite_code || "stari-most", guests_allocated: Number(record.guests || 2) }];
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

    renderBookingTray();
    fetchOccupiedDatesForTray();
    updateSuitePreview(true);
  }

  function openFolioReceiptForBooking(id) {
    const record = cachedBookings.find((b) => Number(b.id) === Number(id));
    if (!record) return;
    populateReceiptCard(record);
    if (crudModal) {
      crudModal.classList.add("is-fading-out");
      crudModal.hidden = true;
    }
    if (receiptCard) {
      receiptCard.hidden = false;
      void receiptCard.offsetWidth;
      receiptCard.classList.add("is-visible");
    }
  }

  async function handleDeleteBooking(id, bookingRef = "") {
    clearFeedback();
    const confirmed = window.confirm("Are you sure you wish to cancel this sanctuary reservation?");
    if (!confirmed) return;

    try {
      const response = await fetch("api.php?action=delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({ action: "delete", id: Number(id), csrf_token: csrfToken }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Failed to cancel reservation.");
      }
      if (data.csrf_token) csrfToken = data.csrf_token;
      if (Number(bookingIdInput.value) === Number(id)) {
        resetFormToCreate();
      }
      if (bookingRef) {
        removeMyReservationRef(bookingRef);
      }
      fullBookingsCache = data.bookings || [];
      renderBookingList(data.bookings, data.stats, fullBookingsCache);
      fetchOccupiedDatesForTray();
      showFeedback("Your sanctuary reservation has been cancelled.");
    } catch (err) {
      showFeedback(err.message || "Unable to cancel reservation at this time.", true);
    }
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    clearFeedback();

    const inTime = Date.parse(checkInInput.value);
    const outTime = Date.parse(checkOutInput.value);
    if (!Number.isFinite(inTime) || !Number.isFinite(outTime) || outTime <= inTime) {
      showFeedback("Check-out date must be strictly after check-in date.", true);
      return;
    }

    if (hasOccupiedBetween(checkInInput.value, checkOutInput.value)) {
      showFeedback("Selected dates include occupied nights for one or more chosen suites. Please pick available dates.", true);
      return;
    }

    const totalGuests = Number(guestCountInput.value || 1);
    const combinedMax = getCombinedMaxGuests();
    const maxAllowedGuests = combinedMax + selectedTray.length * 10;
    if (totalGuests > maxAllowedGuests) {
      showFeedback(
        `Total guests (${totalGuests}) exceeds maximum allowable capacity of your selected suites (Max ${maxAllowedGuests} including rollaway bedding). Please add another suite to your tray.`,
        true
      );
      return;
    }

    const editingId = Number(bookingIdInput.value || 0);
    const action = editingId > 0 ? "update" : "create";

    const payload = {
      action,
      csrf_token: csrfToken,
      id: editingId > 0 ? editingId : undefined,
      guest_name: guestNameInput.value.trim(),
      guest_phone: guestPhoneInput ? guestPhoneInput.value.trim() : "",
      guest_email: guestEmailInput.value.trim(),
      suite_code: selectedTray[0]?.suite_code || "stari-most",
      items: selectedTray.map((it) => ({
        suite_code: it.suite_code,
        guests_allocated: Number(it.guests_allocated || 1),
      })),
      check_in: checkInInput.value,
      check_out: checkOutInput.value,
      guests: totalGuests,
      total_guests: totalGuests,
      status: "Confirmed",
      special_requests: guestNotesInput.value.trim(),
    };

    submitBtn.disabled = true;
    try {
      const response = await fetch(`api.php?action=${action}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Could not confirm booking.");
      }
      if (data.csrf_token) csrfToken = data.csrf_token;

      const refCode = data.booking_ref || `MST-${Math.floor(1000 + Math.random() * 9000)}`;
      if (action === "create") {
        addMyReservationRef(refCode);
      }

      fullBookingsCache = data.bookings || [];
      renderBookingList(data.bookings, data.stats, fullBookingsCache);
      fetchOccupiedDatesForTray();

      if (action === "create") {
        const nights = Math.max(1, Math.round((outTime - inTime) / 86400000));
        const createdBookingObj = {
          booking_ref: refCode,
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
        const emailNote = data.email_dispatch?.recipient
          ? `Confirmation folio dispatched to ${data.email_dispatch.recipient} & ready to print.`
          : "Confirmation folio generated & ready to print.";

        populateReceiptCard(createdBookingObj, emailNote);

        if (crudModal) {
          crudModal.classList.add("is-fading-out");
        }

        setTimeout(() => {
          if (crudModal) {
            crudModal.hidden = true;
          }
          if (receiptCard) {
            receiptCard.hidden = false;
            void receiptCard.offsetWidth;
            receiptCard.classList.add("is-visible");
          }
        }, 280);
      } else {
        resetFormToCreate(payload.suite_code);
        showFeedback("Your stay changes have been saved.");
      }
    } catch (err) {
      showFeedback(err.message || "Please check your reservation details.", true);
    } finally {
      submitBtn.disabled = false;
    }
  }

  function initBookingCRUD() {
    setDefaultDates();
    renderBookingTray();
    loadBookings().then(() => fetchOccupiedDatesForTray());

    if (openHeaderBtn) {
      openHeaderBtn.addEventListener("click", () => openBookingModal());
    }
    if (openPanelBtn) {
      openPanelBtn.addEventListener("click", () => openBookingModal());
    }
    if (closeCrudBtn) {
      closeCrudBtn.addEventListener("click", closeBookingModal);
    }
    if (crudBackdrop) {
      crudBackdrop.addEventListener("click", (event) => {
        if (event.target === crudBackdrop) {
          closeBookingModal();
        }
      });
    }
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && crudBackdrop.classList.contains("is-open")) {
        closeBookingModal();
      }
    });

    if (tabBookBtn) {
      tabBookBtn.addEventListener("click", () => setActiveTab("book"));
    }
    if (tabManageBtn) {
      tabManageBtn.addEventListener("click", () => setActiveTab("manage"));
    }

    if (suiteSelectionGrid) {
      suiteSelectionGrid.addEventListener("click", (event) => {
        // 1. Remove suite button
        const removeBtn = event.target.closest("[data-remove-suite]");
        if (removeBtn) {
          removeSuiteFromTray(removeBtn.dataset.removeSuite);
          return;
        }

        // 2. Stepper button (+ / -)
        const stepBtn = event.target.closest("[data-step-suite]");
        if (stepBtn) {
          const sc = stepBtn.dataset.stepSuite;
          const delta = Number(stepBtn.dataset.delta || 0);
          const item = selectedTray.find((i) => i.suite_code === sc);
          if (item) {
            const maxG = SUITE_INFO[sc]?.max_guests || 4;
            const maxAllowed = maxG + 10;
            const currentAlloc = Number(item.guests_allocated || 1);
            const nextAlloc = Math.max(1, Math.min(maxAllowed, currentAlloc + delta));
            item.guests_allocated = nextAlloc;
            const sumGuests = selectedTray.reduce((s, i) => s + Number(i.guests_allocated || 1), 0);
            if (guestCountInput) {
              guestCountInput.value = String(sumGuests);
            }
            renderBookingTray();
            updatePricePreview();
            updateSuitePreview();
          }
          return;
        }

        // 3. Add suite button
        const addBtn = event.target.closest("[data-select-suite]");
        if (addBtn) {
          addSuiteToTray(addBtn.dataset.selectSuite);
          return;
        }

        // 4. Ignore clicks on other footer areas (e.g. whitespace or extra bedding badge)
        if (event.target.closest(".suite-tile-footer")) {
          return;
        }

        // 5. Click whole tile
        const tile = event.target.closest("[data-suite-tile]");
        if (tile) {
          const sc = tile.dataset.suiteTile;
          const isSelected = selectedTray.some((i) => i.suite_code === sc);
          if (isSelected) {
            focusedSuiteCode = sc;
            renderBookingTray();
            fetchOccupiedDatesForTray();
            if (suitePreviewContainer) {
              const card = suitePreviewContainer.querySelector(`[data-preview-suite="${sc}"]`);
              if (card) {
                card.scrollIntoView({ behavior: "smooth", block: "nearest" });
              }
            }
          } else {
            addSuiteToTray(sc);
          }
        }
      });

      suiteSelectionGrid.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          if (event.target && event.target.matches("[data-suite-tile]")) {
            event.preventDefault();
            event.target.click();
          }
        }
      });
    }

    if (suitePreviewContainer) {
      suitePreviewContainer.addEventListener("click", (event) => {
        const card = event.target.closest("[data-preview-suite]");
        if (card) {
          const sc = card.dataset.previewSuite;
          if (sc && SUITE_INFO[sc]) {
            focusedSuiteCode = sc;
            renderBookingTray();
            fetchOccupiedDatesForTray();
          }
        }
      });
    }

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
      calDaysGrid.addEventListener("click", (event) => {
        const dayBtn = event.target.closest("[data-cal-date]");
        if (dayBtn && !dayBtn.disabled) {
          handleCalendarDateClick(dayBtn.dataset.calDate);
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
      });
    }

    // Receipt card actions
    if (receiptCopyBtn) {
      receiptCopyBtn.addEventListener("click", () => {
        const code = receiptRefCode ? receiptRefCode.textContent : "";
        if (code) {
          navigator.clipboard.writeText(code).then(() => {
            const label = receiptCopyBtn.querySelector(".copy-label");
            if (label) {
              label.textContent = "Copied!";
              setTimeout(() => { label.textContent = "Copy Code"; }, 2000);
            }
          }).catch(() => {});
        }
      });
    }

    if (receiptPrintBtn) {
      receiptPrintBtn.addEventListener("click", () => {
        window.print();
      });
    }

    if (receiptViewBookingsBtn) {
      receiptViewBookingsBtn.addEventListener("click", () => {
        if (receiptCard) {
          receiptCard.classList.remove("is-visible");
          receiptCard.hidden = true;
        }
        if (crudModal) {
          crudModal.classList.remove("is-fading-out");
          crudModal.hidden = false;
        }
        setActiveTab("manage");
      });
    }

    if (receiptBookAnotherBtn) {
      receiptBookAnotherBtn.addEventListener("click", () => {
        resetFormToCreate();
        setActiveTab("book");
      });
    }

    if (emptyBookBtn) {
      emptyBookBtn.addEventListener("click", () => {
        setActiveTab("book");
      });
    }

    if (searchInput) searchInput.addEventListener("input", () => loadBookings());
    if (filterSelect) {
      filterSelect.addEventListener("change", () => {
        const val = filterSelect.value;
        document.querySelectorAll(".filter-pill").forEach((p) => {
          p.classList.toggle("is-active", p.dataset.filter === val);
        });
        loadBookings();
      });
    }

    // Filter status pills click handling
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const filterVal = pill.dataset.filter;
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("is-active"));
        pill.classList.add("is-active");
        if (filterSelect) {
          filterSelect.value = filterVal;
        }
        loadBookings();
      });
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
        const deleteBtn = event.target.closest("[data-delete-id]");
        if (deleteBtn) {
          const ref = deleteBtn.dataset.ref || "";
          handleDeleteBooking(Number(deleteBtn.dataset.deleteId), ref);
        }
      });
    }

    document.querySelectorAll(".site-nav a[data-scroll-to]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const offset = Number(link.dataset.scrollTo || 0);
        window.scrollTo({ top: offset, behavior: "smooth" });
      });
    });

    // Cross-tab real-time price & booking sync
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const hotelChannel = new BroadcastChannel("mostar_hotel_channel");
        hotelChannel.onmessage = (event) => {
          if (event.data && (event.data.type === "suites_updated" || event.data.type === "bookings_updated")) {
            loadBookings();
            fetchOccupiedDatesForTray();
          }
        };
      } catch (e) {}
    }

    window.addEventListener("storage", (event) => {
      if (event.key === "mostar_suites_updated" || event.key === "mostar_reservations_updated") {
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
    updateSightSlider();
    requestTick();
  });
  window.addEventListener(
    "pointermove",
    (event) => {
      targetMouseX = event.clientX / window.innerWidth - 0.5;
      targetMouseY = event.clientY / window.innerHeight - 0.5;
      requestTick();
    },
    { passive: true }
  );

  setupSightSlider();
  initBookingCRUD();
  requestTick();
})();
