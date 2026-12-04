/* test/paper-viewer.js — zooming and panning a page of the booklet or the answer sheet.
   Test tab; loaded by js/test.js. */
(() => {
  "use strict";
  const { element: control } = HSKTest;

  // Pan and zoom for the exam papers, like a PDF viewer. Drag with a mouse, pen or one finger to pan;
  // zoom with the mouse wheel (or Ctrl + wheel and trackpad pinch), a two-finger pinch, the toolbar,
  // or the + − 0 keys. Zoom is relative to the pane width: 100% fits the page to the pane.

  const dragThreshold = 6;
  const step = 1.25;
  const fieldSelector = "input, textarea, select, [contenteditable]";

  const ZOOM_LIMITS = { min: 0.5, max: 3 };

  function clampZoom(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, number)) : 1;
  }

  function createPaperViewer(viewport, { designWidth, label, zoom: initial = 1, wheelZooms = () => true, onZoom } = {}) {
    const sizer = control("div", "paper-sizer");
    const surface = control("div", "paper-surface");
    sizer.append(surface);
    viewport.replaceChildren(sizer);
    viewport.classList.add("paper-viewport");

    const toolbar = control("div", "paper-zoom");
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", label + " zoom");
    const zoomOut = control("button", "paper-zoom-button", "−");
    zoomOut.type = "button";
    zoomOut.setAttribute("aria-label", "Zoom out");
    const value = control("output", "paper-zoom-value", "100%");
    value.setAttribute("aria-label", "Zoom level");
    const zoomIn = control("button", "paper-zoom-button", "+");
    zoomIn.type = "button";
    zoomIn.setAttribute("aria-label", "Zoom in");
    const fit = control("button", "paper-zoom-fit", "Fit");
    fit.type = "button";
    fit.title = "Fit the page to the pane width (0)";
    fit.setAttribute("aria-label", "Fit to width");
    toolbar.append(zoomOut, value, zoomIn, fit);
    viewport.after(toolbar);

    let layoutWidth = 0;
    let fitScale = 1;
    let pageHeight = 0;
    let relative = clampZoom(initial);
    const pointers = new Map();
    let gesture = null;
    let suppressClick = false;
    let clickTimer;

    const scale = () => relative * fitScale;

    function contentWidth() {
      const style = getComputedStyle(viewport);
      return viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }

    function apply() {
      const current = scale();
      surface.style.transform = Math.abs(current - 1) < 0.001 ? "" : "scale(" + current + ")";
      sizer.style.width = layoutWidth * current + "px";
      sizer.style.height = pageHeight * current + "px";
      value.value = Math.round(relative * 100) + "%";
      zoomOut.disabled = relative <= ZOOM_LIMITS.min + 0.001;
      zoomIn.disabled = relative >= ZOOM_LIMITS.max - 0.001;
      fit.setAttribute("aria-pressed", String(Math.abs(relative - 1) < 0.001));
    }

    // The page is laid out at its design width, or narrower on a small pane so that it reflows.
    function layout() {
      if (!viewport.getClientRects().length) return;
      const available = Math.max(160, contentWidth());
      const width = Math.min(available, designWidth);
      if (width !== layoutWidth) {
        layoutWidth = width;
        surface.style.width = width + "px";
      }
      fitScale = available / layoutWidth;
      apply();
    }

    function zoomTo(next, anchorX, anchorY, notify = true) {
      next = clampZoom(next);
      if (Math.abs(next - relative) < 0.0005) return;
      const area = viewport.getBoundingClientRect();
      const x = anchorX ?? area.left + viewport.clientWidth / 2;
      const y = anchorY ?? area.top + viewport.clientHeight / 2;
      const before = sizer.getBoundingClientRect();
      const pageX = (x - before.left) / scale();
      const pageY = (y - before.top) / scale();
      relative = next;
      apply();
      // Keep the point under the cursor (or between the fingers) in place.
      const after = sizer.getBoundingClientRect();
      viewport.scrollLeft += after.left + pageX * scale() - x;
      viewport.scrollTop += after.top + pageY * scale() - y;
      if (notify) onZoom?.(relative);
    }

    function stepZoom(direction) {
      let next = direction > 0 ? relative * step : relative / step;
      // Stop at the fitted width on the way through it.
      if ((relative < 1 && next > 1) || (relative > 1 && next < 1)) next = 1;
      zoomTo(next);
    }

    function fitWidth() {
      zoomTo(1);
      viewport.scrollLeft = 0;
    }

    zoomOut.addEventListener("click", () => stepZoom(-1));
    zoomIn.addEventListener("click", () => stepZoom(1));
    fit.addEventListener("click", fitWidth);

    viewport.addEventListener("wheel", (event) => {
      if (!event.ctrlKey && !event.metaKey && !wheelZooms()) return;
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
      // Trackpad pinches arrive as Ctrl + wheel with small deltas; mouse wheels move in larger notches.
      const factor = Math.exp(-delta / (event.ctrlKey ? 100 : 500));
      zoomTo(relative * Math.min(step, Math.max(1 / step, factor)), event.clientX, event.clientY);
    }, { passive: false });

    function pinchState() {
      const [a, b] = pointers.values();
      const box = sizer.getBoundingClientRect();
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, x, y, pageX: (x - box.left) / scale(), pageY: (y - box.top) / scale() };
    }

    function startPan(id, point) {
      gesture = { type: "press", id, startX: point.x, startY: point.y, left: viewport.scrollLeft, top: viewport.scrollTop };
    }

    viewport.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.target.closest(fieldSelector)) return;
      const point = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, point);
      if (pointers.size === 1) {
        suppressClick = false;
        startPan(event.pointerId, point);
      } else if (pointers.size === 2) {
        gesture = { type: "pinch", relative, ...pinchState() };
        suppressClick = true;
        viewport.classList.add("is-panning");
      }
    });

    viewport.addEventListener("pointermove", (event) => {
      const point = pointers.get(event.pointerId);
      if (!point) return;
      point.x = event.clientX;
      point.y = event.clientY;
      if (gesture?.type === "pinch") {
        const now = pinchState();
        const next = clampZoom(gesture.relative * now.distance / gesture.distance);
        relative = next;
        apply();
        const box = sizer.getBoundingClientRect();
        viewport.scrollLeft += box.left + gesture.pageX * scale() - now.x;
        viewport.scrollTop += box.top + gesture.pageY * scale() - now.y;
        return;
      }
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (gesture.type === "press") {
        if (Math.hypot(dx, dy) < dragThreshold) return;
        gesture.type = "pan";
        suppressClick = true;
        viewport.classList.add("is-panning");
        try {
          viewport.setPointerCapture(event.pointerId);
        } catch {
          // The pointer may already be gone.
        }
      }
      viewport.scrollLeft = gesture.left - dx;
      viewport.scrollTop = gesture.top - dy;
    });

    function release(event) {
      if (!pointers.delete(event.pointerId)) return;
      // The click that ends a drag follows straight away; after that, clicks count again.
      clearTimeout(clickTimer);
      if (suppressClick) clickTimer = setTimeout(() => { suppressClick = false; }, 350);
      if (gesture?.type === "pinch") {
        onZoom?.(relative);
        if (pointers.size === 1) {
          const [[id, point]] = pointers;
          startPan(id, point);
          gesture.type = "pan";
        } else if (!pointers.size) {
          gesture = null;
          viewport.classList.remove("is-panning");
        }
        return;
      }
      if (gesture?.id === event.pointerId) {
        gesture = null;
        viewport.classList.remove("is-panning");
      }
    }
    viewport.addEventListener("pointerup", release);
    viewport.addEventListener("pointercancel", release);
    viewport.addEventListener("lostpointercapture", (event) => {
      if (gesture?.id === event.pointerId && gesture.type === "pan" && pointers.size <= 1) release(event);
    });
    // A drag is not a click: don't mark a bubble or follow a question number at the end of a pan.
    viewport.addEventListener("click", (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    viewport.addEventListener("dragstart", (event) => event.preventDefault());

    viewport.addEventListener("keydown", (event) => {
      suppressClick = false;
      if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest(fieldSelector)) return;
      if (event.key === "+" || event.key === "=") stepZoom(1);
      else if (event.key === "-" || event.key === "_") stepZoom(-1);
      else if (event.key === "0") fitWidth();
      else return;
      event.preventDefault();
    });

    new ResizeObserver(layout).observe(viewport);
    new ResizeObserver((entries) => {
      const height = entries.at(-1).contentRect.height;
      if (Math.abs(height - pageHeight) < 0.5) return;
      pageHeight = height;
      apply();
    }).observe(surface);

    return {
      surface,
      toolbar,
      layout,
      // A new page opens at its top, keeping the reader's zoom.
      top() {
        viewport.scrollTop = 0;
        viewport.scrollLeft = 0;
      },
      setZoom(next) {
        relative = clampZoom(next);
        apply();
      },
    };
  }

  Object.assign(HSKTest, { ZOOM_LIMITS, clampZoom, createPaperViewer });
})();
