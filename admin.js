/* ==========================================================================
   DAORAE KOREAN BBQ - ADMIN DASHBOARD SCRIPT
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    const Core = window.DaoraeCore;
    const ADMIN_PASSCODE = "daoraejb1!";
    const AUTH_KEY = "daorae_admin_auth";

    const supabaseClient = Core.initSupabaseClient();
    if (!supabaseClient) {
        console.warn("Supabase SDK is not loaded or config is empty. Falling back to local storage mode.");
    }

    const loginContainer = document.getElementById("login-container");
    const dashboardContainer = document.getElementById("dashboard-container");
    const loginForm = document.getElementById("login-form");
    const loginError = document.getElementById("login-error");
    const passcodeField = document.getElementById("passcode");
    const logoutBtn = document.getElementById("logout-btn");

    let dashboardInitialized = false;

    if (sessionStorage.getItem(AUTH_KEY) === "true") {
        showDashboard();
    } else {
        showLogin();
    }

    loginForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const value = passcodeField.value.trim();
        if (value === ADMIN_PASSCODE) {
            sessionStorage.setItem(AUTH_KEY, "true");
            loginError.style.display = "none";
            passcodeField.value = "";
            showDashboard();
        } else {
            loginError.style.display = "block";
            passcodeField.focus();
        }
    });

    logoutBtn.addEventListener("click", () => {
        sessionStorage.removeItem(AUTH_KEY);
        showLogin();
    });

    function showDashboard() {
        loginContainer.style.display = "none";
        dashboardContainer.style.display = "flex";
        initDashboard();
    }

    function showLogin() {
        dashboardContainer.style.display = "none";
        loginContainer.style.display = "flex";
        passcodeField.focus();
    }

    // 2. Tab Navigation Logic
    const navItems = document.querySelectorAll(".nav-item");
    const tabPanels = document.querySelectorAll(".tab-panel");
    const pageTitle = document.getElementById("page-title");

    navItems.forEach(item => {
        item.addEventListener("click", async () => {
            navItems.forEach(n => n.classList.remove("active"));
            tabPanels.forEach(p => p.classList.remove("active"));

            item.classList.add("active");
            const targetTab = item.getAttribute("data-tab");
            document.getElementById(targetTab).classList.add("active");

            const tabName = item.textContent.trim();
            pageTitle.textContent = tabName === "Overview" ? "Dashboard Overview" : tabName;
            closeMobileSidebar();

            if (targetTab === "tab-overview") {
                await loadMetrics();
                await loadRecentReservations();
            } else if (targetTab === "tab-reservations") {
                await loadAllReservations();
            } else if (targetTab === "tab-gallery") {
                await loadGalleryManager();
            } else if (targetTab === "tab-versions") {
                await loadVersionManager();
            }
        });
    });

    // Mobile Sidebar Toggle Logic
    const mobileMenuBtn = document.getElementById("mobile-menu-btn");
    const adminSidebar = document.getElementById("admin-sidebar");
    const sidebarOverlay = document.getElementById("sidebar-overlay");

    function openMobileSidebar() {
        if (adminSidebar) adminSidebar.classList.add("open");
        if (sidebarOverlay) sidebarOverlay.classList.add("active");
        document.body.style.overflow = "hidden";
    }

    function closeMobileSidebar() {
        if (adminSidebar) adminSidebar.classList.remove("open");
        if (sidebarOverlay) sidebarOverlay.classList.remove("active");
        document.body.style.overflow = "";
    }

    if (mobileMenuBtn) mobileMenuBtn.addEventListener("click", openMobileSidebar);
    if (sidebarOverlay) sidebarOverlay.addEventListener("click", closeMobileSidebar);

    const viewAllResLink = document.getElementById("view-all-res-link");
    if (viewAllResLink) {
        viewAllResLink.addEventListener("click", () => {
            document.querySelector('[data-tab="tab-reservations"]').click();
        });
    }

    // 3. Data Fetching
    async function getReservations() {
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient
                    .from("reservations")
                    .select("*")
                    .order("createdAt", { ascending: false });
                if (error) throw error;
                return data || [];
            } catch (err) {
                console.error("Supabase fetch reservations failed, using local fallback:", err);
            }
        }
        return JSON.parse(localStorage.getItem("daorae_reservations") || "[]");
    }

    async function getGallery() {
        return Core.getGalleryItems(supabaseClient, false);
    }

    async function initDashboard() {
        Core.refreshIcons();

        const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
        document.getElementById("current-date-str").textContent = new Date().toLocaleDateString("en-US", options);

        if (!dashboardInitialized) {
            setupGalleryForm();
            setupReservationFilters();
            setupVersionSwitcher();
            dashboardInitialized = true;
        }

        await loadMetrics();
        await loadRecentReservations();
        await loadVersionManager();
    }

    async function loadMetrics() {
        const [reservations, gallery] = await Promise.all([getReservations(), getGallery()]);

        document.getElementById("stat-total-res").textContent = reservations.length;
        document.getElementById("stat-pending-res").textContent = reservations.filter(r => r.status === "Pending").length;
        document.getElementById("stat-confirmed-res").textContent = reservations.filter(r => r.status === "Confirmed").length;
        document.getElementById("stat-gallery-count").textContent = gallery.length;
    }

    // 4. Reservations Management
    function renderReservationActions(res) {
        const safeId = Core.escapeHtml(res.id);
        return `
            <div class="action-btn-group">
                ${res.status === "Pending" ? `
                    <button class="btn-icon confirm" onclick="updateReservationStatus('${safeId}', 'Confirmed')" title="Confirm Reservation">
                        <i data-lucide="check"></i>
                    </button>
                    <button class="btn-icon cancel" onclick="updateReservationStatus('${safeId}', 'Cancelled')" title="Cancel Reservation">
                        <i data-lucide="x"></i>
                    </button>
                ` : ""}
                <button class="btn-icon delete" onclick="deleteReservation('${safeId}')" title="Delete Log">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `;
    }

    async function loadRecentReservations() {
        const listContainer = document.getElementById("recent-reservations-list");
        if (!listContainer) return;

        const reservations = await getReservations();
        reservations.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        const recent = reservations.slice(0, 5);

        listContainer.innerHTML = "";
        if (recent.length === 0) {
            listContainer.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--color-text-muted);">No reservations found yet.</td></tr>';
            return;
        }

        const fragment = document.createDocumentFragment();
        recent.forEach(res => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td data-label="Name"><strong>${Core.escapeHtml(res.name)}</strong><br><span style="font-size:0.8rem; color:var(--color-text-muted); font-weight:500;">${res.phone ? Core.escapeHtml(res.phone) : "N/A"}</span></td>
                <td data-label="Date / Time">${Core.escapeHtml(res.date)} <span style="color: var(--color-text-muted); font-size:0.8rem;">at ${Core.escapeHtml(res.time)}</span></td>
                <td data-label="Guests">${Core.escapeHtml(res.pax)} Pax</td>
                <td data-label="Requests" style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    ${res.remarks ? Core.escapeHtml(res.remarks) : '<span style="color: var(--color-text-muted); font-style:italic;">None</span>'}
                </td>
                <td data-label="Status"><span class="badge badge-${Core.escapeHtml((res.status || "pending").toLowerCase())}">${Core.escapeHtml(res.status)}</span></td>
                <td data-label="">${renderReservationActions(res)}</td>
            `;
            fragment.appendChild(tr);
        });
        listContainer.appendChild(fragment);
        Core.refreshIcons();
    }

    let activeResFilter = "all";
    function setupReservationFilters() {
        const filters = document.querySelectorAll("[data-res-filter]");
        filters.forEach(btn => {
            btn.addEventListener("click", async () => {
                filters.forEach(f => f.classList.remove("active"));
                btn.classList.add("active");
                activeResFilter = btn.getAttribute("data-res-filter");
                await loadAllReservations();
            });
        });
    }

    async function loadAllReservations() {
        const listContainer = document.getElementById("all-reservations-list");
        if (!listContainer) return;

        let reservations = await getReservations();
        reservations.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (activeResFilter !== "all") {
            reservations = reservations.filter(r => r.status === activeResFilter);
        }

        listContainer.innerHTML = "";
        if (reservations.length === 0) {
            listContainer.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--color-text-muted); padding:30px;">No matching reservations.</td></tr>';
            return;
        }

        const fragment = document.createDocumentFragment();
        reservations.forEach(res => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td data-label="Name"><strong>${Core.escapeHtml(res.name)}</strong><br><span style="font-size:0.8rem; color:var(--color-text-muted); font-weight:500;">${res.phone ? Core.escapeHtml(res.phone) : "N/A"}</span></td>
                <td data-label="Date">${Core.escapeHtml(res.date)}</td>
                <td data-label="Time">${Core.escapeHtml(res.time)}</td>
                <td data-label="Guests">${Core.escapeHtml(res.pax)} Pax</td>
                <td data-label="Requests">${res.remarks ? Core.escapeHtml(res.remarks) : '<span style="color: var(--color-text-muted); font-style:italic;">None</span>'}</td>
                <td data-label="Status"><span class="badge badge-${Core.escapeHtml((res.status || "pending").toLowerCase())}">${Core.escapeHtml(res.status)}</span></td>
                <td data-label="">${renderReservationActions(res)}</td>
            `;
            fragment.appendChild(tr);
        });
        listContainer.appendChild(fragment);
        Core.refreshIcons();
    }

    window.updateReservationStatus = async function (id, newStatus) {
        let updatedCloud = false;
        if (supabaseClient) {
            try {
                const { error } = await supabaseClient
                    .from("reservations")
                    .update({ status: newStatus })
                    .eq("id", id);
                if (error) throw error;
                updatedCloud = true;
            } catch (err) {
                console.error("Supabase update error, falling back to local:", err);
            }
        }
        if (!updatedCloud) {
            const reservations = JSON.parse(localStorage.getItem("daorae_reservations") || "[]");
            const index = reservations.findIndex(r => r.id === id);
            if (index !== -1) {
                reservations[index].status = newStatus;
                localStorage.setItem("daorae_reservations", JSON.stringify(reservations));
            }
        }

        await loadMetrics();
        const activeTabId = document.querySelector(".nav-item.active")?.getAttribute("data-tab");
        if (activeTabId === "tab-overview") {
            await loadRecentReservations();
        } else {
            await loadAllReservations();
        }
    };

    window.deleteReservation = async function (id) {
        if (!confirm("Are you sure you want to delete this reservation log permanently?")) return;

        let deletedCloud = false;
        if (supabaseClient) {
            try {
                const { error } = await supabaseClient
                    .from("reservations")
                    .delete()
                    .eq("id", id);
                if (error) throw error;
                deletedCloud = true;
            } catch (err) {
                console.error("Supabase delete error, falling back to local:", err);
            }
        }
        if (!deletedCloud) {
            let reservations = JSON.parse(localStorage.getItem("daorae_reservations") || "[]");
            reservations = reservations.filter(r => r.id !== id);
            localStorage.setItem("daorae_reservations", JSON.stringify(reservations));
        }

        await loadMetrics();
        const activeTabId = document.querySelector(".nav-item.active")?.getAttribute("data-tab");
        if (activeTabId === "tab-overview") {
            await loadRecentReservations();
        } else {
            await loadAllReservations();
        }
    };

    // 5. Gallery Manager
    let gallerySourceType = "file";
    const btnSrcFile = document.getElementById("btn-src-file");
    const btnSrcUrl = document.getElementById("btn-src-url");
    const inputGroupFile = document.getElementById("input-group-file");
    const inputGroupUrl = document.getElementById("input-group-url");
    const photoFileInput = document.getElementById("photo-file");
    const uploadedFileName = document.getElementById("uploaded-file-name");

    function setupGalleryForm() {
        btnSrcFile.addEventListener("click", () => {
            btnSrcFile.classList.add("active");
            btnSrcUrl.classList.remove("active");
            inputGroupFile.style.display = "block";
            inputGroupUrl.style.display = "none";
            gallerySourceType = "file";
        });

        btnSrcUrl.addEventListener("click", () => {
            btnSrcUrl.classList.add("active");
            btnSrcFile.classList.remove("active");
            inputGroupUrl.style.display = "block";
            inputGroupFile.style.display = "none";
            gallerySourceType = "url";
        });

        photoFileInput.addEventListener("change", (e) => {
            uploadedFileName.textContent = e.target.files.length > 0 ? e.target.files[0].name : "No file selected";
        });

        const addPhotoForm = document.getElementById("add-photo-form");
        addPhotoForm.addEventListener("submit", async (e) => {
            e.preventDefault();

            const title = document.getElementById("photo-title").value.trim();
            const category = document.getElementById("photo-category").value.trim();
            const submitBtn = addPhotoForm.querySelector('button[type="submit"]');
            const originalHtml = submitBtn.innerHTML;

            if (gallerySourceType === "file") {
                const files = photoFileInput.files;
                if (files.length === 0) {
                    alert("Please choose an image file to upload.");
                    return;
                }
                const file = files[0];
                const reader = new FileReader();

                submitBtn.disabled = true;
                submitBtn.textContent = "Processing Image...";

                reader.onload = async function (evt) {
                    try {
                        const compressedBase64 = await compressImage(evt.target.result, 1000, 1000, 0.7);
                        await savePhoto(compressedBase64, category, title);
                    } catch (err) {
                        console.error("Compression/Upload error:", err);
                        alert("An error occurred while uploading. Please try again.");
                    } finally {
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = originalHtml;
                        Core.refreshIcons();
                        addPhotoForm.reset();
                        uploadedFileName.textContent = "No file selected";
                    }
                };
                reader.readAsDataURL(file);
            } else {
                const url = document.getElementById("photo-url").value.trim();
                const safeUrl = Core.sanitizeImageUrl(url);
                if (!safeUrl) {
                    alert("Please enter a valid http(s) image URL.");
                    return;
                }
                submitBtn.disabled = true;
                submitBtn.textContent = "Saving...";
                try {
                    await savePhoto(safeUrl, category, title);
                    addPhotoForm.reset();
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalHtml;
                    Core.refreshIcons();
                }
            }
        });
    }

    async function savePhoto(src, category, title) {
        const newPhoto = { src, category, title };
        let savedCloud = false;
        if (supabaseClient) {
            try {
                const { error } = await supabaseClient.from("gallery").insert([newPhoto]);
                if (error) throw error;
                savedCloud = true;
            } catch (err) {
                console.error("Supabase save photo failed, using local:", err);
            }
        }
        if (!savedCloud) {
            const gallery = JSON.parse(localStorage.getItem("daorae_gallery") || "null") || [...Core.DEFAULT_GALLERY];
            gallery.push(newPhoto);
            localStorage.setItem("daorae_gallery", JSON.stringify(gallery));
        }

        await Promise.all([loadGalleryManager(), loadMetrics()]);
        alert("Photo successfully added to website gallery!");
    }

    async function loadGalleryManager() {
        const gridContainer = document.getElementById("admin-gallery-grid-list");
        if (!gridContainer) return;

        const gallery = await getGallery();
        gridContainer.innerHTML = "";
        const fragment = document.createDocumentFragment();

        gallery.forEach((item, index) => {
            const safeSrc = Core.sanitizeImageUrl(item.src);
            if (!safeSrc) return;
            const itemDiv = document.createElement("div");
            itemDiv.className = "admin-gallery-item";
            const deleteArg = item.id !== undefined && item.id !== null ? `'${Core.escapeHtml(item.id)}'` : index;
            itemDiv.innerHTML = `
                <img src="${Core.escapeHtml(safeSrc)}" alt="${Core.escapeHtml(item.title)}">
                <button class="delete-photo-btn" onclick="deletePhoto(${deleteArg})" title="Delete Photo">
                    <i data-lucide="trash-2"></i>
                </button>
                <div class="admin-gallery-info">
                    <h4>${Core.escapeHtml(item.title)}</h4>
                    <span>${Core.escapeHtml(item.category)}</span>
                </div>
            `;
            fragment.appendChild(itemDiv);
        });
        gridContainer.appendChild(fragment);
        Core.refreshIcons();
    }

    window.deletePhoto = async function (idOrIndex) {
        if (!confirm("Are you sure you want to remove this photo from the website gallery?")) return;

        if (supabaseClient && typeof idOrIndex === "string") {
            try {
                const { error } = await supabaseClient
                    .from("gallery")
                    .delete()
                    .eq("id", idOrIndex);
                if (error) throw error;
            } catch (err) {
                console.error("Supabase delete photo failed:", err);
                alert("Database connection error. Unable to delete photo.");
                return;
            }
        } else {
            const gallery = JSON.parse(localStorage.getItem("daorae_gallery") || "null") || [...Core.DEFAULT_GALLERY];
            gallery.splice(parseInt(idOrIndex, 10), 1);
            localStorage.setItem("daorae_gallery", JSON.stringify(gallery));
        }

        await Promise.all([loadGalleryManager(), loadMetrics()]);
    };

    // 6. Website Version Switcher (v1.0 vs v1.2)
    function updateVersionUI(activeVersion, syncSource) {
        const pill = document.getElementById("admin-active-version-pill");
        const liveLink = document.getElementById("live-website-link");
        const syncBadge = document.getElementById("version-sync-status");
        const sqlHint = document.getElementById("supabase-version-hint");

        if (pill) pill.textContent = `Active: v${activeVersion}`;
        if (liveLink) liveLink.href = activeVersion === "1.0" ? "v1.html" : "index.html";

        if (syncBadge) {
            syncBadge.textContent = syncSource === "supabase" ? "Synced: Supabase + Local" : "Saved: Browser Local";
        }
        if (sqlHint) {
            sqlHint.style.display = syncSource === "supabase" ? "none" : "block";
        }

        const card10 = document.querySelector('[data-version-card="1.0"]');
        const card12 = document.querySelector('[data-version-card="1.2"]');
        const badge10 = document.getElementById("badge-v10");
        const badge12 = document.getElementById("badge-v12");
        const btn10 = document.getElementById("btn-activate-v10");
        const btn12 = document.getElementById("btn-activate-v12");

        const is10 = activeVersion === "1.0";
        if (card10) card10.classList.toggle("is-active", is10);
        if (card12) card12.classList.toggle("is-active", !is10);
        if (badge10) badge10.style.display = is10 ? "inline-block" : "none";
        if (badge12) badge12.style.display = !is10 ? "inline-block" : "none";
        if (btn10) btn10.disabled = is10;
        if (btn12) btn12.disabled = !is10;
    }

    async function loadVersionManager() {
        const { version, source } = await Core.getActiveVersion(supabaseClient);
        updateVersionUI(version, source);
    }

    function setupVersionSwitcher() {
        const btn10 = document.getElementById("btn-activate-v10");
        const btn12 = document.getElementById("btn-activate-v12");

        async function switchTo(version) {
            const result = await Core.setActiveVersion(supabaseClient, version);
            updateVersionUI(version, result.savedToCloud ? "supabase" : "local");
            alert(`Live website switched to Version ${version}!`);
        }

        if (btn10) btn10.addEventListener("click", () => switchTo("1.0"));
        if (btn12) btn12.addEventListener("click", () => switchTo("1.2"));
    }

    // Helper: client-side image compression
    function compressImage(base64Str, maxWidth, maxHeight, quality) {
        return new Promise((resolve) => {
            const img = new Image();
            img.src = base64Str;
            img.onload = function () {
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }
                } else if (height > maxHeight) {
                    width = Math.round((width * maxHeight) / height);
                    height = maxHeight;
                }

                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.onerror = () => resolve(base64Str);
        });
    }
});
