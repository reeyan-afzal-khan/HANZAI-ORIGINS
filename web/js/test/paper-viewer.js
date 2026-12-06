/* test/paper-viewer.js — zooming and panning a page of the booklet or the answer sheet.
   Test tab; loaded by js/test.js. */
(() => {
  "use strict";
  const { element: control } = HSKTest;

  // Pan and zoom for the exam papers, like a PDF viewer. Drag with a mouse, pen or one finger to pan;
  // zoom with the mouse wheel (or Ctrl + wheel and trackpad pinch), a two-finger pinch, the toolbar,
  // or the + − 0 keys. Zoom is relative to the fitted size: 100% fits the page to the pane's width
  // (never larger than maxFit), or, for a page that should cover the pane (cover), to its height
  // where that is the larger, the sides then a pan away and the middle in view. Zooming keeps the
  // point under the cursor (or between the fingers) where it is while the page is larger than the
  // pane; a page zoomed out to smaller than the pane settles in its middle (test.css, .paper-sizer).

  const dragThreshold = 6;
  const step = 1.25;
  const fieldSelector = "input, textarea, select, [contenteditable]";

  const ZOOM_LIMITS = { min: 0.5, max: 3 };

  function clampZoom(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, number)) : 1;
  }

  function createPaperViewer(viewport, {
    designWidth, label, zoom: initial = 1, cover = false, maxFit = Infinity, nativeTouch = false,
    wheelZooms = () => true, onZoom,
  } = {}) {
    const sizer = control("div", "paper-sizer");
    const surface = control("div", "paper-surface");
    sizer.append(surface);
    viewport.replaceChildren(sizer);
    viewport.classList.add("paper-viewport");
    viewport.classList.toggle("paper-native-touch", nativeTouch);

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
    fit.title = cover ? "Fit the page to the pane (0)" : "Fit the page to the pane width (0)";
    fit.setAttribute("aria-label", cover ? "Fit to the pane" : "Fit to width");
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
    // Whether the reader has moved the page since it opened: until then a new fit re-centres it.
    let moved = false;

    const scale = () => relative * fitScale;

    function contentWidth() {
      const style = getComputedStyle(viewport);
      return viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }

    function contentHeight() {
      const style = getComputedStyle(viewport);
      return viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    }

    // A page wider than the pane opens at its middle: on the answer sheet, where the answers are.
    function centre() {
      viewport.scrollLeft = cover ? Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2) : 0;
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
      // The whole page in view, centred: nothing to drag (test.css drops the hand).
      viewport.classList.toggle("is-whole",
        viewport.scrollWidth <= viewport.clientWidth + 1 && viewport.scrollHeight <= viewport.clientHeight + 1);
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
      fitScale = Math.min(available / layoutWidth, maxFit);
      if (cover && pageHeight > 0) fitScale = Math.max(fitScale, (contentHeight() - 1) / pageHeight);
      apply();
      if (cover && !moved) centre();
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
      if (notify) moved = true;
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
      centre();
    }

    zoomOut.addEventListener("click", () => stepZoom(-1));
    zoomIn.addEventListener("click", () => stepZoom(1));
    fit.addEventListener("click", fitWidth);

    viewport.addEventListener("wheel", (event) => {
      moved = true;
      if (!event.ctrlKey && !event.metaKey && !wheelZooms()) return;
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
      // Trackpad pinches arrive as Ctrl + wheel with small deltas; mouse wheels move in larger notches.
      const factor = Math.exp(-delta / (event.ctrlKey ? 100 : 500));
      zoomTo(relative * Math.min(step, Math.max(1 / step, factor)), event.clientX, event.clientY);
    }, { passive: false });

    // The two fingers: how far apart they are, and the point midway between them.
    function pinchState() {
      const [a, b] = pointers.values();
      return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }

    // The spot of the page (in its own unscaled pixels) at a point on the screen.
    function pagePoint(x, y) {
      const box = sizer.getBoundingClientRect();
      return { pageX: (x - box.left) / scale(), pageY: (y - box.top) / scale() };
    }

    function startPan(id, point) {
      gesture = { type: "press", id, startX: point.x, startY: point.y, left: viewport.scrollLeft, top: viewport.scrollTop };
    }

    viewport.addEventListener("pointerdown", (event) => {
      if (nativeTouch && event.pointerType === "touch") return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (event.target.closest(fieldSelector)) return;
      const point = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, point);
      if (pointers.size === 1) {
        suppressClick = false;
        startPan(event.pointerId, point);
      } else if (pointers.size === 2) {
        const state = pinchState();
        gesture = { type: "pinch", ...state, ...pagePoint(state.x, state.y) };
        suppressClick = true;
        moved = true;
        viewport.classList.add("is-panning");
      }
    });

    viewport.addEventListener("pointermove", (event) => {
      const point = pointers.get(event.pointerId);
      if (!point) return;
      point.x = event.clientX;
      point.y = event.clientY;
      if (gesture?.type === "pinch") {
        // The spot between the fingers stays between them, grown or shrunk as they spread or close
        // and carried where they go. Where it cannot stay (at an edge of the page, or on a page
        // smaller than the pane, which keeps to its middle) the pinch goes on from what is under the
        // fingers then, rather than sliding the first spot back under them once the page is large
        // enough. The zoom follows the fingers move by move, so at a zoom limit the spread is not
        // banked: closing them again zooms back at once.
        const now = pinchState();
        relative = clampZoom(relative * now.distance / gesture.distance);
        gesture.distance = now.distance;
        apply();
        let box = sizer.getBoundingClientRect();
        viewport.scrollLeft += box.left + gesture.pageX * scale() - now.x;
        viewport.scrollTop += box.top + gesture.pageY * scale() - now.y;
        box = sizer.getBoundingClientRect();
        if (Math.abs(box.left + gesture.pageX * scale() - now.x) > 1) gesture.pageX = (now.x - box.left) / scale();
        if (Math.abs(box.top + gesture.pageY * scale() - now.y) > 1) gesture.pageY = (now.y - box.top) / scale();
        return;
      }
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (gesture.type === "press") {
        if (Math.hypot(dx, dy) < dragThreshold) return;
        gesture.type = "pan";
        suppressClick = true;
        moved = true;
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
    // Only the viewport's own capture ending ends a pan. A finger or a pen is held by whatever it lands
    // on, and when the pan takes the pointer for the viewport that element loses it — an event that
    // bubbles here, and that used to end the pan on its first move: on a touch screen the page could
    // only be dragged by its margin.
    viewport.addEventListener("lostpointercapture", (event) => {
      if (event.target !== viewport) return;
      if (gesture?.id === event.pointerId && gesture.type === "pan" && pointers.size <= 1) release(event);
    });
    // A drag is not a click: don't mark a bubble at the end of a pan.
    viewport.addEventListener("click", (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    viewport.addEventListener("dragstart", (event) => event.preventDefault());

    viewport.addEventListener("keydown", (event) => {
      suppressClick = false;
      if (event.key.startsWith("Arrow") || event.key.startsWith("Page") || event.key === "Home" || event.key === "End") moved = true;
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
      // A page that covers the pane is fitted by its height, so a new height is a new fit.
      if (cover) layout();
      else apply();
    }).observe(surface);

    return {
      surface,
      toolbar,
      layout,
      // A new page opens at its top, keeping the reader's zoom and, on the booklet, how far across
      // they had moved it, so a page turned while zoomed in shows the same column of the new page
      // rather than jumping back to its left edge. A page that covers the pane opens centred.
      top() {
        moved = false;
        viewport.scrollTop = 0;
        if (cover) centre();
      },
      setZoom(next) {
        relative = clampZoom(next);
        apply();
      },
    };
  }

  Object.assign(HSKTest, { ZOOM_LIMITS, clampZoom, createPaperViewer });
})();
