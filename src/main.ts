import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PHONE_MODELS, SECTION_INFO, type ModelKey } from './data/models';
import { PhoneViewer, supportsWebGL } from './scene/PhoneViewer';
import { OverlayUI } from './ui/overlay';

gsap.registerPlugin(ScrollTrigger);

const THEME_STORAGE_KEY = 'sinz-store-theme';

function initThemeToggle(): void {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') {
    document.documentElement.dataset.theme = saved;
  } else {
    // Respect system preference while keeping light studio feel default if neutral
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = prefersDark ? 'dark' : 'light';
  }

  const toggleBtn = document.getElementById('theme-toggle');
  toggleBtn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_STORAGE_KEY, next);
  });
}

function init(): void {
  initThemeToggle();

  const overlay = new OverlayUI();
  let currentKey: ModelKey = '18';

  const selectModel = async (key: ModelKey, viewer?: PhoneViewer) => {
    currentKey = key;
    const spec = PHONE_MODELS[key];
    overlay.applyModel(spec);
    overlay.hideError();

    if (viewer) {
      viewer.resetUserRotation();
      await viewer.loadModel(spec);
    }
  };

  // Fallback immediately if WebGL is unavailable
  if (!supportsWebGL()) {
    overlay.buildModelNav((key) => void selectModel(key));
    overlay.applyModel(PHONE_MODELS[currentKey]);
    overlay.showWebGLFallback();
    return;
  }

  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
  const container = document.getElementById('canvas-container') as HTMLElement;

  let viewer: PhoneViewer;
  try {
    viewer = new PhoneViewer(canvas, container, {
      onProgress: (spec, percent, subtitle) => {
        overlay.setLoading(true, `Memuat ${spec.name}`, percent, subtitle);
      },
      onLoaded: () => {
        overlay.setLoading(false);
      },
      onError: (spec, err) => {
        console.error(`[Sinz Store 3D] Gagal memuat ${spec.name}:`, err);
        overlay.setLoading(false);
        overlay.showError(`Model ${spec.name} gagal dimuat.`, () => {
          void viewer.loadModel(spec);
        });
      },
      onCallouts: (items, opacity) => {
        overlay.updateCallouts(items, opacity);
      },
      onContextLost: () => {
        overlay.showWebGLFallback();
      },
    });
  } catch (err) {
    console.error('[Sinz Store 3D] Inisialisasi WebGL gagal:', err);
    overlay.buildModelNav((key) => void selectModel(key));
    overlay.applyModel(PHONE_MODELS[currentKey]);
    overlay.showWebGLFallback();
    return;
  }

  // Expose lightweight debug handle for automated browser checks (no secrets, read-only)
  (window as unknown as Record<string, unknown>).__sinzDebug = {
    getNodeInfo: () => viewer.getActiveModelInfo(),
    selectModel: (key: ModelKey) => selectModel(key, viewer),
    jumpToProgress: (p: number) => viewer.setTimelineProgress(p),
  };

  // Model switcher dock
  overlay.buildModelNav((key) => void selectModel(key, viewer));

  // Action buttons
  document.getElementById('btn-back-top')?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('btn-reset-rotation')?.addEventListener('click', () => {
    viewer.resetUserRotation();
  });

  // Chapter rail navigation buttons
  document.querySelectorAll<HTMLButtonElement>('.chapter-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const target = dot.dataset.target;
      if (target) {
        document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });

  // GSAP ScrollTrigger master choreography driving timeline progress (0..4)
  const mainEl = document.getElementById('scroll-content')!;
  const state = { progress: 0 };

  gsap.to(state, {
    progress: 4,
    ease: 'none',
    scrollTrigger: {
      trigger: mainEl,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.35,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        viewer.setTimelineProgress(self.progress * 4);
        overlay.setScrollProgress(self.progress);
        const chapterIdx = Math.min(
          SECTION_INFO.length - 1,
          Math.max(0, Math.round(self.progress * (SECTION_INFO.length - 1)))
        );
        const sec = SECTION_INFO[chapterIdx];
        overlay.setActiveChapter(chapterIdx, `${sec.index} · ${sec.label}`);
      },
    },
  });

  // Subtle editorial entrance stagger for each chapter card on scroll
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReduced) {
    document.querySelectorAll<HTMLElement>('.chapter').forEach((chapter, idx) => {
      if (idx === 0) return;
      const targets = chapter.querySelectorAll('.chapter-top, .info-card');
      gsap.from(targets, {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: chapter,
          start: 'top 76%',
          toggleActions: 'play none none reverse',
        },
      });
    });
  }

  // Load initial model (18 Pro — Biru Muda)
  void selectModel(currentKey, viewer);
}

init();
