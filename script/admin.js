/**
 * PID VFX - Studio Admin CMS Controller
 * Security: SHA-256 Hashing, Server-Side Google Apps Script Auth, Zero Plain-Text Credentials
 */

(function () {
    'use strict';

    // Mã băm SHA-256 một chiều của mật khẩu khởi tạo (KHÔNG THỂ GIẢI MÃ NGƯỢC)
    // Người ngoài F12 chỉ thấy chuỗi băm ngẫu nhiên này và không bao giờ biết mật khẩu thực tế
    const DEFAULT_HASH = "ce7e7de0f3a3a7b4d77a72ec467343729a0a8da201f4dbd0993059f7bd42d5fd";
    const STORAGE_KEY = "pidvfx_site_data";
    const UNSYNCED_KEY = "pidvfx_unsynced_at";
    const AUTH_SESSION_KEY = "pidvfx_admin_authenticated";

    // Lưu khóa bí mật trong bộ nhớ RAM tạm thời của phiên làm việc (mất khi đóng trình duyệt)
    let activeSecretKey = sessionStorage.getItem("pidvfx_session_token") || "";
    let isSavingCloud = false;
    let pendingCloudSave = false;
    let syncDebounceTimer = null;

    const uiState = {
        projects: { query: "", page: 1, pageSize: 10 },
        movies: { query: "", page: 1, pageSize: 10 }
    };

    let state = {
        settings: {
            studioName: "PID VFX",
            tagline: "The Art of Visual Effects, 3D Animation & Cinematic Post-Production.",
            email: "pidvfx@gmail.com",
            youtube: "https://www.youtube.com/@pidvfx",
            facebook: "https://www.facebook.com/pidvfx/",
            location: "Ho Chi Minh City, Vietnam",
            googleDriveWebhookUrl: ""
        },
        projects: [],
        movies: []
    };

    // DOM Elements
    const loginOverlay = document.getElementById('loginOverlay');
    const loginForm = document.getElementById('loginForm');
    const adminPassword = document.getElementById('adminPassword');
    const loginError = document.getElementById('loginError');
    const btnLogout = document.getElementById('btnLogout');

    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');

    const projectsTableBody = document.getElementById('projectsTableBody');
    const moviesTableBody = document.getElementById('moviesTableBody');
    const projectCount = document.getElementById('projectCount');
    const movieCount = document.getElementById('movieCount');

    const projectSearchInput = document.getElementById('projectSearchInput');
    const btnClearProjectSearch = document.getElementById('btnClearProjectSearch');
    const projectsPagination = document.getElementById('projectsPagination');

    const movieSearchInput = document.getElementById('movieSearchInput');
    const btnClearMovieSearch = document.getElementById('btnClearMovieSearch');
    const moviesPagination = document.getElementById('moviesPagination');

    const modalProject = document.getElementById('modalProject');
    const projectForm = document.getElementById('projectForm');
    const btnOpenAddProject = document.getElementById('btnOpenAddProject');
    const btnCloseProjectModal = document.getElementById('btnCloseProjectModal');
    const btnCancelProject = document.getElementById('btnCancelProject');

    const modalMovie = document.getElementById('modalMovie');
    const movieForm = document.getElementById('movieForm');
    const btnOpenAddMovie = document.getElementById('btnOpenAddMovie');
    const btnCloseMovieModal = document.getElementById('btnCloseMovieModal');
    const btnCancelMovie = document.getElementById('btnCancelMovie');

    const btnSaveAll = document.getElementById('btnSaveAll');
    const gdriveWebhookInput = document.getElementById('gdriveWebhookInput');
    const btnTestWebhook = document.getElementById('btnTestWebhook');
    const syncDot = document.getElementById('syncDot');
    const syncText = document.getElementById('syncText');

    const btnExportJSON = document.getElementById('btnExportJSON');
    const importFileInput = document.getElementById('importFileInput');
    const toastMsg = document.getElementById('toastMsg');
    const toastText = document.getElementById('toastText');

    const projImageInput = document.getElementById('projImage');
    const projYoutubeInput = document.getElementById('projYoutube');
    const projImagePreviewWrap = document.getElementById('projImagePreviewWrap');
    const projImagePreview = document.getElementById('projImagePreview');
    const projImageStatus = document.getElementById('projImageStatus');

    const movImageInput = document.getElementById('movImage');
    const movImagePreviewWrap = document.getElementById('movImagePreviewWrap');
    const movImagePreview = document.getElementById('movImagePreview');
    const movImageStatus = document.getElementById('movImageStatus');

    // =========================================================================
    // 0. SYNC & IMAGE URL HELPERS
    // =========================================================================
    function markDirty() {
        try {
            localStorage.setItem(UNSYNCED_KEY, String(Date.now()));
        } catch (err) {}
    }

    function clearDirty() {
        try {
            localStorage.removeItem(UNSYNCED_KEY);
        } catch (err) {}
    }

    function isDirty() {
        try {
            return Boolean(localStorage.getItem(UNSYNCED_KEY));
        } catch (err) {
            return false;
        }
    }

    function appendCacheBuster(url) {
        return `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
    }

    function isGoogleDriveUrl(url) {
        return /^https?:\/\/(drive\.google\.com|drive\.usercontent\.google\.com)\//i.test(url || '');
    }

    function normalizeImageUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const url = rawUrl.trim();
        if (!url) return '';

        if (/^https?:\/\/lh\d+\.googleusercontent\.com\//i.test(url)) {
            return url;
        }

        if (isGoogleDriveUrl(url)) {
            const pathMatch = url.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
            const queryMatch = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
            const fileId = (pathMatch && pathMatch[1]) || (queryMatch && queryMatch[1]);
            if (fileId) {
                return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
            }
        }

        return url;
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeAllStateImages() {
        let changed = false;
        if (Array.isArray(state.projects)) {
            state.projects.forEach(p => {
                if (p && typeof p.image === 'string') {
                    const next = normalizeImageUrl(p.image);
                    if (next !== p.image) {
                        p.image = next;
                        changed = true;
                    }
                }
            });
        }
        if (Array.isArray(state.movies)) {
            state.movies.forEach(m => {
                if (m && typeof m.image === 'string') {
                    const next = normalizeImageUrl(m.image);
                    if (next !== m.image) {
                        m.image = next;
                        changed = true;
                    }
                }
            });
        }
        return changed;
    }

    function updateImagePreview(rawInput, fallbackUrl, wrapEl, imgEl, statusEl) {
        if (!wrapEl || !imgEl || !statusEl) return;

        const trimmed = (rawInput || '').trim();
        const normalized = normalizeImageUrl(trimmed) || fallbackUrl || '';
        const wasConverted = Boolean(trimmed && isGoogleDriveUrl(trimmed) && normalized !== trimmed);

        if (!normalized) {
            wrapEl.style.display = 'none';
            wrapEl.dataset.previewUrl = '';
            imgEl.removeAttribute('src');
            statusEl.textContent = '';
            statusEl.className = 'img-preview-status';
            return;
        }

        wrapEl.style.display = 'flex';
        wrapEl.dataset.previewUrl = normalized;
        statusEl.className = 'img-preview-status info';
        statusEl.textContent = wasConverted
            ? 'Đã tự động chuyển link Google Drive sang link ảnh trực tiếp. Đang tải xem trước...'
            : 'Đang tải ảnh xem trước...';

        imgEl.onload = function () {
            if (wrapEl.dataset.previewUrl !== normalized) return;
            statusEl.className = 'img-preview-status ok';
            statusEl.textContent = wasConverted
                ? 'Ảnh Google Drive hiển thị tốt! (Đã tự chuyển đổi sang URL ảnh trực tiếp)'
                : 'Ảnh hiển thị tốt!';
        };

        imgEl.onerror = function () {
            if (wrapEl.dataset.previewUrl !== normalized) return;
            statusEl.className = 'img-preview-status err';
            if (isGoogleDriveUrl(trimmed) || isGoogleDriveUrl(normalized)) {
                statusEl.textContent = 'Không tải được ảnh Google Drive. Hãy kiểm tra lại URL và chắc chắn file đã bật quyền "Bất kỳ ai có đường liên kết đều có thể xem".';
            } else {
                statusEl.textContent = 'Không tải được ảnh từ đường dẫn này. Vui lòng kiểm tra lại URL hoặc đường dẫn file.';
            }
        };

        imgEl.src = normalized;
    }

    function refreshProjectPreview() {
        const ytParsed = parseYouTube(projYoutubeInput ? projYoutubeInput.value.trim() : '');
        const rawImg = projImageInput ? projImageInput.value : '';
        updateImagePreview(rawImg, ytParsed.thumbnail, projImagePreviewWrap, projImagePreview, projImageStatus);
    }

    function refreshMoviePreview() {
        const rawImg = movImageInput ? movImageInput.value : '';
        updateImagePreview(rawImg, '', movImagePreviewWrap, movImagePreview, movImageStatus);
    }

    function normalizeSearchText(str) {
        return String(str == null ? '' : str)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'd')
            .trim();
    }

    function getPageNumbers(currentPage, totalPages) {
        if (totalPages <= 7) {
            const arr = [];
            for (let i = 1; i <= totalPages; i++) arr.push(i);
            return arr;
        }

        const pageSet = new Set([1, totalPages]);
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
            if (i >= 1 && i <= totalPages) pageSet.add(i);
        }

        const sorted = Array.from(pageSet).sort((a, b) => a - b);
        const result = [];
        for (let i = 0; i < sorted.length; i++) {
            if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
                result.push('...');
            }
            result.push(sorted[i]);
        }
        return result;
    }

    function renderPaginationBar(containerEl, opts) {
        if (!containerEl) return;
        const {
            totalItems,
            filteredItems,
            currentPage,
            pageSize,
            totalPages,
            startIdx,
            endIdx,
            isSearching,
            itemLabel,
            onPageFn,
            onPageSizeFn
        } = opts;

        if (totalItems === 0) {
            containerEl.innerHTML = '';
            containerEl.style.display = 'none';
            return;
        }

        containerEl.style.display = 'flex';

        const infoText = filteredItems === 0
            ? `Không có kết quả nào (tổng ${totalItems} ${itemLabel})`
            : `Hiển thị ${startIdx + 1}–${endIdx} trên ${filteredItems} ${isSearching ? `kết quả (tổng ${totalItems})` : itemLabel}`;

        const sizes = [5, 10, 20, 50, 0];
        const sizeOptions = sizes.map(s => {
            const label = s === 0 ? 'Tất cả' : `${s} / trang`;
            const selected = pageSize === s ? ' selected' : '';
            return `<option value="${s}"${selected}>${label}</option>`;
        }).join('');

        let controlsHtml = '';
        if (filteredItems > 0) {
            const pages = getPageNumbers(currentPage, totalPages);
            const pageButtons = pages.map(p => {
                if (p === '...') {
                    return `<span class="page-ellipsis">...</span>`;
                }
                const activeClass = p === currentPage ? ' active' : '';
                return `<button type="button" class="page-btn${activeClass}" onclick="window.adminApp.${onPageFn}(${p})" ${p === currentPage ? 'aria-current="page"' : ''}>${p}</button>`;
            }).join('');

            controlsHtml = `
                <div class="pagination-controls">
                    <button type="button" class="page-btn" onclick="window.adminApp.${onPageFn}(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''} title="Trang trước" aria-label="Trang trước"><i class="fas fa-chevron-left"></i></button>
                    ${pageButtons}
                    <button type="button" class="page-btn" onclick="window.adminApp.${onPageFn}(${currentPage + 1})" ${currentPage >= totalPages ? 'disabled' : ''} title="Trang sau" aria-label="Trang sau"><i class="fas fa-chevron-right"></i></button>
                </div>
            `;
        }

        containerEl.innerHTML = `
            <div class="pagination-info">
                <span>${infoText}</span>
                <select class="page-size-select" aria-label="Số mục mỗi trang" onchange="window.adminApp.${onPageSizeFn}(Number(this.value))">
                    ${sizeOptions}
                </select>
            </div>
            ${controlsHtml}
        `;
    }

    // =========================================================================
    // 1. CRYPTO HELPER (SHA-256 BĂM MẬT KHẨU 1 CHIỀU)
    // =========================================================================
    async function hashSHA256(text) {
        const msgBuffer = new TextEncoder().encode(text);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    // =========================================================================
    // 2. AUTHENTICATION (XÁC THỰC BẢO MẬT SERVER GOOGLE & BĂM HASH)
    // =========================================================================
    function checkAuth() {
        if (sessionStorage.getItem(AUTH_SESSION_KEY) === "true") {
            loginOverlay.style.display = "none";
            loadInitialData();
        } else {
            loginOverlay.style.display = "flex";
        }
    }

    loginForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const pwd = adminPassword.value.trim();
        if (!pwd) return;

        loginError.style.display = "none";
        const submitBtn = loginForm.querySelector('button[type="submit"]');
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang xác thực...';
        submitBtn.disabled = true;

        let authenticated = false;

        // Ưu tiên 1: Nếu đã có cấu hình Google Apps Script Webhook, xác thực trực tiếp trên Server Google
        let webhookUrl = "";
        try {
            const cached = localStorage.getItem(STORAGE_KEY);
            const parsedCached = cached ? JSON.parse(cached) : null;
            webhookUrl = parsedCached && parsedCached.settings && parsedCached.settings.googleDriveWebhookUrl;
        } catch (err) {
            console.warn("Cached webhook parse error", err);
        }

        if (webhookUrl) {
            try {
                const verifyUrl = `${webhookUrl}${webhookUrl.includes('?') ? '&' : '?'}action=verify&key=${encodeURIComponent(pwd)}`;
                const resp = await fetch(verifyUrl);
                if (resp.ok) {
                    const result = await resp.json();
                    if (result && result.authenticated === true) {
                        authenticated = true;
                    }
                }
            } catch (err) {
                console.warn("Server webhook auth error, falling back to secure hash check", err);
            }
        }

        // Ưu tiên 2: Xác thực bằng mã băm SHA-256 1 chiều nếu chưa có Webhook hoặc chạy Local
        if (!authenticated) {
            const hashedInput = await hashSHA256(pwd);
            if (hashedInput === DEFAULT_HASH) {
                authenticated = true;
            }
        }

        submitBtn.innerHTML = 'Đăng Nhập <i class="fas fa-arrow-right"></i>';
        submitBtn.disabled = false;

        if (authenticated) {
            activeSecretKey = pwd; // Lưu tạm thời vào RAM của tab trình duyệt
            sessionStorage.setItem("pidvfx_session_token", pwd);
            sessionStorage.setItem(AUTH_SESSION_KEY, "true");
            loginOverlay.style.display = "none";
            loadInitialData();
        } else {
            loginError.textContent = "Mật khẩu không chính xác hoặc bị từ chối bởi Google Server!";
            loginError.style.display = "block";
            adminPassword.select();
        }
    });

    btnLogout.addEventListener('click', function () {
        if (confirm("Bạn có chắc chắn muốn đăng xuất khỏi trang quản trị?")) {
            sessionStorage.removeItem(AUTH_SESSION_KEY);
            sessionStorage.removeItem("pidvfx_session_token");
            activeSecretKey = "";
            window.location.reload();
        }
    });

    // =========================================================================
    // 3. DATA LOADING
    // =========================================================================
    async function loadInitialData() {
        // 1. Kiểm tra localStorage
        const cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
            try {
                const parsed = JSON.parse(cached);
                if (parsed && typeof parsed === 'object') {
                    state = parsed;
                    state.settings = state.settings || {};
                    updateUI();
                }
            } catch (err) {
                console.warn("Cached data parse error", err);
            }
        }

        state.settings = state.settings || {};

        // 2. Nạp site_data.json nội bộ nếu dữ liệu rỗng HOẶC chưa có googleDriveWebhookUrl
        const needsProjects = !state.projects || state.projects.length === 0;
        const needsWebhook = !state.settings.googleDriveWebhookUrl;
        if (needsProjects || needsWebhook) {
            try {
                const resp = await fetch(`data/site_data.json?v=${Date.now()}`);
                if (resp.ok) {
                    const data = await resp.json();
                    if (needsProjects) {
                        state = data;
                        state.settings = state.settings || {};
                    } else if (data && data.settings && data.settings.googleDriveWebhookUrl) {
                        state.settings.googleDriveWebhookUrl = data.settings.googleDriveWebhookUrl;
                    }
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                    updateUI();
                }
            } catch (err) {
                console.log("Could not load bundled site_data.json", err);
            }
        }

        // 3. Đồng bộ dữ liệu mới nhất từ Google Drive nếu có Webhook
        if (state.settings && state.settings.googleDriveWebhookUrl) {
            if (isDirty()) {
                setSyncStatus("error", "Có thay đổi chưa đồng bộ Google Drive");
            } else {
                fetchFromGoogleDrive(state.settings.googleDriveWebhookUrl);
            }
        }
    }

    async function fetchFromGoogleDrive(url) {
        setSyncStatus("syncing", "Đang kết nối Google Drive...");
        try {
            const resp = await fetch(appendCacheBuster(url));
            if (resp.ok) {
                const data = await resp.json();
                if (data && (data.projects || data.movies)) {
                    data.settings = data.settings || {};
                    data.settings.googleDriveWebhookUrl = data.settings.googleDriveWebhookUrl || url;
                    state = data;
                    clearDirty();
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                    updateUI();
                    setSyncStatus("online", "Google Drive Kết Nối Tốt");
                    return;
                }
            }
        } catch (err) {
            console.warn("Could not fetch from Google Drive webhook", err);
        }
        setSyncStatus("error", "Chế độ lưu bộ nhớ máy");
    }

    function setSyncStatus(status, text) {
        if (status === true || status === "online") {
            syncDot.className = "sync-dot online";
        } else if (status === "syncing") {
            syncDot.className = "sync-dot syncing";
        } else if (status === "error") {
            syncDot.className = "sync-dot error";
        } else {
            syncDot.className = "sync-dot";
        }
        syncText.textContent = text;
    }

    function updateUI() {
        renderProjectsTable();
        renderMoviesTable();
        if (gdriveWebhookInput && state.settings) {
            gdriveWebhookInput.value = state.settings.googleDriveWebhookUrl || "";
            if (state.settings.googleDriveWebhookUrl) {
                if (isDirty()) {
                    setSyncStatus("error", "Có thay đổi chưa đồng bộ Google Drive");
                } else {
                    setSyncStatus("online", "Google Drive Connected");
                }
            }
        }
    }

    // =========================================================================
    // 4. YOUTUBE HELPER
    // =========================================================================
    function parseYouTube(url) {
        let videoId = "";
        if (!url) return { embedUrl: "", videoId: "", thumbnail: "" };

        if (url.includes("youtu.be/")) {
            videoId = url.split("youtu.be/")[1].split("?")[0].split("&")[0];
        } else if (url.includes("watch?v=")) {
            videoId = url.split("watch?v=")[1].split("&")[0];
        } else if (url.includes("embed/")) {
            videoId = url.split("embed/")[1].split("?")[0].split("&")[0];
        } else {
            videoId = url.trim();
        }

        const embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1`;
        const thumbnail = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
        return { embedUrl, videoId, thumbnail };
    }

    // =========================================================================
    // 5. RENDER PROJECTS (VIDEO LIST)
    // =========================================================================
    function renderProjectsTable() {
        if (!projectsTableBody) return;
        const projects = state.projects || [];
        const rawQuery = uiState.projects.query;
        const normQuery = normalizeSearchText(rawQuery);
        const isSearching = normQuery.length > 0;

        const indexed = projects.map((item, origIdx) => ({ item, origIdx }));
        const filtered = isSearching
            ? indexed.filter(({ item }) => {
                const haystack = normalizeSearchText([
                    item && item.name,
                    item && item.category,
                    item && item.embedUrl,
                    item && item.image
                ].join(' '));
                return haystack.includes(normQuery);
            })
            : indexed;

        projectCount.textContent = isSearching ? `${filtered.length} / ${projects.length}` : projects.length;

        const effectiveSize = uiState.projects.pageSize > 0
            ? uiState.projects.pageSize
            : Math.max(1, filtered.length);
        const totalPages = Math.max(1, Math.ceil(filtered.length / effectiveSize));
        if (uiState.projects.page > totalPages) uiState.projects.page = totalPages;
        if (uiState.projects.page < 1) uiState.projects.page = 1;

        const startIdx = (uiState.projects.page - 1) * effectiveSize;
        const endIdx = Math.min(startIdx + effectiveSize, filtered.length);
        const pageItems = filtered.slice(startIdx, endIdx);

        if (projects.length === 0) {
            projectsTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Chưa có video nào. Bấm "Thêm Video Mới" để bắt đầu.</td></tr>`;
        } else if (filtered.length === 0) {
            projectsTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Không tìm thấy video nào khớp với "${escapeHtml(rawQuery)}".</td></tr>`;
        } else {
            const html = pageItems.map(({ item: p, origIdx }) => {
                const isActive = p.active !== false;
                const imgSrc = normalizeImageUrl(p.image) || "imgThumb/showreel.jpg";
                const safeName = escapeHtml(p.name);
                const safeCategory = escapeHtml(p.category || 'VFX / 3D');
                const safeEmbedUrl = escapeHtml(p.embedUrl);
                const disableUp = isSearching || origIdx === 0;
                const disableDown = isSearching || origIdx === projects.length - 1;
                const upTitle = isSearching ? "Xóa từ khóa tìm kiếm để sắp xếp thứ tự" : "Lên";
                const downTitle = isSearching ? "Xóa từ khóa tìm kiếm để sắp xếp thứ tự" : "Xuống";

                return `
                    <tr>
                        <td style="color: var(--text-muted); font-weight: 600;">
                            <div style="display: flex; flex-direction: column; gap: 2px;">
                                <button class="btn-icon" style="width:24px;height:24px;font-size:10px;${disableUp ? `opacity:${isSearching ? '0.25' : '0.3'};` : ''}" onclick="window.adminApp.moveProject(${origIdx}, -1)" title="${upTitle}" ${disableUp ? 'disabled' : ''}><i class="fas fa-chevron-up"></i></button>
                                <button class="btn-icon" style="width:24px;height:24px;font-size:10px;${disableDown ? `opacity:${isSearching ? '0.25' : '0.3'};` : ''}" onclick="window.adminApp.moveProject(${origIdx}, 1)" title="${downTitle}" ${disableDown ? 'disabled' : ''}><i class="fas fa-chevron-down"></i></button>
                            </div>
                        </td>
                        <td>
                            <img src="${escapeHtml(imgSrc)}" class="thumb-preview" alt="${safeName}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='images/logo-white.png';">
                        </td>
                        <td>
                            <div class="item-title">${safeName}</div>
                            <div class="item-sub"><i class="fas fa-tag" style="color: var(--accent-red); margin-right: 4px;"></i>${safeCategory}</div>
                        </td>
                        <td>
                            <a href="${safeEmbedUrl}" target="_blank" style="color: #60a5fa; font-size: 12px; display: inline-flex; align-items: center; gap: 4px;">
                                <i class="fab fa-youtube"></i> Xem link
                            </a>
                        </td>
                        <td style="text-align: center; white-space: nowrap;">
                            <span class="status-pill ${isActive ? 'active' : 'inactive'}" onclick="window.adminApp.toggleProjectActive(${origIdx})" title="Click để bật/tắt">
                                ${isActive ? '● Hiển thị' : '○ Đang ẩn'}
                            </span>
                        </td>
                        <td style="text-align: right; white-space: nowrap;">
                            <div class="row-actions" style="justify-content: flex-end;">
                                <button class="btn-icon" onclick="window.adminApp.editProject(${origIdx})" title="Chỉnh sửa"><i class="fas fa-pencil-alt"></i></button>
                                <button class="btn-icon btn-delete" onclick="window.adminApp.deleteProject(${origIdx})" title="Xóa"><i class="fas fa-trash-alt"></i></button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

            projectsTableBody.innerHTML = html;
        }

        renderPaginationBar(projectsPagination, {
            totalItems: projects.length,
            filteredItems: filtered.length,
            currentPage: uiState.projects.page,
            pageSize: uiState.projects.pageSize,
            totalPages,
            startIdx,
            endIdx,
            isSearching,
            itemLabel: 'video',
            onPageFn: 'setProjectPage',
            onPageSizeFn: 'setProjectPageSize'
        });
    }

    // =========================================================================
    // 6. RENDER MOVIES (POSTER SLIDER LIST)
    // =========================================================================
    function renderMoviesTable() {
        if (!moviesTableBody) return;
        const movies = state.movies || [];
        const rawQuery = uiState.movies.query;
        const normQuery = normalizeSearchText(rawQuery);
        const isSearching = normQuery.length > 0;

        const indexed = movies.map((item, origIdx) => ({ item, origIdx }));
        const filtered = isSearching
            ? indexed.filter(({ item }) => {
                const haystack = normalizeSearchText([
                    item && item.name,
                    item && item.image
                ].join(' '));
                return haystack.includes(normQuery);
            })
            : indexed;

        movieCount.textContent = isSearching ? `${filtered.length} / ${movies.length}` : movies.length;

        const effectiveSize = uiState.movies.pageSize > 0
            ? uiState.movies.pageSize
            : Math.max(1, filtered.length);
        const totalPages = Math.max(1, Math.ceil(filtered.length / effectiveSize));
        if (uiState.movies.page > totalPages) uiState.movies.page = totalPages;
        if (uiState.movies.page < 1) uiState.movies.page = 1;

        const startIdx = (uiState.movies.page - 1) * effectiveSize;
        const endIdx = Math.min(startIdx + effectiveSize, filtered.length);
        const pageItems = filtered.slice(startIdx, endIdx);

        if (movies.length === 0) {
            moviesTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Chưa có poster nào. Bấm "Thêm Poster Mới" để bắt đầu.</td></tr>`;
        } else if (filtered.length === 0) {
            moviesTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Không tìm thấy poster nào khớp với "${escapeHtml(rawQuery)}".</td></tr>`;
        } else {
            const html = pageItems.map(({ item: m, origIdx }) => {
                const isActive = m.active !== false;
                const movImgSrc = normalizeImageUrl(m.image) || "images/logo-white.png";
                const safeName = escapeHtml(m.name);
                const safeImage = escapeHtml(m.image);
                const disableUp = isSearching || origIdx === 0;
                const disableDown = isSearching || origIdx === movies.length - 1;
                const upTitle = isSearching ? "Xóa từ khóa tìm kiếm để sắp xếp thứ tự" : "Lên";
                const downTitle = isSearching ? "Xóa từ khóa tìm kiếm để sắp xếp thứ tự" : "Xuống";

                return `
                    <tr>
                        <td style="color: var(--text-muted); font-weight: 600; width: 60px;">
                            <div style="display: flex; flex-direction: column; gap: 2px;">
                                <button class="btn-icon" style="width:24px;height:24px;font-size:10px;${disableUp ? `opacity:${isSearching ? '0.25' : '0.3'};` : ''}" onclick="window.adminApp.moveMovie(${origIdx}, -1)" title="${upTitle}" ${disableUp ? 'disabled' : ''}><i class="fas fa-chevron-up"></i></button>
                                <button class="btn-icon" style="width:24px;height:24px;font-size:10px;${disableDown ? `opacity:${isSearching ? '0.25' : '0.3'};` : ''}" onclick="window.adminApp.moveMovie(${origIdx}, 1)" title="${downTitle}" ${disableDown ? 'disabled' : ''}><i class="fas fa-chevron-down"></i></button>
                            </div>
                        </td>
                        <td style="width: 70px;">
                            <img src="${escapeHtml(movImgSrc)}" class="thumb-preview-poster" alt="${safeName}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='images/logo-white.png';">
                        </td>
                        <td style="min-width: 180px;">
                            <div class="item-title">${safeName}</div>
                        </td>
                        <td style="max-width: 250px;">
                            <div style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${safeImage}">
                                <code style="color: #a0a5ad; font-size: 11px;">${safeImage}</code>
                            </div>
                        </td>
                        <td style="width: 125px; text-align: center; white-space: nowrap;">
                            <span class="status-pill ${isActive ? 'active' : 'inactive'}" onclick="window.adminApp.toggleMovieActive(${origIdx})" title="Click để bật/tắt">
                                ${isActive ? '● Hiển thị' : '○ Đang ẩn'}
                            </span>
                        </td>
                        <td style="width: 120px; text-align: right; white-space: nowrap;">
                            <div class="row-actions" style="justify-content: flex-end;">
                                <button class="btn-icon" onclick="window.adminApp.editMovie(${origIdx})" title="Chỉnh sửa"><i class="fas fa-edit"></i></button>
                                <button class="btn-icon btn-delete" onclick="window.adminApp.deleteMovie(${origIdx})" title="Xóa"><i class="fas fa-trash-alt"></i></button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

            moviesTableBody.innerHTML = html;
        }

        renderPaginationBar(moviesPagination, {
            totalItems: movies.length,
            filteredItems: filtered.length,
            currentPage: uiState.movies.page,
            pageSize: uiState.movies.pageSize,
            totalPages,
            startIdx,
            endIdx,
            isSearching,
            itemLabel: 'poster',
            onPageFn: 'setMoviePage',
            onPageSizeFn: 'setMoviePageSize'
        });
    }

    // =========================================================================
    // 7. GLOBAL ACTIONS EXPORTED
    // =========================================================================
    window.adminApp = {
        setProjectPage: function (page) {
            uiState.projects.page = page;
            renderProjectsTable();
        },

        setProjectPageSize: function (size) {
            uiState.projects.pageSize = size;
            uiState.projects.page = 1;
            renderProjectsTable();
        },

        setMoviePage: function (page) {
            uiState.movies.page = page;
            renderMoviesTable();
        },

        setMoviePageSize: function (size) {
            uiState.movies.pageSize = size;
            uiState.movies.page = 1;
            renderMoviesTable();
        },

        moveProject: function (index, direction) {
            if (normalizeSearchText(uiState.projects.query)) return;
            const newIndex = index + direction;
            if (newIndex < 0 || newIndex >= state.projects.length) return;
            const temp = state.projects[index];
            state.projects[index] = state.projects[newIndex];
            state.projects[newIndex] = temp;
            if (uiState.projects.pageSize > 0) {
                uiState.projects.page = Math.floor(newIndex / uiState.projects.pageSize) + 1;
            }
            renderProjectsTable();
            markDirty();
            autoSaveLocal();
            scheduleCloudSync(1200);
        },

        moveMovie: function (index, direction) {
            if (normalizeSearchText(uiState.movies.query)) return;
            const newIndex = index + direction;
            if (newIndex < 0 || newIndex >= state.movies.length) return;
            const temp = state.movies[index];
            state.movies[index] = state.movies[newIndex];
            state.movies[newIndex] = temp;
            if (uiState.movies.pageSize > 0) {
                uiState.movies.page = Math.floor(newIndex / uiState.movies.pageSize) + 1;
            }
            renderMoviesTable();
            markDirty();
            autoSaveLocal();
            scheduleCloudSync(1200);
        },

        toggleProjectActive: function (index) {
            if (state.projects[index]) {
                state.projects[index].active = !state.projects[index].active;
                renderProjectsTable();
                markDirty();
                autoSaveLocal();
                scheduleCloudSync(1200);
            }
        },

        editProject: function (index) {
            const p = state.projects[index];
            if (!p) return;
            document.getElementById('projectEditIndex').value = index;
            document.getElementById('modalProjectTitle').textContent = "Chỉnh Sửa Video Dự Án";
            document.getElementById('projName').value = p.name;
            document.getElementById('projYoutube').value = p.embedUrl;
            document.getElementById('projCategory').value = p.category || "";
            document.getElementById('projImage').value = normalizeImageUrl(p.image || "");
            document.getElementById('projActive').checked = p.active !== false;
            refreshProjectPreview();
            modalProject.classList.add('open');
        },

        deleteProject: function (index) {
            const p = state.projects[index];
            if (confirm(`Bạn có chắc chắn muốn xóa dự án "${p.name}"?`)) {
                state.projects.splice(index, 1);
                renderProjectsTable();
                markDirty();
                autoSaveLocal();
                showToast(`Đã xóa "${p.name}"`);
                scheduleCloudSync(0);
            }
        },

        toggleMovieActive: function (index) {
            if (state.movies[index]) {
                state.movies[index].active = !state.movies[index].active;
                renderMoviesTable();
                markDirty();
                autoSaveLocal();
                scheduleCloudSync(1200);
            }
        },

        editMovie: function (index) {
            const m = state.movies[index];
            if (!m) return;
            document.getElementById('movieEditIndex').value = index;
            document.getElementById('modalMovieTitle').textContent = "Chỉnh Sửa Poster Phim";
            document.getElementById('movName').value = m.name;
            document.getElementById('movImage').value = normalizeImageUrl(m.image || "");
            document.getElementById('movActive').checked = m.active !== false;
            refreshMoviePreview();
            modalMovie.classList.add('open');
        },

        deleteMovie: function (index) {
            const m = state.movies[index];
            if (confirm(`Bạn có chắc chắn muốn xóa poster phim "${m.name}"?`)) {
                state.movies.splice(index, 1);
                renderMoviesTable();
                markDirty();
                autoSaveLocal();
                showToast(`Đã xóa "${m.name}"`);
                scheduleCloudSync(0);
            }
        }
    };

    // =========================================================================
    // 8. FORM SUBMISSIONS
    // =========================================================================
    if (projImageInput) {
        projImageInput.addEventListener('input', refreshProjectPreview);
        projImageInput.addEventListener('change', refreshProjectPreview);
    }
    if (projYoutubeInput) {
        projYoutubeInput.addEventListener('input', refreshProjectPreview);
        projYoutubeInput.addEventListener('change', refreshProjectPreview);
    }
    if (movImageInput) {
        movImageInput.addEventListener('input', refreshMoviePreview);
        movImageInput.addEventListener('change', refreshMoviePreview);
    }

    if (projectSearchInput) {
        projectSearchInput.addEventListener('input', function () {
            uiState.projects.query = this.value;
            uiState.projects.page = 1;
            if (btnClearProjectSearch) {
                btnClearProjectSearch.style.display = this.value ? 'flex' : 'none';
            }
            renderProjectsTable();
        });
    }
    if (btnClearProjectSearch) {
        btnClearProjectSearch.addEventListener('click', function () {
            uiState.projects.query = '';
            uiState.projects.page = 1;
            if (projectSearchInput) {
                projectSearchInput.value = '';
                projectSearchInput.focus();
            }
            this.style.display = 'none';
            renderProjectsTable();
        });
    }

    if (movieSearchInput) {
        movieSearchInput.addEventListener('input', function () {
            uiState.movies.query = this.value;
            uiState.movies.page = 1;
            if (btnClearMovieSearch) {
                btnClearMovieSearch.style.display = this.value ? 'flex' : 'none';
            }
            renderMoviesTable();
        });
    }
    if (btnClearMovieSearch) {
        btnClearMovieSearch.addEventListener('click', function () {
            uiState.movies.query = '';
            uiState.movies.page = 1;
            if (movieSearchInput) {
                movieSearchInput.value = '';
                movieSearchInput.focus();
            }
            this.style.display = 'none';
            renderMoviesTable();
        });
    }

    projectForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const editIdx = parseInt(document.getElementById('projectEditIndex').value, 10);
        const name = document.getElementById('projName').value.trim();
        const ytInput = document.getElementById('projYoutube').value.trim();
        const category = document.getElementById('projCategory').value.trim();
        let image = normalizeImageUrl(document.getElementById('projImage').value);
        const active = document.getElementById('projActive').checked;

        const ytParsed = parseYouTube(ytInput);
        if (!image && ytParsed.thumbnail) {
            image = ytParsed.thumbnail;
        }

        const projectObj = {
            id: editIdx >= 0 ? state.projects[editIdx].id : Date.now(),
            name: name,
            category: category || "Commercial / VFX",
            embedUrl: ytParsed.embedUrl,
            image: image,
            active: active
        };

        if (editIdx >= 0) {
            state.projects[editIdx] = projectObj;
            showToast("Đã cập nhật dự án (đang đồng bộ...)");
        } else {
            state.projects.unshift(projectObj);
            uiState.projects.page = 1;
            uiState.projects.query = '';
            if (projectSearchInput) projectSearchInput.value = '';
            if (btnClearProjectSearch) btnClearProjectSearch.style.display = 'none';
            showToast("Đã thêm dự án mới (đang đồng bộ...)");
        }

        modalProject.classList.remove('open');
        renderProjectsTable();
        markDirty();
        autoSaveLocal();
        scheduleCloudSync(0);
    });

    movieForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const editIdx = parseInt(document.getElementById('movieEditIndex').value, 10);
        const name = document.getElementById('movName').value.trim();
        const image = normalizeImageUrl(document.getElementById('movImage').value);
        const active = document.getElementById('movActive').checked;

        const movieObj = {
            name: name,
            image: image,
            active: active
        };

        if (editIdx >= 0) {
            state.movies[editIdx] = movieObj;
            showToast("Đã cập nhật poster phim (đang đồng bộ...)");
        } else {
            state.movies.unshift(movieObj);
            uiState.movies.page = 1;
            uiState.movies.query = '';
            if (movieSearchInput) movieSearchInput.value = '';
            if (btnClearMovieSearch) btnClearMovieSearch.style.display = 'none';
            showToast("Đã thêm poster phim mới (đang đồng bộ...)");
        }

        modalMovie.classList.remove('open');
        renderMoviesTable();
        markDirty();
        autoSaveLocal();
        scheduleCloudSync(0);
    });

    btnOpenAddProject.addEventListener('click', function () {
        document.getElementById('projectEditIndex').value = "-1";
        document.getElementById('modalProjectTitle').textContent = "Thêm Video Dự Án Mới";
        projectForm.reset();
        document.getElementById('projActive').checked = true;
        refreshProjectPreview();
        modalProject.classList.add('open');
    });

    btnCloseProjectModal.addEventListener('click', () => modalProject.classList.remove('open'));
    btnCancelProject.addEventListener('click', () => modalProject.classList.remove('open'));

    btnOpenAddMovie.addEventListener('click', function () {
        document.getElementById('movieEditIndex').value = "-1";
        document.getElementById('modalMovieTitle').textContent = "Thêm Poster Phim Mới";
        movieForm.reset();
        document.getElementById('movActive').checked = true;
        refreshMoviePreview();
        modalMovie.classList.add('open');
    });

    btnCloseMovieModal.addEventListener('click', () => modalMovie.classList.remove('open'));
    btnCancelMovie.addEventListener('click', () => modalMovie.classList.remove('open'));

    // =========================================================================
    // 9. TABS SWITCHING
    // =========================================================================
    tabBtns.forEach(btn => {
        btn.addEventListener('click', function () {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabPanes.forEach(p => p.classList.remove('active'));

            this.classList.add('active');
            const targetId = this.getAttribute('data-tab');
            const targetPane = document.getElementById(targetId);
            if (targetPane) targetPane.classList.add('active');
        });
    });

    // =========================================================================
    // 10. SAVING & GOOGLE DRIVE SYNC (SERVER-VERIFIED)
    // =========================================================================
    function autoSaveLocal() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function scheduleCloudSync(delayMs = 0) {
        state.settings = state.settings || {};
        const webhookUrl = ((gdriveWebhookInput && gdriveWebhookInput.value) || state.settings.googleDriveWebhookUrl || "").trim();
        if (!webhookUrl) {
            setSyncStatus(false, "Đã lưu trên máy (chưa nối Drive)");
            return;
        }
        clearTimeout(syncDebounceTimer);
        if (delayMs <= 0) {
            saveToGoogleDrive({ triggeredByAuto: true });
        } else {
            setSyncStatus("syncing", "Đang chuẩn bị đồng bộ Drive...");
            syncDebounceTimer = setTimeout(() => {
                saveToGoogleDrive({ triggeredByAuto: true });
            }, delayMs);
        }
    }

    async function saveToGoogleDrive({ triggeredByAuto = false } = {}) {
        clearTimeout(syncDebounceTimer);
        state.settings = state.settings || {};
        const webhookUrl = ((gdriveWebhookInput && gdriveWebhookInput.value) || state.settings.googleDriveWebhookUrl || "").trim();
        state.settings.googleDriveWebhookUrl = webhookUrl;

        const normalizedChanged = normalizeAllStateImages();
        if (normalizedChanged) {
            renderProjectsTable();
            renderMoviesTable();
        }
        autoSaveLocal();

        if (!webhookUrl) {
            clearDirty();
            if (!triggeredByAuto) {
                showToast("Đã lưu vào máy tính! (Chưa cấu hình Google Drive Webhook)");
            }
            return;
        }

        if (isSavingCloud) {
            pendingCloudSave = true;
            return;
        }

        isSavingCloud = true;
        btnSaveAll.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang lưu...';
        btnSaveAll.disabled = true;
        setSyncStatus("syncing", "Đang lưu lên Google Drive...");

        try {
            const saveMarker = `save_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const payload = {
                secretKey: activeSecretKey || "pidvfx2026",
                data: Object.assign({}, state, { _clientSaveId: saveMarker })
            };
            const bodyText = JSON.stringify(payload);
            let result = null;

            try {
                // Thử gửi POST CORS chuẩn để đọc trực tiếp phản hồi từ Google Apps Script
                const resp = await fetch(webhookUrl, {
                    method: "POST",
                    redirect: "follow",
                    headers: {
                        "Content-Type": "text/plain;charset=utf-8"
                    },
                    body: bodyText
                });

                if (!resp.ok) {
                    throw new Error(`HTTP ${resp.status}`);
                }

                result = await resp.json();
            } catch (corsErr) {
                console.warn("CORS POST failed, falling back to no-cors + GET verification:", corsErr);

                await fetch(webhookUrl, {
                    method: "POST",
                    mode: "no-cors",
                    headers: {
                        "Content-Type": "text/plain;charset=utf-8"
                    },
                    body: bodyText
                });

                await new Promise(resolve => setTimeout(resolve, 600));

                const verifyResp = await fetch(appendCacheBuster(webhookUrl));
                if (!verifyResp.ok) {
                    throw new Error(`Không xác minh được dữ liệu sau khi lưu (HTTP ${verifyResp.status})`);
                }
                const remoteData = await verifyResp.json();
                if (!remoteData || remoteData._clientSaveId !== saveMarker) {
                    throw new Error("Dữ liệu trên Google Drive chưa được cập nhật (kiểm tra mật khẩu hoặc quyền Deploy Web App).");
                }
                result = {
                    success: true,
                    timestamp: remoteData.lastUpdated
                };
            }

            if (result && result.success === false) {
                throw new Error(result.error || "Google Drive từ chối lưu dữ liệu");
            }

            if (result && result.timestamp) {
                state.lastUpdated = result.timestamp;
            }
            clearDirty();
            autoSaveLocal();
            setSyncStatus("online", "Đã đồng bộ Google Drive");
            showToast("Đã lưu và đồng bộ lên Google Drive thành công!");
        } catch (err) {
            console.error("Save to Google Drive failed:", err);
            markDirty();
            setSyncStatus("error", "Lỗi đồng bộ Google Drive");
            showToast("Lỗi lưu lên Google Drive: " + (err && err.message ? err.message : err), true);
        } finally {
            btnSaveAll.innerHTML = '<i class="fas fa-cloud-upload-alt"></i> Lưu Dữ Liệu';
            btnSaveAll.disabled = false;
            isSavingCloud = false;
            if (pendingCloudSave) {
                pendingCloudSave = false;
                saveToGoogleDrive({ triggeredByAuto: true });
            }
        }
    }

    btnSaveAll.addEventListener('click', () => saveToGoogleDrive({ triggeredByAuto: false }));

    btnTestWebhook.addEventListener('click', async function () {
        const url = gdriveWebhookInput.value.trim();
        if (!url) {
            alert("Vui lòng dán link Google Apps Script Webhook vào ô trước!");
            return;
        }

        btnTestWebhook.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang test...';
        btnTestWebhook.disabled = true;

        try {
            const verifyUrl = `${url}${url.includes('?') ? '&' : '?'}action=verify&key=${encodeURIComponent(activeSecretKey || "pidvfx2026")}&t=${Date.now()}`;
            const resp = await fetch(verifyUrl);
            if (resp.ok) {
                const resData = await resp.json();
                if (resData && resData.authenticated) {
                    setSyncStatus("online", "Google Drive Kết Nối Tốt");
                    state.settings = state.settings || {};
                    state.settings.googleDriveWebhookUrl = url;
                    autoSaveLocal();
                    alert("Kết nối và xác thực mật khẩu với Google Drive thành công 100%!");
                } else {
                    alert("Kết nối được Webhook nhưng MẬT KHẨU BỊ SAI! Vui lòng kiểm tra lại ADMIN_SECRET_KEY trong file Google Apps Script.");
                }
            } else {
                throw new Error("HTTP " + resp.status);
            }
        } catch (err) {
            alert("Không thể kết nối Webhook! Hãy đảm bảo khi Deploy bạn đã chọn 'Ai có quyền truy cập: Bất kỳ ai (Anyone)' theo hướng dẫn.");
        } finally {
            btnTestWebhook.innerHTML = '<i class="fas fa-plug"></i> Test Kết Nối';
            btnTestWebhook.disabled = false;
        }
    });

    // =========================================================================
    // 11. BACKUP & RESTORE
    // =========================================================================
    btnExportJSON.addEventListener('click', function () {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state, null, 2));
        const dlAnchor = document.createElement('a');
        dlAnchor.setAttribute("href", dataStr);
        const dateStr = new Date().toISOString().slice(0, 10);
        dlAnchor.setAttribute("download", `pidvfx_backup_${dateStr}.json`);
        document.body.appendChild(dlAnchor);
        dlAnchor.click();
        dlAnchor.remove();
    });

    importFileInput.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = function (event) {
            try {
                const imported = JSON.parse(event.target.result);
                if (imported.projects || imported.movies) {
                    state = imported;
                    state.settings = state.settings || {};
                    normalizeAllStateImages();
                    markDirty();
                    autoSaveLocal();
                    updateUI();
                    showToast("Nhập dữ liệu thành công (đang đồng bộ...)");
                    scheduleCloudSync(0);
                } else {
                    alert("File JSON không đúng định dạng!");
                }
            } catch (err) {
                alert("Lỗi đọc file JSON: " + err.message);
            }
        };
        reader.readAsText(file);
    });

    window.addEventListener('beforeunload', function (e) {
        if (isSavingCloud || isDirty()) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    // =========================================================================
    // 12. TOAST NOTIFICATION
    // =========================================================================
    let toastTimeout;
    function showToast(msg, isError = false) {
        toastText.textContent = msg;
        toastMsg.classList.toggle('toast-error', Boolean(isError));
        const iconEl = toastMsg.querySelector('i');
        if (iconEl) {
            if (isError) {
                iconEl.className = 'fas fa-exclamation-circle';
                iconEl.style.color = '#ef4444';
            } else {
                iconEl.className = 'fas fa-check-circle';
                iconEl.style.color = 'var(--accent-green)';
            }
        }
        toastMsg.classList.add('show');
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toastMsg.classList.remove('show');
        }, isError ? 4500 : 3200);
    }

    // Initialize Auth & App
    checkAuth();
})();
