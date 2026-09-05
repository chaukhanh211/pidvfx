/**
 * PID VFX - Controller Script
 * Layout & Interaction inspired by Spideration.vn
 */

(function () {
    'use strict';

    // Video Project Database
    const projectsData = [
        {
            id: 1,
            name: "Showreel 2023 - 2024",
            category: "Showreel 2023 - 2024",
            embedUrl: "https://www.youtube.com/embed/FcLKPS69o-E?autoplay=1",
            image: "imgThumb/skon.jpg"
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
            return `
                <div class="project-card" data-index="${index}">
                    <div class="project-thumbnail">
                        <img src="${project.image}" alt="${project.name}" loading="lazy" />
                        <div class="play-overlay">
                            <div class="play-circle" title="Play Video">
                                <svg viewBox="0 0 24 24">
                                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="project-info">
                        <h4 class="project-name">${project.name}</h4>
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
        const scrollPosition = window.scrollY + 160;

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
    function init() {
        renderPortfolio();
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
