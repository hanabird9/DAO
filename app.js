/* ==========================================================================
   DAORAE KOREAN BBQ - BUKIT INDAH OUTLET (Version 1.0 Classic)
   Interactive Frontend Logic
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    const Core = window.DaoraeCore;
    const supabaseClient = Core.initSupabaseClient();

    // Sync active version in background (in case admin changed it remotely via Supabase)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("preview") !== "1" && urlParams.get("version") !== "1.0") {
        Core.getActiveVersion(supabaseClient).then(({ version }) => {
            if (version === "1.2") {
                window.location.replace("index.html" + window.location.hash);
            }
        });
    }

    // 1. Navigation Sticky & Active Link logic (rAF throttled to avoid layout thrashing)
    const header = document.querySelector(".header");
    const sections = Array.from(document.querySelectorAll("section[id]"));
    const navLinks = Array.from(document.querySelectorAll(".nav-link"));
    let scrollTicking = false;

    function updateScrollState() {
        scrollTicking = false;
        const scrollY = window.scrollY;
        if (header) {
            header.classList.toggle("scrolled", scrollY > 50);
        }

        let currentSection = "";
        for (const section of sections) {
            const sectionTop = section.offsetTop - 100;
            if (scrollY >= sectionTop && scrollY < sectionTop + section.offsetHeight) {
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

    // 2. Mobile Menu Toggle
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

    // 3. Render Menu items dynamically (with Map lookup for O(1) modal open)
    const menuGrid = document.querySelector(".menu-grid");
    const loadMoreBtnContainer = document.getElementById("menuLoadMoreContainer");
    const loadMoreBtn = document.getElementById("loadMoreMenuBtn");
    const allMenuItems = typeof MENU_ITEMS !== "undefined" ? MENU_ITEMS : [];
    const menuById = new Map(allMenuItems.map(item => [item.id, item]));

    let currentFilteredItems = [];
    let renderedItemsCount = 0;
    const ITEMS_PER_PAGE = 12;

    function renderMenu(items, append = false) {
        if (!menuGrid) return;
        if (!append) {
            menuGrid.innerHTML = "";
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
            card.className = "menu-card reveal";
            card.setAttribute("data-id", item.id);
            card.style.cursor = "pointer";
            card.innerHTML = `
                <div class="menu-card-img-wrapper" style="aspect-ratio: 3/2; overflow: hidden; background-color: var(--color-bg-deep);">
                    <img src="${Core.escapeHtml(item.image)}" alt="${Core.escapeHtml(item.nameEn)}" loading="lazy" width="300" height="200" style="width: 100%; height: 100%; object-fit: cover;">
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
                    <p class="menu-desc" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; font-size: 0.82rem; line-height: 1.4; height: 2.8em; margin-bottom: 15px; color: var(--color-text-standard);">
                        ${Core.escapeHtml(item.descEn)}
                    </p>
                    <div class="menu-card-footer">
                        <div class="menu-view-details" style="font-size: 0.8rem; font-weight: 600; color: var(--color-gold); display: flex; align-items: center; gap: 4px;">
                            <i data-lucide="eye" style="width: 14px; height: 14px;"></i>
                            <span>View Details</span>
                        </div>
                        ${spicyHtml}
                    </div>
                </div>
            `;
            fragment.appendChild(card);
        });

        menuGrid.appendChild(fragment);
        Core.refreshIcons();

        requestAnimationFrame(() => {
            const cards = menuGrid.querySelectorAll(".menu-card:not(.active)");
            cards.forEach(card => card.classList.add("active"));
        });
    }

    function loadMenuChunk(init = false) {
        if (init) {
            renderedItemsCount = 0;
        }
        const nextChunk = currentFilteredItems.slice(renderedItemsCount, renderedItemsCount + ITEMS_PER_PAGE);
        renderMenu(nextChunk, !init);
        renderedItemsCount += nextChunk.length;

        if (loadMoreBtnContainer) {
            loadMoreBtnContainer.style.display = renderedItemsCount < currentFilteredItems.length ? "block" : "none";
        }
    }

    currentFilteredItems = Core.getUniqueMenuItems(allMenuItems);
    loadMenuChunk(true);

    if (loadMoreBtn) {
        loadMoreBtn.addEventListener("click", () => loadMenuChunk(false));
    }

    // 4. Menu Filtering Logic
    const filterButtons = document.querySelectorAll(".filter-btn");
    filterButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            filterButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");

            const category = btn.getAttribute("data-filter");
            if (!menuGrid) return;

            const cards = menuGrid.querySelectorAll(".menu-card");
            cards.forEach(card => {
                card.style.opacity = "0";
                card.style.transform = "translateY(20px)";
            });

            setTimeout(() => {
                currentFilteredItems =
                    category === "all"
                        ? Core.getUniqueMenuItems(allMenuItems)
                        : allMenuItems.filter(item => item.category === category);
                loadMenuChunk(true);
            }, 250);
        });
    });

    // 5. Reservation Form Submission & Dynamic Time Slots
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
        if (holidayCheckbox) {
            holidayCheckbox.addEventListener("change", updateTimeOptions);
        }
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

    // 6. Dynamic Gallery Logic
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
            fragment.appendChild(itemDiv);
        });
        galleryGrid.appendChild(fragment);
    }

    initGallery();

    // 7. Scroll Reveal Animation Logic
    const revealElements = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("active");
                    obs.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.1,
            rootMargin: "0px 0px -50px 0px"
        });
        revealElements.forEach(el => observer.observe(el));
    } else {
        revealElements.forEach(el => el.classList.add("active"));
    }

    // 8. Menu Details Modal Event Handlers
    const modal = document.getElementById("menuDetailModal");
    const closeBtn = document.getElementById("closeMenuModalBtn");
    const modalOverlay = modal ? modal.querySelector(".menu-modal-overlay") : null;

    function openMenuModal(item) {
        if (!modal) return;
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

    if (closeBtn) closeBtn.addEventListener("click", closeMenuModal);
    if (modalOverlay) modalOverlay.addEventListener("click", closeMenuModal);
    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeMenuModal();
    });

    // 9. Fetch and Render Instagram Feed
    const instagramGrid = document.getElementById("instagram-grid");

    async function loadInstagramFeed() {
        if (!instagramGrid) return;
        try {
            const posts = await Core.fetchInstagramPosts();
            if (!posts || posts.length === 0) {
                instagramGrid.innerHTML = '<div class="instagram-placeholder">Follow us @daorae_jb on Instagram to see our posts!</div>';
                return;
            }

            instagramGrid.innerHTML = "";
            const fragment = document.createDocumentFragment();
            posts.slice(0, 4).forEach(post => {
                const item = document.createElement("a");
                item.className = "instagram-item reveal active";
                item.href = post.url;
                item.target = "_blank";
                item.rel = "noopener noreferrer";

                const caption = post.caption || "";
                const shortCaption = caption.length > 80 ? caption.substring(0, 77) + "..." : caption;
                const imgSrc = post.image_local || "";
                const fallbackImg = imgSrc.endsWith(".webp")
                    ? imgSrc.replace(/\.webp$/, ".jpg")
                    : imgSrc.replace(/\.jpg$/, ".webp");

                item.innerHTML = `
                    <img src="${Core.escapeHtml(imgSrc)}" alt="Instagram Post" loading="lazy" width="300" height="300" onerror="this.onerror=null; this.src='${Core.escapeHtml(fallbackImg)}';">
                    <div class="instagram-overlay">
                        <div class="instagram-overlay-icon">
                            <i data-lucide="instagram" style="width: 24px; height: 24px;"></i>
                        </div>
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
        } catch (error) {
            console.error("Error loading Instagram feed:", error);
            instagramGrid.innerHTML = '<div class="instagram-placeholder">Follow us @daorae_jb on Instagram to see our posts!</div>';
        }
    }

    loadInstagramFeed();
});
