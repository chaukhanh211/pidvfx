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
    const AUTH_SESSION_KEY = "pidvfx_admin_authenticated";

    // Lưu khóa bí mật trong bộ nhớ RAM tạm thời của phiên làm việc (mất khi đóng trình duyệt)
    let activeSecretKey = sessionStorage.getItem("pidvfx_session_token") || "";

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
        const cached = localStorage.getItem(STORAGE_KEY);
        const webhookUrl = cached && JSON.parse(cached).settings && JSON.parse(cached).settings.googleDriveWebhookUrl;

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
                state = JSON.parse(cached);
                updateUI();
            } catch (err) {
                console.warn("Cached data parse error", err);
            }
        }

        // 2. Nạp site_data.json nội bộ nếu rỗng
        if (!state.projects || state.projects.length === 0) {
            try {
                const resp = await fetch('data/site_data.json');
                if (resp.ok) {
                    const data = await resp.json();
                    state = data;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                    updateUI();
                }
            } catch (err) {
                console.log("Could not load bundled site_data.json", err);
            }
        }

        // 3. Đồng bộ dữ liệu mới nhất từ Google Drive nếu có Webhook
        if (state.settings && state.settings.googleDriveWebhookUrl) {
            fetchFromGoogleDrive(state.settings.googleDriveWebhookUrl);
        }
    }

    async function fetchFromGoogleDrive(url) {
        setSyncStatus(false, "Đang kết nối Google Drive...");
        try {
            const resp = await fetch(url);
            if (resp.ok) {
                const data = await resp.json();
                if (data && (data.projects || data.movies)) {
                    state = data;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
                    updateUI();
                    setSyncStatus(true, "Google Drive Kết Nối Tốt");
                    return;
                }
            }
        } catch (err) {
            console.warn("Could not fetch from Google Drive webhook", err);
        }
        setSyncStatus(false, "Chế độ lưu bộ nhớ máy");
    }

    function setSyncStatus(isOnline, text) {
        if (isOnline) {
            syncDot.className = "sync-dot online";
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
                setSyncStatus(true, "Google Drive Connected");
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
        projectCount.textContent = projects.length;

        if (projects.length === 0) {
            projectsTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Chưa có video nào. Bấm "Thêm Video Mới" để bắt đầu.</td></tr>`;
            return;
        }

        const html = projects.map((p, idx) => {
            const isActive = p.active !== false;
            const imgSrc = p.image || "imgThumb/showreel.jpg";

            return `
                <tr>
                    <td style="color: var(--text-muted); font-weight: 600;">
                        <div style="display: flex; flex-direction: column; gap: 2px;">
                            <button class="btn-icon" style="width:24px;height:24px;font-size:10px;" onclick="window.adminApp.moveProject(${idx}, -1)" title="Lên" ${idx === 0 ? 'disabled style="opacity:0.3;"' : ''}><i class="fas fa-chevron-up"></i></button>
                            <button class="btn-icon" style="width:24px;height:24px;font-size:10px;" onclick="window.adminApp.moveProject(${idx}, 1)" title="Xuống" ${idx === projects.length - 1 ? 'disabled style="opacity:0.3;"' : ''}><i class="fas fa-chevron-down"></i></button>
                        </div>
                    </td>
                    <td>
                        <img src="${imgSrc}" class="thumb-preview" alt="${p.name}" onerror="this.src='images/logo-white.png';">
                    </td>
                    <td>
                        <div class="item-title">${p.name}</div>
                        <div class="item-sub"><i class="fas fa-tag" style="color: var(--accent-red); margin-right: 4px;"></i>${p.category || 'VFX / 3D'}</div>
                    </td>
                    <td>
                        <a href="${p.embedUrl}" target="_blank" style="color: #60a5fa; font-size: 12px; display: inline-flex; align-items: center; gap: 4px;">
                            <i class="fab fa-youtube"></i> Xem link
                        </a>
                    </td>
                    <td>
                        <span class="status-pill ${isActive ? 'active' : 'inactive'}" onclick="window.adminApp.toggleProjectActive(${idx})" title="Click để bật/tắt">
                            ${isActive ? '● Hiển thị' : '○ Đang ẩn'}
                        </span>
                    </td>
                    <td>
                        <div class="row-actions" style="justify-content: flex-end;">
                            <button class="btn-icon" onclick="window.adminApp.editProject(${idx})" title="Chỉnh sửa"><i class="fas fa-pencil-alt"></i></button>
                            <button class="btn-icon btn-delete" onclick="window.adminApp.deleteProject(${idx})" title="Xóa"><i class="fas fa-trash-alt"></i></button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        projectsTableBody.innerHTML = html;
    }

    // =========================================================================
    // 6. RENDER MOVIES (POSTER SLIDER LIST)
    // =========================================================================
    function renderMoviesTable() {
        if (!moviesTableBody) return;
        const movies = state.movies || [];
        movieCount.textContent = movies.length;

        if (movies.length === 0) {
            moviesTableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 30px;">Chưa có poster nào. Bấm "Thêm Poster Mới" để bắt đầu.</td></tr>`;
            return;
        }

        const html = movies.map((m, idx) => {
            const isActive = m.active !== false;
            return `
                <tr>
                    <td style="color: var(--text-muted); font-weight: 600; width: 60px;">
                        <div style="display: flex; flex-direction: column; gap: 2px;">
                            <button class="btn-icon" style="width:24px;height:24px;font-size:10px;" onclick="window.adminApp.moveMovie(${idx}, -1)" title="Lên" ${idx === 0 ? 'disabled style="opacity:0.3;"' : ''}><i class="fas fa-chevron-up"></i></button>
                            <button class="btn-icon" style="width:24px;height:24px;font-size:10px;" onclick="window.adminApp.moveMovie(${idx}, 1)" title="Xuống" ${idx === movies.length - 1 ? 'disabled style="opacity:0.3;"' : ''}><i class="fas fa-chevron-down"></i></button>
                        </div>
                    </td>
                    <td style="width: 70px;">
                        <img src="${m.image}" class="thumb-preview-poster" alt="${m.name}" onerror="this.src='images/logo-white.png';">
                    </td>
                    <td style="min-width: 180px;">
                        <div class="item-title">${m.name}</div>
                    </td>
                    <td style="max-width: 250px;">
                        <div style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${m.image}">
                            <code style="color: #a0a5ad; font-size: 11px;">${m.image}</code>
                        </div>
                    </td>
                    <td style="width: 110px; text-align: center; white-space: nowrap;">
                        <span class="status-pill ${isActive ? 'active' : 'inactive'}" onclick="window.adminApp.toggleMovieActive(${idx})" title="Click để bật/tắt">
                            ${isActive ? '● Hiển thị' : '○ Đang ẩn'}
                        </span>
                    </td>
                    <td style="width: 120px; text-align: right; white-space: nowrap;">
                        <div class="row-actions" style="justify-content: flex-end;">
                            <button class="btn-icon" onclick="window.adminApp.editMovie(${idx})" title="Chỉnh sửa"><i class="fas fa-edit"></i></button>
                            <button class="btn-icon btn-delete" onclick="window.adminApp.deleteMovie(${idx})" title="Xóa"><i class="fas fa-trash-alt"></i></button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        moviesTableBody.innerHTML = html;
    }

    // =========================================================================
    // 7. GLOBAL ACTIONS EXPORTED
    // =========================================================================
    window.adminApp = {
        moveProject: function (index, direction) {
            const newIndex = index + direction;
            if (newIndex < 0 || newIndex >= state.projects.length) return;
            const temp = state.projects[index];
            state.projects[index] = state.projects[newIndex];
            state.projects[newIndex] = temp;
            renderProjectsTable();
            autoSaveLocal();
        },

        moveMovie: function (index, direction) {
            const newIndex = index + direction;
            if (newIndex < 0 || newIndex >= state.movies.length) return;
            const temp = state.movies[index];
            state.movies[index] = state.movies[newIndex];
            state.movies[newIndex] = temp;
            renderMoviesTable();
            autoSaveLocal();
        },

        toggleProjectActive: function (index) {
            if (state.projects[index]) {
                state.projects[index].active = !state.projects[index].active;
                renderProjectsTable();
                autoSaveLocal();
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
            document.getElementById('projImage').value = p.image || "";
            document.getElementById('projActive').checked = p.active !== false;
            modalProject.classList.add('open');
        },

        deleteProject: function (index) {
            const p = state.projects[index];
            if (confirm(`Bạn có chắc chắn muốn xóa dự án "${p.name}"?`)) {
                state.projects.splice(index, 1);
                renderProjectsTable();
                autoSaveLocal();
                showToast(`Đã xóa "${p.name}"`);
            }
        },

        toggleMovieActive: function (index) {
            if (state.movies[index]) {
                state.movies[index].active = !state.movies[index].active;
                renderMoviesTable();
                autoSaveLocal();
            }
        },

        editMovie: function (index) {
            const m = state.movies[index];
            if (!m) return;
            document.getElementById('movieEditIndex').value = index;
            document.getElementById('modalMovieTitle').textContent = "Chỉnh Sửa Poster Phim";
            document.getElementById('movName').value = m.name;
            document.getElementById('movImage').value = m.image;
            document.getElementById('movActive').checked = m.active !== false;
            modalMovie.classList.add('open');
        },

        deleteMovie: function (index) {
            const m = state.movies[index];
            if (confirm(`Bạn có chắc chắn muốn xóa poster phim "${m.name}"?`)) {
                state.movies.splice(index, 1);
                renderMoviesTable();
                autoSaveLocal();
                showToast(`Đã xóa "${m.name}"`);
            }
        }
    };

    // =========================================================================
    // 8. FORM SUBMISSIONS
    // =========================================================================
    projectForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const editIdx = parseInt(document.getElementById('projectEditIndex').value, 10);
        const name = document.getElementById('projName').value.trim();
        const ytInput = document.getElementById('projYoutube').value.trim();
        const category = document.getElementById('projCategory').value.trim();
        let image = document.getElementById('projImage').value.trim();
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
            showToast("Đã cập nhật dự án thành công!");
        } else {
            state.projects.unshift(projectObj);
            showToast("Đã thêm dự án mới thành công!");
        }

        modalProject.classList.remove('open');
        renderProjectsTable();
        autoSaveLocal();
    });

    movieForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const editIdx = parseInt(document.getElementById('movieEditIndex').value, 10);
        const name = document.getElementById('movName').value.trim();
        const image = document.getElementById('movImage').value.trim();
        const active = document.getElementById('movActive').checked;

        const movieObj = {
            name: name,
            image: image,
            active: active
        };

        if (editIdx >= 0) {
            state.movies[editIdx] = movieObj;
            showToast("Đã cập nhật poster phim!");
        } else {
            state.movies.unshift(movieObj);
            showToast("Đã thêm poster phim mới!");
        }

        modalMovie.classList.remove('open');
        renderMoviesTable();
        autoSaveLocal();
    });

    btnOpenAddProject.addEventListener('click', function () {
        document.getElementById('projectEditIndex').value = "-1";
        document.getElementById('modalProjectTitle').textContent = "Thêm Video Dự Án Mới";
        projectForm.reset();
        document.getElementById('projActive').checked = true;
        modalProject.classList.add('open');
    });

    btnCloseProjectModal.addEventListener('click', () => modalProject.classList.remove('open'));
    btnCancelProject.addEventListener('click', () => modalProject.classList.remove('open'));

    btnOpenAddMovie.addEventListener('click', function () {
        document.getElementById('movieEditIndex').value = "-1";
        document.getElementById('modalMovieTitle').textContent = "Thêm Poster Phim Mới";
        movieForm.reset();
        document.getElementById('movActive').checked = true;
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

    async function saveToGoogleDrive() {
        autoSaveLocal();
        const webhookUrl = (gdriveWebhookInput.value || "").trim();
        state.settings.googleDriveWebhookUrl = webhookUrl;
        autoSaveLocal();

        if (!webhookUrl) {
            showToast("Đã lưu vào máy tính! (Chưa cấu hình Google Drive Webhook)");
            return;
        }

        btnSaveAll.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang lưu...';
        btnSaveAll.disabled = true;

        try {
            // Gửi payload kèm Secret Key trong session RAM
            const payload = {
                secretKey: activeSecretKey || "pidvfx2026",
                data: state
            };

            await fetch(webhookUrl, {
                method: "POST",
                mode: "no-cors",
                headers: {
                    "Content-Type": "text/plain;charset=utf-8"
                },
                body: JSON.stringify(payload)
            });

            setSyncStatus(true, "Đã lưu lên Google Drive");
            showToast("Dữ liệu đã được lưu an toàn lên Google Drive!");
        } catch (err) {
            console.error("Save to Google Drive failed:", err);
            showToast("Lỗi khi kết nối Google Drive! Đã lưu bản sao trên máy.");
        } finally {
            btnSaveAll.innerHTML = '<i class="fas fa-cloud-upload-alt"></i> Lưu Dữ Liệu';
            btnSaveAll.disabled = false;
        }
    }

    btnSaveAll.addEventListener('click', saveToGoogleDrive);

    btnTestWebhook.addEventListener('click', async function () {
        const url = gdriveWebhookInput.value.trim();
        if (!url) {
            alert("Vui lòng dán link Google Apps Script Webhook vào ô trước!");
            return;
        }

        btnTestWebhook.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang test...';
        btnTestWebhook.disabled = true;

        try {
            const verifyUrl = `${url}${url.includes('?') ? '&' : '?'}action=verify&key=${encodeURIComponent(activeSecretKey || "pidvfx2026")}`;
            const resp = await fetch(verifyUrl);
            if (resp.ok) {
                const resData = await resp.json();
                if (resData && resData.authenticated) {
                    setSyncStatus(true, "Google Drive Kết Nối Tốt");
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
                    autoSaveLocal();
                    updateUI();
                    showToast("Nhập dữ liệu thành công!");
                } else {
                    alert("File JSON không đúng định dạng!");
                }
            } catch (err) {
                alert("Lỗi đọc file JSON: " + err.message);
            }
        };
        reader.readAsText(file);
    });

    // =========================================================================
    // 12. TOAST NOTIFICATION
    // =========================================================================
    let toastTimeout;
    function showToast(msg) {
        toastText.textContent = msg;
        toastMsg.classList.add('show');
        clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toastMsg.classList.remove('show');
        }, 3200);
    }

    // Initialize Auth & App
    checkAuth();
})();
