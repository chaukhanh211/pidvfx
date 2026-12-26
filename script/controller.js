/**
 * PID VFX - Controller Script
 * Layout & Interaction inspired by Spideration.vn
 */

(function () {
    'use strict';

    // Helpers: normalize Google Drive URLs & escape HTML attributes
    function normalizeImageUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const url = rawUrl.trim();
        if (!url) return '';

        if (/^https?:\/\/lh\d+\.googleusercontent\.com\//i.test(url)) {
            return url;
        }

        if (/^https?:\/\/(drive\.google\.com|drive\.usercontent\.google\.com)\//i.test(url)) {
            const pathMatch = url.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
            const queryMatch = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
            const fileId = (pathMatch && pathMatch[1]) || (queryMatch && queryMatch[1]);
            if (fileId) {
                return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
            }
        }

        return url;
    }

    function escapeAttr(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    let movieSliderControlsBound = false;

    // Video Project Database
    let projectsData = [
        {
            id: 1,
            name: "Showreel 2023 - 2024",
            category: "Showreel 2023 - 2024",
            embedUrl: "https://www.youtube.com/embed/FcLKPS69o-E?autoplay=1",
            image: "https://img.youtube.com/vi/FcLKPS69o-E/hqdefault.jpg"
        },
        {
            id: 1,
            name: "Showreel Collection",
            category: "Showreel / Highlights",
            embedUrl: "https://www.youtube.com/embed/YvPtT6NkD9s?si=yrnKrQE_Ri0ao8YA&autoplay=1",
            image: "imgThumb/showreel_collection2.jpg"
        },
        {
            id: 2,
            name: "WAVVE 24시",
            category: "Commercial / VFX",
            embedUrl: "https://www.youtube.com/embed/ncmK-LsrRJY?autoplay=1",
            image: "imgThumb/WAVVE.PNG"
        },
        {
            id: 3,
            name: "[한화그룹 디지털 광고] 지속가능한 친환경기술-탄소 줄이는 기술",
            category: " Commercial / VFX",
            embedUrl: "https://www.youtube.com/embed/sYlwC4OHymU?autoplay=1",
            image: "imgThumb/mq1.jpg"
        },
        // {
        //     id: 4,
        //     name: "Huyền Thoại RUNETERRA",
        //     category: "Game Cinematic / 3D Animation",
        //     embedUrl: "https://www.youtube.com/embed/EsLCWt0A8ww?autoplay=1",
        //     image: "imgThumb/Huyen-thoai-RUNETERRA.jpg"
        // },
        {
            id: 5,
            name: "Nước Tăng Lực Number 1 Chanh & Dâu",
            category: "Commercial TVC",
            embedUrl: "https://www.youtube.com/embed/qQi_zn_zOJE?autoplay=1",
            image: "imgThumb/number1.jpg"
        },
        // {
        //     id: 6,
        //     name: "Tuyết Ưng VNG",
        //     category: "Game Cinematic / VFX",
        //     embedUrl: "https://www.youtube.com/embed/iAz5VOqRfNw?autoplay=1",
        //     image: "imgThumb/tuyetung.jpg"
        // },
        // {
        //     id: 7,
        //     name: "TVC KR",
        //     category: "Commercial Post-Production",
        //     embedUrl: "https://www.youtube.com/embed/YGcgghFRpoI?autoplay=1",
        //     image: "imgThumb/tvc-kr.jpg"
        // },
        {
            id: 8,
            name: "Showreel 2019 - 2020",
            category: "Showreel / CGI",
            embedUrl: "https://www.youtube.com/embed/4iM9tVGSyrU?autoplay=1",
            image: "imgThumb/showreel.jpg"
        },
        // {
        //     id: 9,
        //     name: "Rigging Training",
        //     category: "Character Rigging / Pipeline",
        //     embedUrl: "https://www.youtube.com/embed/sK81mj_tFLs?autoplay=1",
        //     image: "imgThumb/Riggingtraining.jpg"
        // },
        // {
        //     id: 10,
        //     name: "Animation Training",
        //     category: "3D Animation / Masterclass",
        //     embedUrl: "https://www.youtube.com/embed/ZZntlpXbLvc?autoplay=1",
        //     image: "imgThumb/animationtraining.jpg"
        // },
        {
            id: 11,
            name: "Showreel VFX 2018",
            category: "Visual Effects Showreel",
            embedUrl: "https://www.youtube.com/embed/cUQW2Kl6DrY?autoplay=1",
            image: "imgThumb/showreel2018.jpg"
        },
        {
            id: 12,
            name: "Tiger Remix",
            category: "Commercial TVC / 3D",
            embedUrl: "https://www.youtube.com/embed/_8-XPTglbUM?autoplay=1",
            image: "imgThumb/tiger.jpg"
        },
       
    ];

    let currentProjectIndex = 0;

    // DOM Elements
    const portfolioContainer = document.getElementById('portfolioGrid');
    const lightbox = document.getElementById('videoLightbox');
    const lightboxIframe = document.getElementById('lightboxIframe');
    const lightboxTitle = document.getElementById('lightboxTitle');
    const lightboxCounter = document.getElementById('lightboxCounter');
    const lightboxClose = document.getElementById('lightboxClose');
    const lightboxPrev = document.getElementById('lightboxPrev');
    const lightboxNext = document.getElementById('lightboxNext');
    const navbar = document.getElementById('studioNavbar');
    const mobileToggle = document.getElementById('mobileToggle');
    const navMenu = document.getElementById('navMenu');
    const backToTopBtn = document.getElementById('backToTopBtn');

    // 1. Render Portfolio Cards (Spideration 3-Column Grid)
    function renderPortfolio() {
        if (!portfolioContainer) return;

        // <span class="project-category">${project.category}</span>
        
        const html = projectsData.map((project, index) => {
            const imgSrc = normalizeImageUrl(project.image) || "images/logo-white.png";
            const safeName = escapeAttr(project.name);
            return `
                <div class="project-card" data-index="${index}">
                    <div class="project-thumbnail">
                        <img src="${escapeAttr(imgSrc)}" alt="${safeName}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='images/logo-white.png';" />
                        <div class="play-overlay">
                            <div class="play-circle" title="Play Video">
                                <svg viewBox="0 0 24 24">
                                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="project-info">
                        <h4 class="project-name">${safeName}</h4>
                    </div>
                </div>
            `;
        }).join('');

        portfolioContainer.innerHTML = html;

        // Attach Click Events to Cards
        const cards = portfolioContainer.querySelectorAll('.project-card');
        cards.forEach(card => {
            card.addEventListener('click', function () {
                const idx = parseInt(this.getAttribute('data-index'), 10);
                openLightbox(idx);
            });
        });
    }

    // 2. Lightbox Modal Controller (Prev, Next, Play, Close)
    function openLightbox(index) {
        if (index < 0 || index >= projectsData.length) return;
        currentProjectIndex = index;
        updateLightboxContent();

        if (lightbox) {
            lightbox.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }

    function updateLightboxContent() {
        const project = projectsData[currentProjectIndex];
        if (!project) return;

        if (lightboxIframe) {
            lightboxIframe.src = project.embedUrl;
        }
        if (lightboxTitle) {
            lightboxTitle.textContent = project.name;
        }
        if (lightboxCounter) {
            const currentNum = String(currentProjectIndex + 1).padStart(2, '0');
            const totalNum = String(projectsData.length).padStart(2, '0');
            lightboxCounter.textContent = `${currentNum} / ${totalNum}`;
        }
    }

    function closeLightbox() {
        if (!lightbox) return;
        lightbox.classList.remove('active');
        if (lightboxIframe) {
            // Unload iframe source to stop video and audio immediately
            lightboxIframe.src = '';
        }
        document.body.style.overflow = '';
    }

    function nextVideo() {
        currentProjectIndex = (currentProjectIndex + 1) % projectsData.length;
        updateLightboxContent();
    }

    function prevVideo() {
        currentProjectIndex = (currentProjectIndex - 1 + projectsData.length) % projectsData.length;
        updateLightboxContent();
    }

    // 3. Navigation & Scroll Handling
    function handleNavbarScroll() {
        if (!navbar) return;
        if (window.scrollY > 40) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    }

    function handleScrollSpy() {
        const sections = document.querySelectorAll('section[id]');
        const navHeight = navbar ? navbar.offsetHeight : 70;
        const scrollPosition = window.scrollY + navHeight + 50;

        // Special case: near bottom of page activates contact
        if ((window.innerHeight + window.scrollY) >= document.body.offsetHeight - 60) {
            const contactLink = document.querySelector('.nav-menu a[href="#contact"]');
            if (contactLink) {
                document.querySelectorAll('.nav-menu a').forEach(a => a.classList.remove('active'));
                contactLink.classList.add('active');
                return;
            }
        }

        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            const sectionHeight = section.offsetHeight;
            const sectionId = section.getAttribute('id');
            const navLink = document.querySelector(`.nav-menu a[href="#${sectionId}"]`);

            if (navLink) {
                if (scrollPosition >= sectionTop && scrollPosition < sectionTop + sectionHeight) {
                    navLink.classList.add('active');
                } else {
                    navLink.classList.remove('active');
                }
            }
        });
    }

    // 4. Bind All Event Handlers
    function bindEvents() {
        // Smooth navigation clicks with navbar offset
        const allNavLinks = document.querySelectorAll('.nav-menu a[href^="#"], .brand-group[href^="#"]');
        allNavLinks.forEach(link => {
            link.addEventListener('click', function (e) {
                const targetId = this.getAttribute('href');
                if (!targetId || targetId === '#') return;
                const targetEl = document.querySelector(targetId);
                if (targetEl) {
                    e.preventDefault();
                    const navHeight = navbar ? navbar.offsetHeight : 70;
                    const elementPosition = targetEl.getBoundingClientRect().top + window.pageYOffset;
                    const offsetPosition = elementPosition - navHeight;
                    window.scrollTo({
                        top: offsetPosition,
                        behavior: 'smooth'
                    });
                    if (navMenu) navMenu.classList.remove('open');
                    document.querySelectorAll('.nav-menu a').forEach(l => l.classList.remove('active'));
                    const correspondingNav = document.querySelector(`.nav-menu a[href="${targetId}"]`);
                    if (correspondingNav) correspondingNav.classList.add('active');
                }
            });
        });
        // Lightbox Close
        if (lightboxClose) {
            lightboxClose.addEventListener('click', closeLightbox);
        }

        // Lightbox Click Outside to Close
        if (lightbox) {
            lightbox.addEventListener('click', function (e) {
                if (e.target === lightbox) {
                    closeLightbox();
                }
            });
        }

        // Lightbox Prev / Next
        if (lightboxPrev) {
            lightboxPrev.addEventListener('click', function (e) {
                e.stopPropagation();
                prevVideo();
            });
        }
        if (lightboxNext) {
            lightboxNext.addEventListener('click', function (e) {
                e.stopPropagation();
                nextVideo();
            });
        }

        // Keyboard Controls
        window.addEventListener('keydown', function (e) {
            if (!lightbox || !lightbox.classList.contains('active')) return;
            if (e.key === 'Escape') {
                closeLightbox();
            } else if (e.key === 'ArrowRight') {
                nextVideo();
            } else if (e.key === 'ArrowLeft') {
                prevVideo();
            }
        });

        // Window Scroll
        window.addEventListener('scroll', function () {
            handleNavbarScroll();
            handleScrollSpy();
        });

        // Mobile Menu Toggle
        if (mobileToggle && navMenu) {
            mobileToggle.addEventListener('click', function () {
                navMenu.classList.toggle('open');
            });

            // Close mobile menu on clicking any link
            const navLinks = navMenu.querySelectorAll('a');
            navLinks.forEach(link => {
                link.addEventListener('click', function () {
                    navMenu.classList.remove('open');
                });
            });
        }

        // Back to Top Button
        if (backToTopBtn) {
            backToTopBtn.addEventListener('click', function () {
                window.scrollTo({
                    top: 0,
                    behavior: 'smooth'
                });
            });
        }

        // Hide Preloader once loaded
        window.addEventListener('load', function () {
            const preloader = document.getElementById('preloader');
            if (preloader) {
                preloader.style.opacity = '0';
                setTimeout(() => {
                    preloader.style.display = 'none';
                }, 400);
            }
        });
    }

    // Initialize

    // Movie Posters Database
    let moviesData = [
        {
                "name": "All of Us Are Dead (Ngôi Trường Xác Sống)",
                "image": "imgThumb/movies/ngoi truong zombie.jpeg"
        },
        {
                "name": "Along with the Gods (Thử Thách Thần Chết)",
                "image": "imgThumb/movies/thu thach than chet.jpg"
        },
        {
                "name": "Bọ Ngựa",
                "image": "imgThumb/movies/bo ngua.jpg"
        },
        {
                "name": "Dạ Chiêu Hỗn Chiến",
                "image": "imgThumb/movies/da chieu hon chien.jpg"
        },
        {
                "name": "Exit (Lối Thoát Trên Không)",
                "image": "imgThumb/movies/exit.jpg"
        },
        {
                "name": "Gyeongseong Creature",
                "image": "imgThumb/movies/gyeong seong.jpg"
        },
        {
                "name": "Hellbound (Bản Án Từ Địa Ngục)",
                "image": "imgThumb/movies/hellbound.jpg"
        },
        {
                "name": "Hẹn Em Ngày Nhật Thực",
                "image": "imgThumb/movies/hen em ngay ngay nhat thuc.jpg"
        },
        {
                "name": "Hộ Linh Tráng Sĩ",
                "image": "imgThumb/movies/ho linh trang si.jpg"
        },
        {
                "name": "Ip Man 3 (Diệp Vấn 3)",
                "image": "imgThumb/movies/IP MAN3.jpg"
        },
        {
                "name": "Kingdom Season 2",
                "image": "imgThumb/movies/kingdom 2.jpg"
        },
        {
                "name": "Lôi Báo",
                "image": "imgThumb/movies/loi bao1.jpg"
        },
        {
                "name": "Maika - Cô Bé Đến Từ Hành Tinh Khác",
                "image": "imgThumb/movies/maika.jpg"
        },
        {
                "name": "Mỹ Nhân Ngư (Stephen Chow)",
                "image": "imgThumb/movies/My Nhan Ngu.jpg"
        },
        {
                "name": "Nhà Bà Tôi Một Phòng",
                "image": "imgThumb/movies/nha ba toi 1 phong.jpg"
        },
        {
                "name": "Núi Tế Vong",
                "image": "imgThumb/movies/nui te vong.jpg"
        },
        {
                "name": "Parasite (Ký Sinh Trùng)",
                "image": "imgThumb/movies/ki sinh trung.jpg"
        },
        {
                "name": "Peninsula (Busan 2)",
                "image": "imgThumb/movies/busan3.jpg"
        },
        {
                "name": "Quỷ Nhập Tràng 2",
                "image": "imgThumb/movies/quy nhap trang 2.jpg"
        },
        {
                "name": "Squid Game (Trò Chơi Con Mực)",
                "image": "imgThumb/movies/squid game.jpg"
        },
        {
                "name": "Thanh Sói",
                "image": "imgThumb/movies/thanh sat.jpg"
        },
        {
                "name": "The Admiral: Roaring Currents",
                "image": "imgThumb/movies/admiral.jpg"
        },
        {
                "name": "The Penthouse: War in Life",
                "image": "imgThumb/movies/penhouse.jpg"
        },
        {
                "name": "Thượng Ẩn",
                "image": "imgThumb/movies/an thuong ai men.jpg"
        },
        {
                "name": "Tìm Xác",
                "image": "imgThumb/movies/tim xac.jpg"
        },
        {
                "name": "Train to Busan",
                "image": "imgThumb/movies/busan.jpg"
        },
        {
                "name": "Trùm Sò",
                "image": "imgThumb/movies/trum so.jpg"
        },
        {
                "name": "Trùm Sò 2",
                "image": "imgThumb/movies/trum so 2.jpg"
        },
        {
                "name": "Trạng Tí Phiêu Lưu Ký",
                "image": "imgThumb/movies/trang ty.jpg"
        },
        {
                "name": "Xạ Điêu Anh Hùng Truyện 2023",
                "image": "imgThumb/movies/xa dieu 2023.jpg"
        },
        {
                "name": "Ám Thuật Sinh Hồn",
                "image": "imgThumb/movies/atsh.jpg"
        },
        {
                "name": "Đàm Phán",
                "image": "imgThumb/movies/dam phan.jpg"
        },
        {
                "name": "Đại Chiến Thành Ansi",
                "image": "imgThumb/movies/dai chien_Ansi_poster.jpg"
        },
        {
                "name": "Địch Nhân Kiệt",
                "image": "imgThumb/movies/dich nhan kiet.jpg"
        },
        {
                "name": "Ốc Mượn Hồn",
                "image": "imgThumb/movies/oc muon hon.jpg"
        }
];

    // Render Featured Movies Poster Slider
    function renderMovieSlider() {
        const track = document.getElementById('movieCarouselTrack');
        if (!track) return;

        const html = moviesData.map(movie => {
            const imgSrc = normalizeImageUrl(movie.image) || "images/logo-white.png";
            const safeName = escapeAttr(movie.name);
            return `
                <div class="movie-poster-card">
                    <div class="movie-poster-img-wrap">
                        <img src="${escapeAttr(imgSrc)}" alt="${safeName}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='images/logo-white.png';" />
                    </div>
                    <div class="movie-poster-info">
                        <h4 class="movie-poster-name" title="${safeName}">${safeName}</h4>
                    </div>
                </div>
            `;
        }).join('');

        track.innerHTML = html;
        bindMovieSliderControls();
    }

    function bindMovieSliderControls() {
        if (movieSliderControlsBound) return;
        const wrapper = document.getElementById('movieCarouselWrapper');
        const prevBtn = document.getElementById('movieSliderPrev');
        const nextBtn = document.getElementById('movieSliderNext');
        if (!wrapper) return;
        movieSliderControlsBound = true;

        const scrollStep = 460;

        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                wrapper.scrollBy({ left: scrollStep, behavior: 'smooth' });
            });
        }

        if (prevBtn) {
            prevBtn.addEventListener('click', () => {
                wrapper.scrollBy({ left: -scrollStep, behavior: 'smooth' });
            });
        }

        // Mouse Drag to Scroll
        let isDown = false;
        let startX;
        let scrollLeft;

        wrapper.addEventListener('mousedown', (e) => {
            isDown = true;
            startX = e.pageX - wrapper.offsetLeft;
            scrollLeft = wrapper.scrollLeft;
        });
        wrapper.addEventListener('mouseleave', () => {
            isDown = false;
        });
        wrapper.addEventListener('mouseup', () => {
            isDown = false;
        });
        wrapper.addEventListener('mousemove', (e) => {
            if (!isDown) return;
            e.preventDefault();
            const x = e.pageX - wrapper.offsetLeft;
            const walk = (x - startX) * 1.5;
            wrapper.scrollLeft = scrollLeft - walk;
        });
    }


    // =========================================================================
    // DYNAMIC DATA SYNC (LOCAL STORAGE, BUNDLED JSON & GOOGLE DRIVE WEBHOOK)
    // =========================================================================
    const STORAGE_KEY = "pidvfx_site_data";
    const UNSYNCED_KEY = "pidvfx_unsynced_at";

    async function syncDynamicData() {
        let webhookUrl = null;
        let hasCachedData = false;

        // 1. Check local storage cache (instant load for device that visited admin)
        try {
            const cached = localStorage.getItem(STORAGE_KEY);
            if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed && (Array.isArray(parsed.projects) || Array.isArray(parsed.movies))) {
                    applyData(parsed);
                    hasCachedData = true;
                }
                if (parsed && parsed.settings && parsed.settings.googleDriveWebhookUrl) {
                    webhookUrl = parsed.settings.googleDriveWebhookUrl;
                }
            }
        } catch (e) {}

        // 2. Fetch bundled data/site_data.json (instant load for phone & guest visitors)
        try {
            const resp = await fetch('data/site_data.json?v=' + Date.now());
            if (resp.ok) {
                const data = await resp.json();
                if (!hasCachedData) {
                    applyData(data);
                }
                if (!webhookUrl && data.settings && data.settings.googleDriveWebhookUrl) {
                    webhookUrl = data.settings.googleDriveWebhookUrl;
                }
            }
        } catch (e) {}

        // 3. If Google Drive Webhook configured, pull real-time data from Google Cloud
        if (webhookUrl) {
            try {
                const gResp = await fetch(webhookUrl + (webhookUrl.includes('?') ? '&' : '?') + 't=' + Date.now());
                if (gResp.ok) {
                    const gData = await gResp.json();
                    if (gData && (gData.projects || gData.movies)) {
                        let skipOverwrite = false;
                        try {
                            const unsyncedRaw = localStorage.getItem(UNSYNCED_KEY);
                            const unsyncedAt = unsyncedRaw ? parseInt(unsyncedRaw, 10) : 0;
                            if (hasCachedData && unsyncedAt && !Number.isNaN(unsyncedAt) && (Date.now() - unsyncedAt < 5 * 60 * 1000)) {
                                skipOverwrite = true;
                            }
                        } catch (err) {}

                        if (!skipOverwrite) {
                            applyData(gData);
                            try {
                                localStorage.setItem(STORAGE_KEY, JSON.stringify(gData));
                            } catch (err) {}
                        }
                    }
                }
            } catch (e) {
                console.log("Drive webhook sync skipped, using bundled data", e);
            }
        }
    }

    function applyData(data) {
        if (!data) return;
        let changed = false;
        if (Array.isArray(data.projects) && data.projects.length > 0) {
            projectsData = data.projects.filter(p => p.active !== false);
            renderPortfolio();
            changed = true;
        }
        if (Array.isArray(data.movies) && data.movies.length > 0) {
            moviesData = data.movies.filter(m => m.active !== false);
            renderMovieSlider();
            changed = true;
        }
    }

    function init() {
        renderPortfolio();
        renderMovieSlider();
        syncDynamicData();
        bindEvents();
        handleNavbarScroll();
        handleScrollSpy();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
