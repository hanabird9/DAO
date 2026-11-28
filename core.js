/* ==========================================================================
   DAORAE KOREAN BBQ - SHARED CORE UTILITIES & DATA LAYER
   Shared across Frontend v1.0, Frontend v1.2, and Admin Dashboard
   ========================================================================== */

(function (global) {
    "use strict";

    const WHATSAPP_PHONE_NUMBER = "60126398303";
    const VERSION_STORAGE_KEY = "daorae_frontend_version";
    const DEFAULT_VERSION = "1.2";

    const DEFAULT_GALLERY = [
        {
            src: "assets/menu/wang_galbi.jpg",
            category: "Beef BBQ",
            title: "Charcoal Sizzled Wang Galbi"
        },
        {
            src: "assets/menu/samgyeopsal.jpg",
            category: "Pork BBQ",
            title: "Pristine Samgyeopsal"
        },
        {
            src: "assets/menu/sundubu_jjigae.jpg",
            category: "Korean Stews",
            title: "Fiery Sundubu Jjigae"
        },
        {
            src: "assets/interior.jpg",
            category: "Interior",
            title: "Warm Dining Ambience"
        }
    ];

    function escapeHtml(unsafe) {
        if (unsafe === null || unsafe === undefined) return "";
        return String(unsafe)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function sanitizeImageUrl(url) {
        if (!url || typeof url !== "string") return "";
        const trimmed = url.trim();
        if (
            trimmed.startsWith("assets/") ||
            trimmed.startsWith("./assets/") ||
            trimmed.startsWith("data:image/") ||
            trimmed.startsWith("https://") ||
            trimmed.startsWith("http://")
        ) {
            return trimmed;
        }
        return "";
    }

    function getLocalTodayString() {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, "0");
        const d = String(now.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    function parseLocalDate(dateStr) {
        if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
        const [y, m, d] = dateStr.split("-").map(Number);
        return new Date(y, m - 1, d);
    }

    function refreshIcons() {
        if (typeof global.lucide !== "undefined" && typeof global.lucide.createIcons === "function") {
            global.lucide.createIcons();
        }
    }

    let _supabaseClient = null;
    let _keepAliveStarted = false;

    function initSupabaseClient() {
        if (_supabaseClient) return _supabaseClient;
        if (
            typeof SUPABASE_URL !== "undefined" &&
            SUPABASE_URL !== "" &&
            typeof SUPABASE_ANON_KEY !== "undefined" &&
            typeof global.supabase !== "undefined"
        ) {
            _supabaseClient = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            initSupabaseKeepAlive(_supabaseClient);
        }
        return _supabaseClient;
    }

    function initSupabaseKeepAlive(client, intervalMinutes = 15) {
        if (!client || _keepAliveStarted) return;
        _keepAliveStarted = true;

        async function pingDatabase() {
            try {
                const { error } = await client
                    .from("gallery")
                    .select("id", { count: "exact", head: true })
                    .limit(1);

                if (error && typeof SUPABASE_URL !== "undefined") {
                    fetch(`${SUPABASE_URL}/rest/v1/`, {
                        headers: {
                            apikey: SUPABASE_ANON_KEY,
                            Authorization: `Bearer ${SUPABASE_ANON_KEY}`
                        }
                    }).catch(() => {});
                }
            } catch (err) {
                console.debug("[Supabase Keep-Alive] Ping note:", err.message);
            }
        }

        pingDatabase();
        setInterval(pingDatabase, intervalMinutes * 60 * 1000);
    }

    async function getGalleryItems(client, seedIfEmpty = false) {
        if (client) {
            try {
                const { data, error } = await client
                    .from("gallery")
                    .select("*")
                    .order("id", { ascending: true });

                if (error) throw error;
                if (data && data.length > 0) return data;

                if (seedIfEmpty) {
                    const { error: seedError } = await client
                        .from("gallery")
                        .insert(DEFAULT_GALLERY.map(item => ({
                            src: item.src,
                            category: item.category,
                            title: item.title
                        })));
                    if (!seedError) {
                        const { data: seeded } = await client
                            .from("gallery")
                            .select("*")
                            .order("id", { ascending: true });
                        if (seeded && seeded.length > 0) return seeded;
                    }
                    return DEFAULT_GALLERY;
                }
                return [];
            } catch (err) {
                console.error("Supabase Gallery fetch failed, using fallback:", err);
            }
        }

        const local = JSON.parse(localStorage.getItem("daorae_gallery") || "null");
        if (!local || local.length === 0) {
            localStorage.setItem("daorae_gallery", JSON.stringify(DEFAULT_GALLERY));
            return DEFAULT_GALLERY;
        }
        return local;
    }

    async function saveReservation(client, reservation) {
        let savedToCloud = false;
        if (client) {
            try {
                const { error } = await client.from("reservations").insert([reservation]);
                if (error) throw error;
                savedToCloud = true;
            } catch (err) {
                console.error("Supabase Save Error, falling back to localStorage:", err);
            }
        }

        if (!savedToCloud) {
            const reservations = JSON.parse(localStorage.getItem("daorae_reservations") || "[]");
            reservations.push(reservation);
            localStorage.setItem("daorae_reservations", JSON.stringify(reservations));
        }
        return savedToCloud;
    }

    function getTimeSlotsForDate(dateValue, isHoliday) {
        const selectedDate = parseLocalDate(dateValue);
        const dayOfWeek = selectedDate ? selectedDate.getDay() : 1;
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        if (isWeekend || isHoliday) {
            return [
                {
                    label: "Continuous Business Hours (No Break)",
                    times: [
                        "11:30 AM", "12:00 PM", "12:30 PM", "01:00 PM", "01:30 PM", "02:00 PM",
                        "02:30 PM", "03:00 PM", "03:30 PM", "04:00 PM", "04:30 PM", "05:00 PM",
                        "05:30 PM", "06:00 PM", "06:30 PM", "07:00 PM", "07:30 PM", "08:00 PM",
                        "08:30 PM", "09:00 PM", "09:30 PM", "10:00 PM"
                    ]
                }
            ];
        }

        return [
            {
                label: "Lunch Hours",
                times: ["11:30 AM", "12:00 PM", "12:30 PM", "01:00 PM", "01:30 PM", "02:00 PM"]
            },
            {
                label: "Dinner Hours",
                times: [
                    "05:30 PM", "06:00 PM", "06:30 PM", "07:00 PM",
                    "07:30 PM", "08:00 PM", "08:30 PM", "09:00 PM",
                    "09:30 PM", "10:00 PM"
                ]
            }
        ];
    }

    function buildWhatsAppReservationUrl({ name, phone, date, time, pax, remarks }) {
        let message = "Hello Daorae Korean BBQ Bukit Indah! 👋\n\n";
        message += "I would like to make a table reservation:\n";
        message += `👤 Name: ${name}\n`;
        message += `📞 Phone: ${phone}\n`;
        message += `📅 Date: ${date}\n`;
        message += `⏰ Time: ${time}\n`;
        message += `👥 Guests: ${pax} pax\n`;
        if (remarks) {
            message += `💬 Special Requests: ${remarks}\n`;
        }
        message += "\nThank you! Please confirm if a table is available.";
        return `https://api.whatsapp.com/send?phone=${WHATSAPP_PHONE_NUMBER}&text=${encodeURIComponent(message)}`;
    }

    function getUniqueMenuItems(items) {
        if (!Array.isArray(items)) return [];
        const unique = [];
        const seen = new Set();
        for (const item of items) {
            if (item.category === "beverage") continue;
            const compareName = (item.nameEn || "").trim().toLowerCase();
            if (!seen.has(compareName)) {
                seen.add(compareName);
                unique.push(item);
            }
        }
        return unique;
    }

    async function fetchInstagramPosts() {
        const response = await fetch("data/instagram_posts.json?v=" + Date.now());
        if (!response.ok) {
            throw new Error("Failed to load instagram posts");
        }
        return response.json();
    }

    function getLocalVersion() {
        const stored = localStorage.getItem(VERSION_STORAGE_KEY);
        return stored === "1.0" || stored === "1.2" ? stored : DEFAULT_VERSION;
    }

    async function getActiveVersion(client) {
        const localVer = getLocalVersion();
        if (!client) return { version: localVer, source: "local" };

        try {
            const { data, error } = await client
                .from("site_settings")
                .select("value")
                .eq("key", "frontend_version")
                .maybeSingle();

            if (!error && data && (data.value === "1.0" || data.value === "1.2")) {
                localStorage.setItem(VERSION_STORAGE_KEY, data.value);
                return { version: data.value, source: "supabase" };
            }
        } catch (err) {
            console.debug("[Version] Supabase site_settings unavailable, using localStorage:", err.message);
        }
        return { version: localVer, source: "local" };
    }

    async function setActiveVersion(client, version) {
        if (version !== "1.0" && version !== "1.2") {
            throw new Error("Invalid version. Expected '1.0' or '1.2'.");
        }
        localStorage.setItem(VERSION_STORAGE_KEY, version);

        if (!client) return { savedToCloud: false };

        try {
            const { error } = await client
                .from("site_settings")
                .upsert(
                    { key: "frontend_version", value: version, updated_at: new Date().toISOString() },
                    { onConflict: "key" }
                );
            if (error) throw error;
            return { savedToCloud: true };
        } catch (err) {
            console.warn("[Version] Saved locally; Supabase site_settings sync skipped:", err.message);
            return { savedToCloud: false, error: err.message };
        }
    }

    global.DaoraeCore = {
        WHATSAPP_PHONE_NUMBER,
        VERSION_STORAGE_KEY,
        DEFAULT_VERSION,
        DEFAULT_GALLERY,
        escapeHtml,
        sanitizeImageUrl,
        getLocalTodayString,
        parseLocalDate,
        refreshIcons,
        initSupabaseClient,
        getGalleryItems,
        saveReservation,
        getTimeSlotsForDate,
        buildWhatsAppReservationUrl,
        getUniqueMenuItems,
        fetchInstagramPosts,
        getLocalVersion,
        getActiveVersion,
        setActiveVersion
    };
})(window);
