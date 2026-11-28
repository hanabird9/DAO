/* ==========================================================================
   DAORAE KOREAN BBQ - BUKIT INDAH OUTLET (Version 1.2 Redesign)
   Interactive Frontend Logic
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    const Core = window.DaoraeCore;
    const supabaseClient = Core.initSupabaseClient();

    // Sync active version in background (in case admin switched to 1.0 remotely)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("preview") !== "1" && urlParams.get("version") !== "1.2") {
        Core.getActiveVersion(supabaseClient).then(({ version }) => {
            if (version === "1.0") {
                window.location.replace("v1.html" + window.location.hash);
            }
        });
    }

    // 1. Live Opening Hours Status Indicator (Malaysia Time UTC+8)
    function updateLiveStatus() {
        const dot = document.getElementById("live-status-dot");
        const text = document.getElementById("live-status-text");
        if (!dot || !text) return;

        const now = new Date();
        const myTime = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" }));
        const day = myTime.getDay();
        const mins = myTime.getHours() * 60 + myTime.getMinutes();
        const isWeekend = day === 0 || day === 6;

        dot.classList.remove("break", "closed");
        if (isWeekend) {
            if (mins >= 690 && mins < 1380) {
                text.textContent = "Open Now · Until 11 PM";
            } else {
                dot.classList.add("closed");
                text.textContent = "Closed · Opens 11:30 AM";
            }
        } else {
            if ((mins >= 690 && mins < 900) || (mins >= 1050 && mins < 1380)) {
                text.textContent = mins < 900 ? "Open · Lunch Until 3 PM" : "Open · Dinner Until 11 PM";
            } else if (mins >= 900 && mins < 1050) {
                dot.classList.add("break");
                text.textContent = "Break Time · Opens 5:30 PM";
            } else {
                dot.classList.add("closed");
                text.textContent = "Closed · Opens 11:30 AM";
            }
        }
    }
    updateLiveStatus();
    setInterval(updateLiveStatus, 60000);

    // 2. Sticky Header & Active Section Link (rAF throttled)
    const header = document.querySelector(".header");
    const sections = Array.from(document.querySelectorAll("section[id]"));
    const navLinks = Array.from(document.querySelectorAll(".nav-link"));
    let scrollTicking = false;

    function updateScrollState() {
        scrollTicking = false;
        const scrollY = window.scrollY;
        if (header) header.classList.toggle("scrolled", scrollY > 40);

        let currentSection = "";
        for (const section of sections) {
            const top = section.offsetTop - 120;
            if (scrollY >= top && scrollY < top + section.offsetHeight) {
                currentSection = section.getAttribute("id") || "";
                break;
            }
        }
        navLinks.forEach(link => {
            link.classList.toggle("active", link.getAttribute("href") === `#${currentSection}`);
        });
    }

    window.addEventListener("scroll", () => {
        if (!scrollTicking) {
            window.requestAnimationFrame(updateScrollState);
            scrollTicking = true;
        }
    }, { passive: true });

    // 3. Mobile Menu Toggle
    const menuToggleBtn = document.querySelector(".menu-toggle");
    const navMenu = document.querySelector(".nav-menu");
    if (menuToggleBtn && navMenu) {
        menuToggleBtn.addEventListener("click", () => {
            navMenu.classList.toggle("active");
            const isOpen = navMenu.classList.contains("active");
            menuToggleBtn.innerHTML = isOpen ? '<i data-lucide="x"></i>' : '<i data-lucide="menu"></i>';
            Core.refreshIcons();
        });
        navLinks.forEach(link => {
            link.addEventListener("click", () => {
                navMenu.classList.remove("active");
                menuToggleBtn.innerHTML = '<i data-lucide="menu"></i>';
                Core.refreshIcons();
            });
        });
    }

    // 4. Interactive Trilingual Menu (Category + Search + Quick Filter + Pagination)
    const menuGrid = document.querySelector(".menu-grid");
    const loadMoreBtnContainer = document.getElementById("menuLoadMoreContainer");
    const loadMoreBtn = document.getElementById("loadMoreMenuBtn");
    const searchInput = document.getElementById("menuSearchInput");
    const searchClearBtn = document.getElementById("menuSearchClear");
    const filterButtons = document.querySelectorAll(".filter-btn");
    const quickChips = document.querySelectorAll(".quick-chip");

    const allMenuItems = typeof MENU_ITEMS !== "undefined" ? MENU_ITEMS : [];
    const menuById = new Map(allMenuItems.map(item => [item.id, item]));

    let activeCategory = "all";
    let activeQuickFilter = "all";
    let searchQuery = "";
    let currentFilteredItems = [];
    let renderedItemsCount = 0;
    const ITEMS_PER_PAGE = 12;

    function computeFilteredMenu() {
        let base = activeCategory === "all"
            ? Core.getUniqueMenuItems(allMenuItems)
            : allMenuItems.filter(item => item.category === activeCategory);

        if (activeQuickFilter === "spicy") {
            base = base.filter(item => (item.spicy || 0) > 0);
        } else if (activeQuickFilter === "signature") {
            base = base.filter(item => Boolean(item.badge));
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            base = base.filter(item =>
                (item.nameEn || "").toLowerCase().includes(q) ||
                (item.nameKo || "").toLowerCase().includes(q) ||
                (item.nameZh || "").toLowerCase().includes(q) ||
                (item.descEn || "").toLowerCase().includes(q)
            );
        }
        return base;
    }

    function renderMenu(items, append = false) {
        if (!menuGrid) return;
        if (!append) menuGrid.innerHTML = "";

        if (!append && items.length === 0) {
            menuGrid.innerHTML = `
                <div class="menu-empty-state">
                    <p style="font-size:1.05rem; color: var(--text-primary); margin-bottom:6px;">No dishes matched your filter</p>
                    <p>Try clearing your search or switching category tabs.</p>
                </div>
            `;
            return;
        }

        const fragment = document.createDocumentFragment();
        items.forEach(item => {
            let spicyHtml = "";
            if (item.spicy > 0) {
                spicyHtml = '<div class="menu-spicy">';
                for (let i = 0; i < item.spicy; i++) {
                    spicyHtml += '<i data-lucide="flame" style="width:14px; height:14px;"></i>';
                }
                spicyHtml += "</div>";
            }

            const card = document.createElement("div");
            card.className = "menu-card reveal active";
            card.setAttribute("data-id", item.id);
            card.innerHTML = `
                <div class="menu-card-img-wrapper">
                    <img src="${Core.escapeHtml(item.image)}" alt="${Core.escapeHtml(item.nameEn)}" loading="lazy" width="300" height="200">
                    ${item.badge ? `<span class="menu-card-badge">${Core.escapeHtml(item.badge)}</span>` : ""}
                </div>
                <div class="menu-card-content">
                    <div class="menu-card-title-row">
                        <div class="menu-titles">
                            <span class="menu-title-ko">${Core.escapeHtml(item.nameKo)}</span>
                            <h3 class="menu-title-en">${Core.escapeHtml(item.nameEn)}</h3>
                            <span class="menu-title-zh">${Core.escapeHtml(item.nameZh)}</span>
                        </div>
                        <span class="menu-price">${Core.escapeHtml(item.price)}</span>
                    </div>
                    <p class="menu-desc">${Core.escapeHtml(item.descEn)}</p>
                    <div class="menu-card-footer">
                        <span class="menu-view-details">
                            <i data-lucide="eye" style="width: 14px; height: 14px;"></i>
                            View Details
                        </span>
                        ${spicyHtml}
                    </div>
                </div>
            `;
            fragment.appendChild(card);
        });

        menuGrid.appendChild(fragment);
        Core.refreshIcons();
    }

    function refreshMenuGrid(reset = true) {
        if (reset) {
            currentFilteredItems = computeFilteredMenu();
            renderedItemsCount = 0;
        }
        const nextChunk = currentFilteredItems.slice(renderedItemsCount, renderedItemsCount + ITEMS_PER_PAGE);
        renderMenu(nextChunk, !reset);
        renderedItemsCount += nextChunk.length;

        if (loadMoreBtnContainer) {
            loadMoreBtnContainer.style.display = renderedItemsCount < currentFilteredItems.length ? "block" : "none";
        }
    }

    refreshMenuGrid(true);

    if (loadMoreBtn) {
        loadMoreBtn.addEventListener("click", () => refreshMenuGrid(false));
    }

    filterButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            filterButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            activeCategory = btn.getAttribute("data-filter") || "all";
            refreshMenuGrid(true);
        });
    });

    quickChips.forEach(chip => {
        chip.addEventListener("click", () => {
            quickChips.forEach(c => c.classList.remove("active"));
            chip.classList.add("active");
            activeQuickFilter = chip.getAttribute("data-quick") || "all";
            refreshMenuGrid(true);
        });
    });

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            searchQuery = searchInput.value.trim();
            if (searchClearBtn) {
                searchClearBtn.style.display = searchQuery ? "block" : "none";
            }
            refreshMenuGrid(true);
        });
    }

    if (searchClearBtn && searchInput) {
        searchClearBtn.addEventListener("click", () => {
            searchInput.value = "";
            searchQuery = "";
            searchClearBtn.style.display = "none";
            refreshMenuGrid(true);
            searchInput.focus();
        });
    }

    // 5. Menu Detail Modal with Prev/Next Navigation
    const modal = document.getElementById("menuDetailModal");
    const closeBtn = document.getElementById("closeMenuModalBtn");
    const modalOverlay = modal ? modal.querySelector(".menu-modal-overlay") : null;
    const prevDishBtn = document.getElementById("prevDishBtn");
    const nextDishBtn = document.getElementById("nextDishBtn");
    let activeModalIndex = -1;

    function openMenuModal(item) {
        if (!modal || !item) return;
        activeModalIndex = currentFilteredItems.findIndex(i => i.id === item.id);

        const modalImg = document.getElementById("modalMenuImg");
        if (modalImg) {
            modalImg.src = item.image;
            modalImg.alt = item.nameEn;
        }
        const setText = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setText("modalMenuNameKo", item.nameKo);
        setText("modalMenuNameEn", item.nameEn);
        setText("modalMenuNameZh", item.nameZh);
        setText("modalMenuPrice", item.price);
        setText("modalMenuDescKo", item.descKo || "설명이 존재하지 않습니다.");
        setText("modalMenuDescEn", item.descEn || "No explanation available.");
        setText("modalMenuDescZh", item.descZh || "暂无介绍。");

        if (prevDishBtn) prevDishBtn.disabled = activeModalIndex <= 0;
        if (nextDishBtn) nextDishBtn.disabled = activeModalIndex < 0 || activeModalIndex >= currentFilteredItems.length - 1;

        modal.classList.add("active");
        document.body.style.overflow = "hidden";
    }

    function closeMenuModal() {
        if (!modal) return;
        modal.classList.remove("active");
        document.body.style.overflow = "";
    }

    if (menuGrid) {
        menuGrid.addEventListener("click", (e) => {
            const card = e.target.closest(".menu-card");
            if (!card) return;
            const item = menuById.get(card.getAttribute("data-id"));
            if (item) openMenuModal(item);
        });
    }

    if (prevDishBtn) {
        prevDishBtn.addEventListener("click", () => {
            if (activeModalIndex > 0) openMenuModal(currentFilteredItems[activeModalIndex - 1]);
        });
    }
    if (nextDishBtn) {
        nextDishBtn.addEventListener("click", () => {
            if (activeModalIndex >= 0 && activeModalIndex < currentFilteredItems.length - 1) {
                openMenuModal(currentFilteredItems[activeModalIndex + 1]);
            }
        });
    }
    if (closeBtn) closeBtn.addEventListener("click", closeMenuModal);
    if (modalOverlay) modalOverlay.addEventListener("click", closeMenuModal);

    // 6. Gallery + Lightbox Modal
    const galleryLightbox = document.getElementById("galleryLightbox");
    const closeLightboxBtn = document.getElementById("closeLightboxBtn");
    const lightboxOverlay = galleryLightbox ? galleryLightbox.querySelector(".menu-modal-overlay") : null;

    function openLightbox(src, title, category) {
        if (!galleryLightbox) return;
        const img = document.getElementById("lightboxImg");
        const titleEl = document.getElementById("lightboxTitle");
        const catEl = document.getElementById("lightboxCategory");
        if (img) { img.src = src; img.alt = title; }
        if (titleEl) titleEl.textContent = title;
        if (catEl) catEl.textContent = category;
        galleryLightbox.classList.add("active");
        document.body.style.overflow = "hidden";
    }

    function closeLightbox() {
        if (!galleryLightbox) return;
        galleryLightbox.classList.remove("active");
        document.body.style.overflow = "";
    }

    if (closeLightboxBtn) closeLightboxBtn.addEventListener("click", closeLightbox);
    if (lightboxOverlay) lightboxOverlay.addEventListener("click", closeLightbox);

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeMenuModal();
            closeLightbox();
        } else if (modal && modal.classList.contains("active")) {
            if (e.key === "ArrowLeft" && activeModalIndex > 0) {
                openMenuModal(currentFilteredItems[activeModalIndex - 1]);
            } else if (e.key === "ArrowRight" && activeModalIndex < currentFilteredItems.length - 1) {
                openMenuModal(currentFilteredItems[activeModalIndex + 1]);
            }
        }
    });

    async function initGallery() {
        const galleryGrid = document.getElementById("gallery-grid");
        if (!galleryGrid) return;

        const gallery = await Core.getGalleryItems(supabaseClient, true);
        galleryGrid.innerHTML = "";
        const fragment = document.createDocumentFragment();

        gallery.forEach(item => {
            const safeSrc = Core.sanitizeImageUrl(item.src);
            if (!safeSrc) return;
            const itemDiv = document.createElement("div");
            itemDiv.className = "gallery-item";
            itemDiv.innerHTML = `
                <img src="${Core.escapeHtml(safeSrc)}" alt="${Core.escapeHtml(item.title)}" loading="lazy">
                <div class="gallery-overlay">
                    <span class="gallery-category">${Core.escapeHtml(item.category)}</span>
                    <h4 class="gallery-title">${Core.escapeHtml(item.title)}</h4>
                </div>
            `;
            itemDiv.addEventListener("click", () => openLightbox(safeSrc, item.title || "", item.category || ""));
            fragment.appendChild(itemDiv);
        });
        galleryGrid.appendChild(fragment);
    }
    initGallery();

    // 7. Reservation Form & Dynamic Time Slots
    const resForm = document.getElementById("whatsappReservationForm");
    const dateInput = document.getElementById("res-date");
    const holidayCheckbox = document.getElementById("res-holiday");
    const timeSelect = document.getElementById("res-time");

    function updateTimeOptions() {
        if (!dateInput || !timeSelect || !dateInput.value) return;
        const isHoliday = holidayCheckbox ? holidayCheckbox.checked : false;
        const groups = Core.getTimeSlotsForDate(dateInput.value, isHoliday);
        const currentValue = timeSelect.value;

        timeSelect.innerHTML = "";
        const defaultOpt = document.createElement("option");
        defaultOpt.value = "";
        defaultOpt.disabled = true;
        defaultOpt.selected = !currentValue;
        defaultOpt.textContent = "Select Time Slot";
        timeSelect.appendChild(defaultOpt);

        groups.forEach(g => {
            const groupEl = document.createElement("optgroup");
            groupEl.label = g.label;
            g.times.forEach(t => {
                const opt = document.createElement("option");
                opt.value = t;
                opt.textContent = t;
                if (t === currentValue) opt.selected = true;
                groupEl.appendChild(opt);
            });
            timeSelect.appendChild(groupEl);
        });
    }

    if (dateInput && timeSelect) {
        dateInput.min = Core.getLocalTodayString();
        dateInput.addEventListener("change", updateTimeOptions);
        if (holidayCheckbox) holidayCheckbox.addEventListener("change", updateTimeOptions);
    }

    if (resForm) {
        resForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const name = (document.getElementById("res-name")?.value || "").trim();
            const phone = (document.getElementById("res-phone")?.value || "").trim();
            const date = document.getElementById("res-date")?.value || "";
            const time = document.getElementById("res-time")?.value || "";
            const pax = document.getElementById("res-pax")?.value || "";
            const remarks = (document.getElementById("res-remarks")?.value || "").trim();

            if (!name || !phone || !date || !time || !pax) {
                alert("Please fill in all required fields (Name, Phone, Date, Time, and Guests Count).");
                return;
            }

            const newReservation = {
                id: "res-" + Date.now(),
                name,
                phone,
                date,
                time,
                pax,
                remarks,
                status: "Pending",
                createdAt: new Date().toISOString()
            };

            await Core.saveReservation(supabaseClient, newReservation);
            const whatsappUrl = Core.buildWhatsAppReservationUrl(newReservation);
            window.open(whatsappUrl, "_blank", "noopener,noreferrer");
            alert("Your reservation has been submitted! We are opening WhatsApp to confirm with our staff.");

            resForm.reset();
            if (timeSelect) {
                timeSelect.innerHTML = '<option value="" disabled selected>Select Time Slot</option>';
            }
        });
    }

    // 8. Instagram Feed
    const instagramGrid = document.getElementById("instagram-grid");
    async function loadInstagramFeed() {
        if (!instagramGrid) return;
        try {
            const posts = await Core.fetchInstagramPosts();
            if (!posts || posts.length === 0) {
                instagramGrid.innerHTML = '<div class="instagram-placeholder">Follow @daorae_jb on Instagram for updates!</div>';
                return;
            }
            instagramGrid.innerHTML = "";
            const fragment = document.createDocumentFragment();
            posts.slice(0, 4).forEach(post => {
                const item = document.createElement("a");
                item.className = "instagram-item";
                item.href = post.url;
                item.target = "_blank";
                item.rel = "noopener noreferrer";

                const caption = post.caption || "";
                const shortCaption = caption.length > 85 ? caption.substring(0, 82) + "..." : caption;
                const imgSrc = post.image_local || "";
                const fallbackImg = imgSrc.endsWith(".webp")
                    ? imgSrc.replace(/\.webp$/, ".jpg")
                    : imgSrc.replace(/\.jpg$/, ".webp");

                item.innerHTML = `
                    <img src="${Core.escapeHtml(imgSrc)}" alt="Instagram Post" loading="lazy" width="300" height="300" onerror="this.onerror=null; this.src='${Core.escapeHtml(fallbackImg)}';">
                    <div class="instagram-overlay">
                        <div class="instagram-overlay-icon"><i data-lucide="instagram" style="width: 22px; height: 22px;"></i></div>
                        <p class="instagram-overlay-caption">${Core.escapeHtml(shortCaption)}</p>
                        <div class="instagram-overlay-likes">
                            <i data-lucide="heart" style="width: 14px; height: 14px; fill: currentColor;"></i>
                            <span>${Number(post.likes) || 0}</span>
                        </div>
                    </div>
                `;
                fragment.appendChild(item);
            });
            instagramGrid.appendChild(fragment);
            Core.refreshIcons();
        } catch (err) {
            console.error("Error loading Instagram feed:", err);
            instagramGrid.innerHTML = '<div class="instagram-placeholder">Follow @daorae_jb on Instagram for updates!</div>';
        }
    }
    loadInstagramFeed();

    // 9. Scroll Reveal
    const revealElements = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("active");
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });
        revealElements.forEach(el => observer.observe(el));
    } else {
        revealElements.forEach(el => el.classList.add("active"));
    }

    Core.refreshIcons();
});
