import { MODEL_ORDER, PHONE_MODELS, type ModelKey, type PhoneModelSpec } from '../data/models';

export interface ProjectedCallout {
  id: string;
  title: string;
  subtitle: string;
  isIllustration?: boolean;
  anchorX: number;
  anchorY: number;
  labelX: number;
  labelY: number;
  placement: 'above' | 'below' | 'left' | 'right';
  opacity: number;
}

export class OverlayUI {
  private readonly modelNameEl = document.getElementById('model-name')!;
  private readonly heroColorEl = document.getElementById('hero-color-label')!;
  private readonly heroTaglineEl = document.getElementById('hero-tagline')!;
  private readonly specListEl = document.getElementById('spec-list')!;
  private readonly cameraSummaryEl = document.getElementById('camera-summary')!;
  private readonly cameraListEl = document.getElementById('camera-list')!;
  private readonly modelNavEl = document.getElementById('model-nav')!;
  private readonly headerStageEl = document.getElementById('header-stage')!;
  private readonly scrollProgressEl = document.getElementById('scroll-progress-bar')!;

  private readonly loaderOverlayEl = document.getElementById('loader-overlay')!;
  private readonly loaderTitleEl = document.getElementById('loader-title')!;
  private readonly loaderPercentEl = document.getElementById('loader-percent')!;
  private readonly loaderFillEl = document.getElementById('loader-fill')!;
  private readonly loaderSubtitleEl = document.getElementById('loader-subtitle')!;

  private readonly errorToastEl = document.getElementById('model-error')!;
  private readonly errorTextEl = document.getElementById('model-error-text')!;
  private readonly retryBtnEl = document.getElementById('model-retry-btn') as HTMLButtonElement;

  private readonly fallbackSectionEl = document.getElementById('webgl-fallback')!;
  private readonly fallbackNameEl = document.getElementById('fallback-model-name')!;
  private readonly fallbackSpecsEl = document.getElementById('fallback-specs')!;
  private readonly fallbackCamsEl = document.getElementById('fallback-cam-specs')!;

  private readonly calloutLayerEl = document.getElementById('callout-layer')!;
  private readonly calloutSvgEl = document.getElementById('callout-svg') as unknown as SVGSVGElement;
  private readonly calloutLabelsEl = document.getElementById('callout-labels')!;

  private readonly chapterDots = Array.from(document.querySelectorAll<HTMLButtonElement>('.chapter-dot'));
  private modelButtons = new Map<ModelKey, HTMLButtonElement>();
  private calloutNodePool = new Map<
    string,
    {
      chip: HTMLDivElement;
      line: SVGPolylineElement;
      dot: SVGCircleElement;
    }
  >();

  buildModelNav(onSelect: (key: ModelKey) => void): void {
    this.modelNavEl.innerHTML = '';
    for (const key of MODEL_ORDER) {
      const model = PHONE_MODELS[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'model-btn';
      btn.id = `select-model-${model.key}`;
      btn.dataset.modelKey = key;
      btn.setAttribute('aria-label', `${model.name} (${model.colorName})`);
      btn.setAttribute('aria-pressed', 'false');

      const swatch = document.createElement('span');
      swatch.className = 'model-swatch';
      swatch.style.backgroundColor = model.theme.swatch;
      swatch.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.textContent = model.shortName;

      btn.append(swatch, label);
      btn.addEventListener('click', () => onSelect(key));
      this.modelNavEl.appendChild(btn);
      this.modelButtons.set(key, btn);
    }
  }

  applyModel(model: PhoneModelSpec): void {
    document.body.dataset.model = model.key;
    this.modelNameEl.textContent = model.name;
    this.heroColorEl.textContent = model.colorName;
    this.heroTaglineEl.textContent = model.tagline;
    this.cameraSummaryEl.textContent = model.cameraSummary;

    this.modelButtons.forEach((btn, key) => {
      btn.setAttribute('aria-pressed', String(key === model.key));
    });

    const specItems = [
      { label: 'Layar', value: model.specs.layar, wide: true },
      { label: 'Chip', value: model.specs.chip, wide: false },
      { label: 'Memori', value: model.specs.memori, wide: false },
      { label: 'Berat', value: model.specs.berat, wide: false },
      { label: 'Tahan air', value: model.specs.tahanAir, wide: false },
    ];

    const renderSpecs = (el: Element) => {
      el.innerHTML = specItems
        .map(
          (item) =>
            `<div class="spec-item${item.wide ? ' is-wide' : ''}"><dt>${item.label}</dt><dd>${item.value}</dd></div>`
        )
        .join('');
    };
    renderSpecs(this.specListEl);
    renderSpecs(this.fallbackSpecsEl);

    const renderCams = (el: Element) => {
      el.innerHTML = model.cameras
        .map(
          (cam) =>
            `<div class="cam-row"><dt>${cam.role}</dt><dd>${cam.spec}</dd></div>`
        )
        .join('');
    };
    renderCams(this.cameraListEl);
    renderCams(this.fallbackCamsEl);

    this.fallbackNameEl.textContent = model.name;
  }

  setLoading(visible: boolean, title = 'Memuat model 3D', percent?: number, subtitle = ''): void {
    if (!visible) {
      this.loaderOverlayEl.classList.add('is-hidden');
      return;
    }
    this.loaderOverlayEl.classList.remove('is-hidden');
    this.loaderTitleEl.textContent = title;
    this.loaderSubtitleEl.textContent = subtitle || 'Menyiapkan geometri & material studio…';

    if (typeof percent === 'number' && Number.isFinite(percent)) {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      this.loaderFillEl.classList.remove('is-indeterminate');
      this.loaderFillEl.style.width = `${clamped}%`;
      this.loaderPercentEl.textContent = `${clamped}%`;
    } else {
      this.loaderFillEl.classList.add('is-indeterminate');
      this.loaderPercentEl.textContent = '…';
    }
  }

  showError(message: string, onRetry: () => void): void {
    this.errorTextEl.textContent = message;
    this.errorToastEl.hidden = false;
    this.retryBtnEl.onclick = () => {
      this.errorToastEl.hidden = true;
      onRetry();
    };
  }

  hideError(): void {
    this.errorToastEl.hidden = true;
  }

  showWebGLFallback(): void {
    document.getElementById('canvas-container')!.style.display = 'none';
    document.getElementById('scroll-content')!.style.display = 'none';
    document.getElementById('callout-layer')!.style.display = 'none';
    document.querySelector<HTMLElement>('.chapter-rail')!.style.display = 'none';
    this.loaderOverlayEl.classList.add('is-hidden');
    this.fallbackSectionEl.hidden = false;
  }

  setScrollProgress(ratio: number): void {
    const pct = Math.max(0, Math.min(100, ratio * 100));
    this.scrollProgressEl.style.width = `${pct}%`;
  }

  setActiveChapter(index: number, stageLabel: string): void {
    this.headerStageEl.textContent = stageLabel;
    this.chapterDots.forEach((dot, i) => {
      dot.classList.toggle('active', i === index);
    });
  }

  updateCallouts(items: ProjectedCallout[], overallOpacity: number): void {
    if (overallOpacity <= 0.01 || items.length === 0) {
      this.calloutLayerEl.classList.remove('is-visible');
      this.calloutLayerEl.style.opacity = '0';
      return;
    }

    this.calloutLayerEl.classList.add('is-visible');
    this.calloutLayerEl.style.opacity = String(Math.max(0, Math.min(1, overallOpacity)));

    const activeIds = new Set(items.map((it) => it.id));

    for (const [id, entry] of this.calloutNodePool) {
      if (!activeIds.has(id)) {
        entry.chip.style.opacity = '0';
        entry.line.style.opacity = '0';
        entry.dot.style.opacity = '0';
      }
    }

    for (const item of items) {
      let entry = this.calloutNodePool.get(item.id);
      if (!entry) {
        const chip = document.createElement('div');
        chip.className = `callout-chip${item.isIllustration ? ' is-illustration' : ''}`;
        const titleEl = document.createElement('div');
        titleEl.className = 'callout-chip-title';
        titleEl.textContent = item.title;
        if (item.isIllustration) {
          const badge = document.createElement('em');
          badge.className = 'tag-ilustrasi';
          badge.textContent = 'ilustrasi';
          titleEl.appendChild(badge);
        }
        const subEl = document.createElement('span');
        subEl.className = 'callout-chip-sub';
        subEl.textContent = item.subtitle;
        chip.append(titleEl, subEl);

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        line.setAttribute('class', 'callout-line');

        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('class', item.isIllustration ? 'callout-dot-ilustrasi' : 'callout-dot');
        dot.setAttribute('r', '3.5');

        this.calloutLabelsEl.appendChild(chip);
        this.calloutSvgEl.append(line, dot);
        entry = { chip, line, dot };
        this.calloutNodePool.set(item.id, entry);
      }

      entry.chip.classList.toggle('place-below', item.placement === 'below');
      entry.chip.classList.toggle('align-left', item.placement === 'right');
      entry.chip.classList.toggle('align-right', item.placement === 'left');
      entry.chip.style.left = `${item.labelX.toFixed(1)}px`;
      entry.chip.style.top = `${item.labelY.toFixed(1)}px`;
      entry.chip.style.opacity = String(item.opacity);

      if (item.placement === 'above' || item.placement === 'below') {
        const midY = item.labelY + (item.placement === 'above' ? 10 : -10);
        entry.line.setAttribute(
          'points',
          `${item.anchorX.toFixed(1)},${item.anchorY.toFixed(1)} ${item.labelX.toFixed(1)},${midY.toFixed(1)} ${item.labelX.toFixed(1)},${item.labelY.toFixed(1)}`
        );
      } else {
        const elbowX = item.placement === 'left' ? item.labelX + 12 : item.labelX - 12;
        entry.line.setAttribute(
          'points',
          `${item.anchorX.toFixed(1)},${item.anchorY.toFixed(1)} ${elbowX.toFixed(1)},${item.labelY.toFixed(1)} ${item.labelX.toFixed(1)},${item.labelY.toFixed(1)}`
        );
      }
      entry.line.style.opacity = String(item.opacity);

      entry.dot.setAttribute('cx', item.anchorX.toFixed(1));
      entry.dot.setAttribute('cy', item.anchorY.toFixed(1));
      entry.dot.style.opacity = String(item.opacity);
    }
  }
}
