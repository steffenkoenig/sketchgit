
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Fabric.js mock ───────────────────────────────────────────────────────────
// vi.mock() is hoisted before variable declarations, so shared mock state must
// be created with vi.hoisted() to avoid "cannot access before initialization".

const { mockCanvasInstance, canvasEventHandlers, makeFabricObject } = vi.hoisted(() => {
  const canvasEventHandlers: Record<string, (e: unknown) => void> = {};

  function makeFabricObject(opts: Record<string, unknown> = {}) {
    const obj: Record<string, unknown> = {
      selectable: false, evented: false, _id: undefined,
      stroke: '', fill: '', strokeWidth: 1,
      left: 0, top: 0, width: 0, height: 0,
      x1: 0, y1: 0, x2: 10, y2: 10,
      // P022: methods used by the in-place polyline update
      _setPositionDimensions: vi.fn(),
      setCoords: vi.fn(),
      _set: vi.fn(),
      off: vi.fn(),
      on: vi.fn(),
      isDescendantOf: vi.fn().mockReturnValue(false),
      getRelativeCenterPoint: vi.fn().mockReturnValue({ x: 0, y: 0 }),
      isStrokeAccountedForInDimensions: vi.fn().mockReturnValue(false),
      getAngle: vi.fn().mockReturnValue(0),
      getTotalAngle: vi.fn().mockReturnValue(0),
      getViewportTransform: vi.fn().mockReturnValue([1, 0, 0, 1, 0, 0]),
      calcTransformMatrix: vi.fn().mockReturnValue([1, 0, 0, 1, 0, 0]),
      getObjects: vi.fn(() => []),
      removeAll: vi.fn(),
      add: vi.fn(),
      ...opts,
      set: vi.fn(function (this: Record<string, unknown>, key: string | Record<string, unknown>, val?: unknown) {
        if (typeof key === 'object') { Object.assign(this, key); } else { this[key] = val; }
        return this;
      }),
      get: vi.fn(function (this: Record<string, unknown>, key: string) {
        return this[key];
      }),
      getCenterPoint: vi.fn(function (this: Record<string, unknown>) {
        return { x: ((this.left as number) ?? 0) + ((this.width as number) ?? 0) / 2, y: ((this.top as number) ?? 0) + ((this.height as number) ?? 0) / 2 };
      }),
      containsPoint: vi.fn().mockReturnValue(false),
      enterEditing: vi.fn(),
      selectAll: vi.fn(),
      isType: vi.fn().mockReturnValue(false),
    };
    return obj;
  }

  const mockCanvasInstance = {
    fire: vi.fn(),
    on: vi.fn((event: string, handler: (e: unknown) => void) => {
      canvasEventHandlers[event] = handler;
    }),
    add: vi.fn(),
    remove: vi.fn(),
    getObjects: vi.fn().mockReturnValue([]),
    getActiveObject: vi.fn().mockReturnValue(null),
    getActiveObjects: vi.fn().mockReturnValue([]),
    discardActiveObject: vi.fn(),
    setActiveObject: vi.fn(),
    renderAll: vi.fn(),
    requestRenderAll: vi.fn(), // P022
    dispose: vi.fn(),
    getZoom: vi.fn().mockReturnValue(1),
    setZoom: vi.fn(),
    zoomToPoint: vi.fn(),
    setDimensions: vi.fn(), // Fabric v7: replaces setWidth/setHeight
    // Fabric v7: loadFromJSON is promise-based (no callback).
    loadFromJSON: vi.fn().mockResolvedValue(undefined),
    toJSON: vi.fn().mockReturnValue({ version: '5', objects: [] }),
    toObject: vi.fn().mockReturnValue({ version: '5', objects: [] }),
    isDrawingMode: false,
    selection: true,
    defaultCursor: 'default',
    viewportTransform: [1, 0, 0, 1, 0, 0] as number[],
    // Layer order methods
    bringObjectToFront: vi.fn(),
    bringObjectForward: vi.fn(),
    sendObjectBackwards: vi.fn(),
    sendObjectToBack: vi.fn(),
    // P096 – minimap
    getWidth: vi.fn().mockReturnValue(800),
    getHeight: vi.fn().mockReturnValue(600),
    relativePan: vi.fn(),
    setViewportTransform: vi.fn(),
    vptCoords: { tl: { x: 0, y: 0 }, br: { x: 800, y: 600 } },
  };

  return { mockCanvasInstance, canvasEventHandlers, makeFabricObject };
});

vi.mock('fabric', () => ({
  // Use regular functions (not arrow functions) so they can be called with `new`.
  // In fabric v7 all classes are named exports; there is no `fabric` namespace.
  Canvas: vi.fn(function FabricCanvas() { return mockCanvasInstance; }),
  Rect: vi.fn(function FabricRect(opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  Ellipse: vi.fn(function FabricEllipse(opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  Line: vi.fn(function FabricLine(coords: number[] | Record<string, unknown>, opts: Record<string, unknown> = {}) {
    // The real Fabric.js Line constructor takes ([x1,y1,x2,y2], opts). Extract
    // x1/y1/x2/y2 from the array so that buildArrowGroup reads the correct values.
    const extra = Array.isArray(coords)
      ? { x1: (coords as number[])[0] ?? 0, y1: (coords as number[])[1] ?? 0,
          x2: (coords as number[])[2] ?? 0, y2: (coords as number[])[3] ?? 0 }
      : coords;
    return makeFabricObject({ ...extra, ...(Array.isArray(coords) ? opts : {}) });
  }),
  Path: vi.fn(function FabricPath(_d: string, opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  Polyline: vi.fn(function FabricPolyline(_pts: unknown[], opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  IText: vi.fn(function FabricIText(_t: string, opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  Polygon: vi.fn(function FabricPolygon(_pts: unknown[], opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  Group: vi.fn(function FabricGroup(_items: unknown[], opts: Record<string, unknown>) { return makeFabricObject(opts); }),
  ActiveSelection: vi.fn(function FabricActiveSelection(_items: unknown[], opts: Record<string, unknown>) { return makeFabricObject({ ...opts, type: 'activeSelection' }); }),
  FabricObject: class FabricObject { static customProperties: string[] = []; },
  FabricImage: {
    fromURL: vi.fn(async (_url: string) => ({
      ...makeFabricObject(),
      setSrc: vi.fn().mockResolvedValue(undefined),
    })),
  },
  // Fabric v7: Point is used by zoomToPoint; provide a minimal implementation.
  Point: vi.fn(function MockPoint(this: { x: number; y: number; transform: (m: unknown) => { x: number; y: number } }, x: number, y: number) {
    this.x = x; this.y = y;
    this.transform = vi.fn(() => ({ x, y }));
  }),
  Pattern: vi.fn(function MockPattern() { return {}; }),
  Control: vi.fn(function MockControl(this: Record<string, unknown>, opts: Record<string, unknown> = {}) {
    Object.assign(this, opts);
  }),
  // P095 – util.enlivenObjects() turns plain object descriptors into live
  // Fabric object instances (used by instantiateTemplate()).
  util: {
    enlivenObjects: vi.fn(async (objects: Array<Record<string, unknown>>) =>
      objects.map((o) => makeFabricObject(o))),
  },
}));

import { Canvas, Rect, Ellipse, Line, Path, Polyline, IText, Polygon, Group, FabricObject, ActiveSelection, util } from 'fabric';
import { CanvasEngine } from './canvasEngine';
import { SnappingManager } from './snappingLogic';
import { nearestPointOnBounds } from './snapEngine';


// ─── Helpers ──────────────────────────────────────────────────────────────────

function setupDom() {
  document.body.innerHTML = `
    <div id="canvas-wrap" style="width:800px;height:600px"></div>
    <canvas id="c"></canvas>
    <div id="dirty" class="hide"></div>
    <div id="strokeDot"></div>
    <div id="fillDot"></div>
    <button id="tfillToggle">⊡</button>
    <button id="sz1" class="on"></button>
    <button id="sz3"></button>
    <button id="sz5"></button>
    <button id="tselect" class="tbtn"></button>
    <button id="tpen" class="tbtn"></button>
    <button id="trect" class="tbtn on"></button>
    <button id="tellipse" class="tbtn"></button>
    <button id="tline" class="tbtn"></button>
    <button id="tarrow" class="tbtn"></button>
    <button id="ttext" class="tbtn"></button>
    <button id="teraser" class="tbtn"></button>
    <button id="dash-solid" class="on"></button>
    <button id="dash-dashed"></button>
    <button id="dash-dotted"></button>
    <button id="br-sharp" class="on"></button>
    <button id="br-rounded"></button>
    <input id="opacitySlider" type="range" value="100" />
    <span id="opacityValue">100%</span>
    <button id="sloppy-architect" class="on"></button>
    <button id="sloppy-artist"></button>
    <button id="sloppy-cartoonist"></button>
    <button id="sloppy-doodle"></button>
    <button id="fp-filled" class="on"></button>
    <button id="fp-striped"></button>
    <button id="fp-crossed"></button>
    <button id="at-sharp" class="on"></button>
    <button id="at-curved"></button>
    <button id="at-elbow"></button>
    <button id="ahs-none"></button>
    <button id="ahs-open" class="on"></button>
    <button id="ahs-triangle"></button>
    <button id="ahs-triangleoutline"></button>
    <button id="ahe-none"></button>
    <button id="ahe-open" class="on"></button>
    <button id="ahe-triangle"></button>
    <button id="ahe-triangleoutline"></button>
    <input id="linkInput" type="url" />
    <div id="props-panel" class="hide">
      <div id="pp-color-section" class="pp-section"></div>
      <div id="pp-stroke-width-section" class="pp-section"></div>
      <div id="pp-stroke-dash-section" class="pp-section"></div>
      <div id="pp-fill-pattern-section" class="pp-section hide"></div>
      <div id="pp-border-radius-section" class="pp-section hide"></div>
      <div id="pp-sloppiness-section" class="pp-section hide"></div>
      <div id="pp-arrow-type-section" class="pp-section hide"></div>
      <div id="pp-arrow-heads-section" class="pp-section hide"></div>
      <div id="pp-opacity-section" class="pp-section"></div>
      <div id="pp-layer-section" class="pp-section hide"></div>
      <div id="pp-link-section" class="pp-section hide"></div>
    </div>
  `;
}

function makeEngine() {
  const onBroadcastDraw = vi.fn();
  const onBroadcastCursor = vi.fn();
  const engine = new CanvasEngine(onBroadcastDraw, onBroadcastCursor);
  return { engine, onBroadcastDraw, onBroadcastCursor };
}

/** Helper available to all describe blocks. */
function makeMouseEvent(type: string, init?: MouseEventInit) {
  return new MouseEvent(type, init);
}

function resetMocks() {
  // Clear call histories (NOT implementations) on fabric constructors
  [Canvas, Rect, Ellipse, Line, Path, Polyline, IText, Polygon, Group,
  ].forEach((f) => (f as unknown as ReturnType<typeof vi.fn>).mockClear());

  // Make requestAnimationFrame synchronous so tests that fire object:moving
  // can assert on connector-follow results without needing async flushing.
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 0; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());

  // Clear and restore mockCanvasInstance method state
  mockCanvasInstance.add.mockClear();
  mockCanvasInstance.remove.mockClear();
  mockCanvasInstance.setActiveObject.mockClear();
  mockCanvasInstance.renderAll.mockClear();
  mockCanvasInstance.requestRenderAll.mockClear(); // P022
  mockCanvasInstance.dispose.mockClear();
  mockCanvasInstance.setZoom.mockClear();
  mockCanvasInstance.zoomToPoint.mockClear();
  mockCanvasInstance.setDimensions.mockClear();
  mockCanvasInstance.bringObjectToFront.mockClear();
  mockCanvasInstance.bringObjectForward.mockClear();
  mockCanvasInstance.sendObjectBackwards.mockClear();
  mockCanvasInstance.sendObjectToBack.mockClear();

  mockCanvasInstance.on.mockClear();
  mockCanvasInstance.on.mockImplementation((event: string, handler: (e: unknown) => void) => {
    canvasEventHandlers[event] = handler;
  });
  mockCanvasInstance.getObjects.mockReset();
  mockCanvasInstance.getObjects.mockReturnValue([]);
  mockCanvasInstance.getActiveObject.mockReset();
  mockCanvasInstance.getActiveObject.mockReturnValue(null);
  mockCanvasInstance.getActiveObjects.mockReset();
  mockCanvasInstance.getActiveObjects.mockReturnValue([]);
  mockCanvasInstance.discardActiveObject.mockClear();
  mockCanvasInstance.getZoom.mockReset();
  mockCanvasInstance.getZoom.mockReturnValue(1);
  mockCanvasInstance.toJSON.mockReset();
  mockCanvasInstance.toJSON.mockReturnValue({ version: '5', objects: [] });
  mockCanvasInstance.toObject.mockReset();
  mockCanvasInstance.toObject.mockReturnValue({ version: '5', objects: [] });
  mockCanvasInstance.loadFromJSON.mockReset();
  // Fabric v7: loadFromJSON is promise-based.
  mockCanvasInstance.loadFromJSON.mockResolvedValue(undefined);

  mockCanvasInstance.isDrawingMode = false;
  mockCanvasInstance.selection = true;
  mockCanvasInstance.defaultCursor = 'default';
  mockCanvasInstance.viewportTransform = [1, 0, 0, 1, 0, 0];
  mockCanvasInstance.relativePan.mockClear();
  mockCanvasInstance.setViewportTransform.mockClear();
  mockCanvasInstance.getWidth.mockReturnValue(800);
  mockCanvasInstance.getHeight.mockReturnValue(600);
  mockCanvasInstance.vptCoords = { tl: { x: 0, y: 0 }, br: { x: 800, y: 600 } };

  Object.keys(canvasEventHandlers).forEach((k) => delete canvasEventHandlers[k]);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('CanvasEngine – lifecycle', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('init() creates a Fabric Canvas and registers event handlers', async () => {
    const { engine } = makeEngine();
    engine.init();
    expect(Canvas).toHaveBeenCalled();
    expect(mockCanvasInstance.on).toHaveBeenCalledWith('mouse:down', expect.any(Function));
    expect(mockCanvasInstance.on).toHaveBeenCalledWith('mouse:move', expect.any(Function));
    expect(mockCanvasInstance.on).toHaveBeenCalledWith('mouse:up', expect.any(Function));
  });

  it('init() does nothing when canvas-wrap is absent', async () => {
    document.body.innerHTML = '';
    const { engine } = makeEngine();
    (Canvas as unknown as ReturnType<typeof vi.fn>).mockClear();
    engine.init();
    expect(Canvas).not.toHaveBeenCalled();
  });

  it('destroy() calls canvas.dispose() and removes window listeners', () => {
    const { engine } = makeEngine();
    engine.init();
    const removeEventListener = vi.spyOn(window, 'removeEventListener');
    engine.destroy();
    expect(mockCanvasInstance.dispose).toHaveBeenCalled();
    expect(removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
    expect(engine.canvas).toBeNull();
  });

  it('destroy() is safe to call multiple times', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.destroy();
    expect(() => engine.destroy()).not.toThrow();
  });
});

describe('CanvasEngine – dirty state', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('markDirty() sets isDirty and removes "hide" class from #dirty', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.markDirty();
    expect(engine.isDirty).toBe(true);
    expect(document.getElementById('dirty')!.classList.contains('hide')).toBe(false);
  });

  it('clearDirty() resets isDirty and adds "hide" class back', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.markDirty();
    engine.clearDirty();
    expect(engine.isDirty).toBe(false);
    expect(document.getElementById('dirty')!.classList.contains('hide')).toBe(true);
  });

  it('onFirstDirty is called once when canvas first becomes dirty', () => {
    const { engine } = makeEngine();
    engine.init();
    const onFirstDirty = vi.fn();
    engine.onFirstDirty = onFirstDirty;
    engine.markDirty();
    expect(onFirstDirty).toHaveBeenCalledOnce();
    // Calling markDirty again should NOT fire the callback a second time
    engine.markDirty();
    expect(onFirstDirty).toHaveBeenCalledOnce();
  });

  it('onFirstDirty fires again after clearDirty() resets the dirty flag', () => {
    const { engine } = makeEngine();
    engine.init();
    const onFirstDirty = vi.fn();
    engine.onFirstDirty = onFirstDirty;
    engine.markDirty();
    engine.clearDirty();
    engine.markDirty();
    expect(onFirstDirty).toHaveBeenCalledTimes(2);
  });

  it('onFirstDirty is not called when the callback is not set', () => {
    const { engine } = makeEngine();
    engine.init();
    // No onFirstDirty set – should not throw
    expect(() => engine.markDirty()).not.toThrow();
  });
});

describe('CanvasEngine – serialisation', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('getCanvasData() returns a JSON string', () => {
    const { engine } = makeEngine();
    engine.init();
    const data = engine.getCanvasData();
    expect(() => JSON.parse(data)).not.toThrow();
  });

  it('getCanvasData() calls canvas.toObject (not toJSON) to include custom properties', () => {
    // Regression: canvas.toJSON() in Fabric.js v7 ignores propertiesToInclude,
    // so _id was never written to committed JSON → merge engine saw empty maps
    // → every merge produced an empty canvas.
    const { engine } = makeEngine();
    engine.init();
    engine.getCanvasData();
    expect(mockCanvasInstance.toObject).toHaveBeenCalledWith([
      '_isArrow', '_id', '_link', '_fillPattern', '_fillColor',
      '_arrowHeadStart', '_arrowHeadEnd', '_arrowType',
      '_sloppiness', '_origGeom',
      '_attachedFrom', '_attachedTo',
      '_attachedFromAnchorX', '_attachedFromAnchorY', '_attachedToAnchorX', '_attachedToAnchorY',
      '_x1', '_y1', '_x2', '_y2',
      '_isMermaid', '_mermaidCode',
    ]);
    expect(mockCanvasInstance.toJSON).not.toHaveBeenCalled();
  });

  it('init() registers _id and _isArrow in FabricObject.customProperties', () => {
    // Regression: FabricObject.customProperties is the Fabric v7 mechanism that
    // causes toJSON() to include custom fields even when called without args.
    const { engine } = makeEngine();
    (FabricObject as unknown as { customProperties: string[] }).customProperties = [];
    engine.init();
    expect((FabricObject as unknown as { customProperties: string[] }).customProperties).toContain('_id');
    expect((FabricObject as unknown as { customProperties: string[] }).customProperties).toContain('_isArrow');
  });

  it('loadCanvasData() calls canvas.loadFromJSON', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.loadCanvasData(JSON.stringify({ version: '5', objects: [] }));
    expect(mockCanvasInstance.loadFromJSON).toHaveBeenCalled();
  });
});

describe('CanvasEngine – tool selection', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setTool("select") enables canvas.selection', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('select');
    expect(engine.currentTool).toBe('select');
    expect(mockCanvasInstance.selection).toBe(true);
  });

  it('setTool("pen") disables canvas.selection', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('pen');
    expect(engine.currentTool).toBe('pen');
    expect(mockCanvasInstance.selection).toBe(false);
  });

  it('setTool("eraser") sets crosshair cursor', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('eraser');
    expect(mockCanvasInstance.defaultCursor).toBe('crosshair');
  });

  it('setTool marks the correct toolbar button as active', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('pen');
    expect(document.getElementById('tpen')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('trect')!.classList.contains('on')).toBe(false);
  });
});

describe('CanvasEngine – style controls', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('updateStrokeColor() updates strokeColor and #strokeDot background', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.updateStrokeColor('#ff0000');
    expect(engine.strokeColor).toBe('#ff0000');
    // jsdom normalises hex colours to rgb() in element.style
    expect(document.getElementById('strokeDot')!.style.background).toMatch(/255.*0.*0/);
  });

  it('updateStrokeColor() applies color to the active canvas object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.updateStrokeColor('#00ff00');
    expect(activeObj.set).toHaveBeenCalledWith('stroke', '#00ff00');
  });

  it('updateFillColor() updates fillColor and #fillDot background', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.updateFillColor('#0000ff');
    expect(engine.fillColor).toBe('#0000ff');
    // jsdom normalises hex colours to rgb() in element.style
    expect(document.getElementById('fillDot')!.style.background).toMatch(/0.*0.*255/);
  });

  it('updateFillColor() applies fill to the active canvas object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.updateFillColor('#purple');
    expect(activeObj.set).toHaveBeenCalledWith('fill', '#purple');
  });

  it('toggleFill() toggles fillEnabled and updates button text', () => {
    const { engine } = makeEngine();
    engine.init();
    expect(engine.fillEnabled).toBe(false);
    engine.toggleFill();
    expect(engine.fillEnabled).toBe(true);
    expect(document.getElementById('tfillToggle')!.textContent).toBe('⊠');
    engine.toggleFill();
    expect(engine.fillEnabled).toBe(false);
    expect(document.getElementById('tfillToggle')!.textContent).toBe('⊡');
  });

  it('setStrokeWidth(1.5) activates #sz1', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeWidth(1.5);
    expect(document.getElementById('sz1')!.classList.contains('on')).toBe(true);
  });

  it('setStrokeWidth(3) activates #sz3', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeWidth(3);
    expect(engine.strokeWidth).toBe(3);
    expect(document.getElementById('sz3')!.classList.contains('on')).toBe(true);
  });

  it('setStrokeWidth(5) activates #sz5', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeWidth(5);
    expect(document.getElementById('sz5')!.classList.contains('on')).toBe(true);
  });
});

describe('CanvasEngine – zoom controls', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('zoomIn() multiplies current zoom by 1.2', () => {
    mockCanvasInstance.getZoom.mockReturnValue(1);
    const { engine } = makeEngine();
    engine.init();
    engine.zoomIn();
    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalledWith(expect.objectContaining({ x: 400, y: 300 }), 1.2);
  });

  it('zoomOut() divides current zoom by 1.2', () => {
    mockCanvasInstance.getZoom.mockReturnValue(1);
    const { engine } = makeEngine();
    engine.init();
    engine.zoomOut();
    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalledWith(expect.objectContaining({ x: 400, y: 300 }), 1 / 1.2);
  });

  it('zoomToFit() moves the viewport to the drawing', () => {
    const { engine } = makeEngine();
    engine.init();
    const far = { getBoundingRect: () => ({ left: 5000, top: 3000, width: 100, height: 100 }) };
    mockCanvasInstance.getObjects.mockReturnValueOnce([far]);
    engine.zoomToFit();
    expect(mockCanvasInstance.setViewportTransform).toHaveBeenCalledWith([1, 0, 0, 1, 400 - 5050, 300 - 3050]);
  });

  it('zoomToFit() goes back to 100 % on an empty canvas', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.zoomToFit();
    expect(mockCanvasInstance.setZoom).toHaveBeenCalledWith(1);
  });

  it('resetZoom() sets zoom=1 and resets viewportTransform', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.resetZoom();
    expect(mockCanvasInstance.setZoom).toHaveBeenCalledWith(1);
    expect(mockCanvasInstance.viewportTransform).toEqual([1, 0, 0, 1, 0, 0]);
    // P022: resetZoom uses requestRenderAll (batched) instead of renderAll
    expect(mockCanvasInstance.requestRenderAll).toHaveBeenCalled();
  });
});

describe('CanvasEngine – keyboard shortcuts', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  function pressKey(engine: CanvasEngine, key: string, extra: Record<string, unknown> = {}) {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, ...extra });
    // onKey reads e.target.tagName — provide document.body so it doesn't crash
    Object.defineProperty(e, 'target', { value: document.body, configurable: true });
    (engine as unknown as { onKey: (e: KeyboardEvent) => void }).onKey(e);
  }

  it('s → select', () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 's'); expect(engine.currentTool).toBe('select'); });
  it('p → pen',    () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 'p'); expect(engine.currentTool).toBe('pen'); });
  it('r → rect',   () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 'r'); expect(engine.currentTool).toBe('rect'); });
  it('e → ellipse',() => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 'e'); expect(engine.currentTool).toBe('ellipse'); });
  it('l → line',   () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 'l'); expect(engine.currentTool).toBe('line'); });
  it('a → arrow',  () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 'a'); expect(engine.currentTool).toBe('arrow'); });
  it('t → text',   () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 't'); expect(engine.currentTool).toBe('text'); });
  it('x → eraser', () => { const { engine } = makeEngine(); engine.init(); pressKey(engine, 'x'); expect(engine.currentTool).toBe('eraser'); });

  it('+ → zoomIn', () => {
    const { engine } = makeEngine();
    engine.init();
    pressKey(engine, '+');
    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
  });

  it('= → zoomIn (numpad)', () => {
    const { engine } = makeEngine();
    engine.init();
    pressKey(engine, '=');
    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
  });

  it('- → zoomOut', () => {
    const { engine } = makeEngine();
    engine.init();
    pressKey(engine, '-');
    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
  });

  it('Shift+1 → zoomToFit, whatever character the keyboard layout has there', () => {
    const { engine } = makeEngine();
    engine.init();
    const zoomToFit = vi.spyOn(engine, 'zoomToFit');
    pressKey(engine, '!', { code: 'Digit1', shiftKey: true });
    pressKey(engine, '1', { code: 'Digit1' });
    expect(zoomToFit).toHaveBeenCalledTimes(1);
  });

  it('0 → resetZoom', () => {
    const { engine } = makeEngine();
    engine.init();
    pressKey(engine, '0');
    expect(mockCanvasInstance.setZoom).toHaveBeenCalledWith(1);
  });

  it('Delete removes active object and broadcasts', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObjects.mockReturnValue([activeObj]);
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    pressKey(engine, 'Delete');
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(activeObj);
    expect(mockCanvasInstance.discardActiveObject).toHaveBeenCalled();
    expect(onBroadcastDraw).toHaveBeenCalled();
  });

  it('Backspace removes active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObjects.mockReturnValue([activeObj]);
    const { engine } = makeEngine();
    engine.init();
    pressKey(engine, 'Backspace');
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(activeObj);
    expect(mockCanvasInstance.discardActiveObject).toHaveBeenCalled();
  });

  it('Backspace removes all objects in a multi-selection', () => {
    const obj1 = makeFabricObject();
    const obj2 = makeFabricObject();
    const obj3 = makeFabricObject();
    mockCanvasInstance.getActiveObjects.mockReturnValue([obj1, obj2, obj3]);
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    pressKey(engine, 'Backspace');
    expect(mockCanvasInstance.remove).toHaveBeenCalledTimes(1);
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(obj1, obj2, obj3);
    expect(mockCanvasInstance.discardActiveObject).toHaveBeenCalled();
    expect(onBroadcastDraw).toHaveBeenCalled();
  });

  it('leaves shortcuts of the browser alone', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('pen');
    for (const key of ['r', 's', 't', '0', '+', 'n']) pressKey(engine, key, { ctrlKey: true });
    expect(engine.currentTool).toBe('pen');
    expect(mockCanvasInstance.setZoom).not.toHaveBeenCalled();
  });

  it('Ctrl+D duplicates the selection beside the original', async () => {
    const rect = makeFabricObject({ _id: 'r1' });
    rect.toObject = vi.fn().mockReturnValue({ type: 'rect', _id: 'r1', left: 1, top: 2 });
    mockCanvasInstance.getActiveObjects.mockReturnValue([rect]);
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    pressKey(engine, 'd', { ctrlKey: true });
    await vi.waitFor(() => expect(onBroadcastDraw).toHaveBeenCalledWith(true));
    expect(util.enlivenObjects).toHaveBeenLastCalledWith([
      { type: 'rect', left: 25, top: 26, _id: expect.stringMatching(/^obj_/) },
    ]);
    expect(engine.currentTool).toBe('select');
  });

  it('Ctrl+A selects everything that can be selected', () => {
    const [first, second, locked] = [true, true, false].map((selectable) => makeFabricObject({ selectable }));
    mockCanvasInstance.getObjects.mockReturnValue([first, locked]);
    const { engine } = makeEngine();
    engine.init();
    pressKey(engine, 'a', { metaKey: true });
    expect(mockCanvasInstance.setActiveObject).toHaveBeenLastCalledWith(first);

    mockCanvasInstance.getObjects.mockReturnValue([first, second, locked]);
    pressKey(engine, 'a', { ctrlKey: true });
    expect(ActiveSelection).toHaveBeenLastCalledWith([first, second], expect.anything());
  });

  it('lets a viewer zoom, but not edit', () => {
    mockCanvasInstance.getActiveObjects.mockReturnValue([makeFabricObject()]);
    const { engine } = makeEngine();
    engine.init();
    document.body.classList.add('role-viewer');
    try {
      const tool = engine.currentTool;
      pressKey(engine, 'r');
      pressKey(engine, 'Delete');
      expect(engine.currentTool).toBe(tool);
      expect(mockCanvasInstance.remove).not.toHaveBeenCalled();
      pressKey(engine, '+');
      expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
    } finally {
      document.body.classList.remove('role-viewer');
    }
  });

  it('ignores keystrokes in INPUT elements', () => {
    const { engine } = makeEngine();
    engine.init();
    const input = document.createElement('input');
    document.body.appendChild(input);
    const e = new KeyboardEvent('keydown', { key: 'p', bubbles: true });
    Object.defineProperty(e, 'target', { value: input });
    (engine as unknown as { onKey: (e: KeyboardEvent) => void }).onKey(e);
    expect(engine.currentTool).not.toBe('pen');
  });

  it('ignores keystrokes in TEXTAREA elements', () => {
    const { engine } = makeEngine();
    engine.init();
    const ta = document.createElement('textarea');
    document.body.appendChild(ta);
    const e = new KeyboardEvent('keydown', { key: 'p', bubbles: true });
    Object.defineProperty(e, 'target', { value: ta });
    (engine as unknown as { onKey: (e: KeyboardEvent) => void }).onKey(e);
    expect(engine.currentTool).not.toBe('pen');
  });
});

describe('CanvasEngine – mouse events', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  // Fabric v7: events include scenePoint (replaces canvas.getPointer(e.e))
  const defaultScenePoint = { x: 10, y: 20 };

  function fireMouseDown(tool: string, engine: CanvasEngine, scenePoint = defaultScenePoint) {
    engine.setTool(tool);
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint });
  }

  it('mouse:down with "select" does not add any object', () => {
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('select', engine);
    expect(mockCanvasInstance.add).not.toHaveBeenCalled();
  });

  it('mouse:down with "rect" creates a Rect', async () => {
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('rect', engine);
    expect(Rect).toHaveBeenCalled();
    expect(mockCanvasInstance.add).toHaveBeenCalled();
  });

  it('mouse:down with "ellipse" creates an Ellipse', async () => {
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('ellipse', engine);
    expect(Ellipse).toHaveBeenCalled();
  });

  it('mouse:down with "line" creates a Line', async () => {
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('line', engine);
    expect(Line).toHaveBeenCalled();
  });

  it('mouse:down with "arrow" creates a Line (arrow variant)', async () => {
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('arrow', engine);
    expect(Line).toHaveBeenCalled();
  });

  it('mouse:down with "text" creates IText and enters editing', async () => {
    (IText as unknown as ReturnType<typeof vi.fn>).mockClear();
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('text', engine);
    expect(IText).toHaveBeenCalled();
    const iTextInst = (IText as unknown as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
    expect(iTextInst?.enterEditing).toHaveBeenCalled();
  });

  it('mouse:down with "pen" starts path drawing (uses Polyline for in-progress stroke)', async () => {
    (Polyline as unknown as ReturnType<typeof vi.fn>).mockClear();
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('pen', engine);
    // P022: pen mousedown now creates a Polyline (updated in-place) instead of a Path
    expect(Polyline).toHaveBeenCalled();
  });

  it('mouse:move broadcasts cursor position', () => {
    const { engine, onBroadcastCursor } = makeEngine();
    engine.init();
    canvasEventHandlers['mouse:move']?.({ e: makeMouseEvent('mousemove'), scenePoint: defaultScenePoint });
    expect(onBroadcastCursor).toHaveBeenCalled();
  });

  it('mouse:move with "eraser" removes objects at pointer', () => {
    const obj = makeFabricObject();
    (obj.containsPoint as unknown as ReturnType<typeof vi.fn>).mockReturnValue(true);
    mockCanvasInstance.getObjects.mockReturnValue([obj]);
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('eraser');
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: defaultScenePoint });
    canvasEventHandlers['mouse:move']?.({ e: makeMouseEvent('mousemove'), scenePoint: defaultScenePoint });
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(obj);
  });

  it('mouse:move with "pen" updates the polyline in-place (no new Path created)', async () => {
    (Path as unknown as ReturnType<typeof vi.fn>).mockClear();
    (Polyline as unknown as ReturnType<typeof vi.fn>).mockClear();
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('pen', engine);
    expect(Polyline).toHaveBeenCalledTimes(1); // one polyline created on mousedown
    canvasEventHandlers['mouse:move']?.({ e: makeMouseEvent('mousemove'), scenePoint: defaultScenePoint });
    // P022: no new Path or Polyline created on mousemove – update is in-place
    expect(Path).not.toHaveBeenCalled();
    expect(Polyline).toHaveBeenCalledTimes(1); // still only 1
    // The canvas should request a re-render
    expect(mockCanvasInstance.requestRenderAll).toHaveBeenCalled();
  });

  it('mouse:up finalises a shape that was dragged far enough', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    fireMouseDown('rect', engine, { x: 10, y: 20 });
    // mouseup at a different position (far enough to create a non-zero shape)
    canvasEventHandlers['mouse:up']?.({ e: makeMouseEvent('mouseup'), scenePoint: { x: 100, y: 120 } });
    expect(onBroadcastDraw).toHaveBeenCalled();
  });

  it('mouse:up removes a zero-size shape (accidental click)', () => {
    const { engine } = makeEngine();
    engine.init();
    // mousedown and mouseup at same position
    fireMouseDown('rect', engine, defaultScenePoint);
    canvasEventHandlers['mouse:up']?.({ e: makeMouseEvent('mouseup'), scenePoint: defaultScenePoint });
    expect(mockCanvasInstance.remove).toHaveBeenCalled();
  });

  it('mouse:up keeps canvas.selection=false for non-select drawing tools', () => {
    // After completing a drawing gesture canvas.selection must stay false so that
    // subsequent strokes with the same drawing tool do not trigger Fabric's
    // rubber-band selection, which would conflict with shape creation.
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('rect', engine, { x: 10, y: 20 });
    canvasEventHandlers['mouse:up']?.({ e: makeMouseEvent('mouseup'), scenePoint: { x: 100, y: 120 } });
    expect(mockCanvasInstance.selection).toBe(false);
  });

  it('mouse:up restores canvas.selection=true when tool is "select"', () => {
    // If somehow a mousedown/up cycle runs while the select tool is active
    // (e.g. after switching tools mid-gesture), selection mode should stay on.
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('select');
    // Manually force isDrawing so mouse:up is not a no-op
    (engine as unknown as { isDrawing: boolean }).isDrawing = true;
    canvasEventHandlers['mouse:up']?.({ e: makeMouseEvent('mouseup'), scenePoint: defaultScenePoint });
    expect(mockCanvasInstance.selection).toBe(true);
  });

  it('mouse:up finalises a pen stroke (converts polyline to permanent Path)', () => {
    (Path as unknown as ReturnType<typeof vi.fn>).mockClear();
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    fireMouseDown('pen', engine);
    canvasEventHandlers['mouse:move']?.({ e: makeMouseEvent('mousemove'), scenePoint: { x: 50, y: 60 } });
    canvasEventHandlers['mouse:up']?.({ e: makeMouseEvent('mouseup'), scenePoint: { x: 50, y: 60 } });
    // P022: mouseup creates one permanent Path from accumulated points
    expect(Path).toHaveBeenCalledTimes(1);
    expect(onBroadcastDraw).toHaveBeenCalled();
  });

  it('mouse:up keeps canvas.selection=false after pen stroke (non-select tool)', () => {
    const { engine } = makeEngine();
    engine.init();
    fireMouseDown('pen', engine);
    canvasEventHandlers['mouse:move']?.({ e: makeMouseEvent('mousemove'), scenePoint: { x: 50, y: 60 } });
    canvasEventHandlers['mouse:up']?.({ e: makeMouseEvent('mouseup'), scenePoint: { x: 50, y: 60 } });
    expect(mockCanvasInstance.selection).toBe(false);
  });

  it('mouse:down on an existing object with a drawing tool does NOT create a new shape', () => {
    // Regression: when a drawing tool was active and the user clicked on an
    // existing object (to move/resize it), a new shape was incorrectly created.
    // The fix: if e.target is set (and tool !== eraser), onMouseDown returns early.
    const existingObj = makeFabricObject();
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    (Rect as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.add.mockClear();
    const e = engine as unknown as { undoStack: string[]; redoStack: string[] };
    const stackLengthBefore = e.undoStack.length;
    // Fire mouse:down with a target (clicking on existing object)
    canvasEventHandlers['mouse:down']?.({
      e: makeMouseEvent('mousedown'),
      scenePoint: defaultScenePoint,
      target: existingObj,
    });
    expect(Rect).not.toHaveBeenCalled();
    expect(mockCanvasInstance.add).not.toHaveBeenCalled();
    // pushHistory() must also be skipped so the undo stack is not polluted
    expect(e.undoStack.length).toBe(stackLengthBefore);
  });

  it('mouse:down on an existing object with "eraser" tool STILL sets isDrawing (eraser acts on objects)', () => {
    // The eraser must NOT be affected by the e.target guard — its whole purpose
    // is to act on existing objects.
    const existingObj = makeFabricObject();
    (existingObj.containsPoint as unknown as ReturnType<typeof vi.fn>).mockReturnValue(true);
    mockCanvasInstance.getObjects.mockReturnValue([existingObj]);
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('eraser');
    // mousedown over an existing object
    canvasEventHandlers['mouse:down']?.({
      e: makeMouseEvent('mousedown'),
      scenePoint: defaultScenePoint,
      target: existingObj,
    });
    // mousemove should erase the object because isDrawing was set
    canvasEventHandlers['mouse:move']?.({ e: makeMouseEvent('mousemove'), scenePoint: defaultScenePoint });
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(existingObj);
  });

  it('mouse:wheel zooms the canvas', () => {
    const { engine } = makeEngine();
    engine.init();
    const wheelEvent = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
    canvasEventHandlers['mouse:wheel']?.({ e: wheelEvent, scenePoint: defaultScenePoint });
    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
  });

  it('object:modified marks dirty and broadcasts immediately', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    canvasEventHandlers['object:modified']?.({});
    expect(engine.isDirty).toBe(true);
    expect(onBroadcastDraw).toHaveBeenCalledWith(true);
  });
});

describe('CanvasEngine – undo/redo (P037)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('undo() with empty stack is a no-op (no crash)', () => {
    const { engine } = makeEngine();
    engine.init();
    expect(() => engine.undo()).not.toThrow();
  });

  it('redo() with empty stack is a no-op (no crash)', () => {
    const { engine } = makeEngine();
    engine.init();
    expect(() => engine.redo()).not.toThrow();
  });

  it('pushHistory via mousedown pushes to undoStack and clears redoStack', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    // mousedown calls pushHistory internally
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    // Access undoStack via type assertion to test private state
    const e = engine as unknown as { undoStack: string[]; redoStack: string[] };
    expect(e.undoStack.length).toBe(1);
    expect(e.redoStack.length).toBe(0);
  });

  it('undo() pops from undoStack and pushes current state to redoStack', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    // Push a history entry
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    const e = engine as unknown as { undoStack: string[]; redoStack: string[] };
    expect(e.undoStack.length).toBe(1);
    engine.undo();
    expect(e.undoStack.length).toBe(0);
    expect(e.redoStack.length).toBe(1);
    expect(mockCanvasInstance.loadFromJSON).toHaveBeenCalled();
  });

  it('redo() pops from redoStack and pushes current state to undoStack', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    const e = engine as unknown as { undoStack: string[]; redoStack: string[] };
    engine.undo();
    expect(e.redoStack.length).toBe(1);
    mockCanvasInstance.loadFromJSON.mockClear();
    engine.redo();
    expect(e.redoStack.length).toBe(0);
    expect(e.undoStack.length).toBe(1);
    expect(mockCanvasInstance.loadFromJSON).toHaveBeenCalled();
  });

  it('undo() calls postLoadApplyEndpointControls after loadFromJSON', async () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    const e = engine as unknown as {
      undoStack: string[];
      postLoadApplyEndpointControls: ReturnType<typeof vi.fn>;
    };
    expect(e.undoStack.length).toBe(1);

    const arrowGrp = makeFabricObject({ _id: 'undo-arrow', _isArrow: true, _x1: 0, _y1: 0, _x2: 100, _y2: 100 });
    arrowGrp.getObjects = vi.fn(() => []);
    mockCanvasInstance.getObjects.mockReturnValue([arrowGrp]);

    engine.undo();
    // Wait for the resolved loadFromJSON promise to run the .then() callback.
    await Promise.resolve();

    // The arrow must have endpoint controls applied after undo.
    expect(arrowGrp.hasBorders).toBe(false);
    expect((arrowGrp.controls as Record<string, unknown> | undefined)?.ep1).toBeDefined();
  });

  it('redo() calls postLoadApplyEndpointControls after loadFromJSON', async () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    engine.undo();
    // Wait for undo's .then() to flush
    await Promise.resolve();

    const arrowGrp = makeFabricObject({ _id: 'redo-arrow', _isArrow: true, _x1: 0, _y1: 0, _x2: 100, _y2: 100 });
    arrowGrp.getObjects = vi.fn(() => []);
    mockCanvasInstance.getObjects.mockReturnValue([arrowGrp]);

    engine.redo();
    await Promise.resolve();

    expect(arrowGrp.hasBorders).toBe(false);
    expect((arrowGrp.controls as Record<string, unknown> | undefined)?.ep1).toBeDefined();
  });

  it('new action after undo clears redoStack', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    engine.undo();
    const e = engine as unknown as { undoStack: string[]; redoStack: string[] };
    expect(e.redoStack.length).toBe(1);
    // Another mousedown clears redo
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 20, y: 20 } });
    expect(e.redoStack.length).toBe(0);
  });

  it('stack eviction: after MAX_HISTORY+1 pushes stack length stays at MAX_HISTORY', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    const e = engine as unknown as { undoStack: string[]; redoStack: string[]; MAX_HISTORY: number };
    const limit = e.MAX_HISTORY;
    for (let i = 0; i < limit + 5; i++) {
      canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: i, y: i } });
    }
    expect(e.undoStack.length).toBeLessThanOrEqual(limit);
  });

  it('loadCanvasData clears both stacks', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    canvasEventHandlers['mouse:down']?.({ e: makeMouseEvent('mousedown'), scenePoint: { x: 10, y: 10 } });
    const e = engine as unknown as { undoStack: string[]; redoStack: string[] };
    expect(e.undoStack.length).toBeGreaterThan(0);
    engine.loadCanvasData(JSON.stringify({ version: '5', objects: [] }));
    expect(e.undoStack.length).toBe(0);
    expect(e.redoStack.length).toBe(0);
  });
});

// ─── Helpers for touch event simulation ───────────────────────────────────────

/** Create a minimal Touch-like object accepted by our handler. */
function makeTouch(clientX: number, clientY: number): Touch {
  return { clientX, clientY, identifier: Math.random(), target: document.body } as unknown as Touch;
}

/** Build a synthetic TouchEvent with the given touches list. */
function makeTouchEvent(type: string, touches: Touch[], opts: EventInit = {}): TouchEvent {
  // jsdom doesn't support TouchEvent in all versions; use a plain Event cast when needed.
  try {
    return new TouchEvent(type, { touches, changedTouches: touches, ...opts });
  } catch {
    const ev = new Event(type, { cancelable: true, ...opts }) as unknown as TouchEvent;
    Object.defineProperty(ev, 'touches', { value: touches });
    Object.defineProperty(ev, 'changedTouches', { value: touches });
    return ev;
  }
}

// ─── Pinch-to-zoom tests (P085) ───────────────────────────────────────────────

describe('CanvasEngine – pinch-to-zoom (P085)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  // ── Listener registration ──────────────────────────────────────────────────

  it('init() registers touchstart and touchmove listeners on canvas-wrap', () => {
    const wrap = document.getElementById('canvas-wrap')!;
    const addSpy = vi.spyOn(wrap, 'addEventListener');
    const { engine } = makeEngine();
    engine.init();
    expect(addSpy).toHaveBeenCalledWith('touchstart', expect.any(Function), { passive: false });
    expect(addSpy).toHaveBeenCalledWith('touchmove', expect.any(Function), { passive: false });
  });

  it('destroy() removes touchstart and touchmove listeners from canvas-wrap', () => {
    const wrap = document.getElementById('canvas-wrap')!;
    const removeSpy = vi.spyOn(wrap, 'removeEventListener');
    const { engine } = makeEngine();
    engine.init();
    engine.destroy();
    expect(removeSpy).toHaveBeenCalledWith('touchstart', expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith('touchmove', expect.any(Function));
  });

  // ── Gesture math ───────────────────────────────────────────────────────────

  it('two-finger pinch out doubles zoom when finger distance doubles', () => {
    const { engine } = makeEngine();
    engine.init();
    mockCanvasInstance.getZoom.mockReturnValue(1);

    const wrap = document.getElementById('canvas-wrap')!;
    // Fingers start 100 px apart.
    const startTouches = [makeTouch(0, 0), makeTouch(100, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', startTouches));

    // Fingers move to 200 px apart → scale = 2 → zoom = 1 * 2 = 2.
    const moveTouches = [makeTouch(0, 0), makeTouch(200, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
    const [, zoomArg] = mockCanvasInstance.zoomToPoint.mock.calls[0] as [unknown, number];
    expect(zoomArg).toBeCloseTo(2, 5);
  });

  it('two-finger pinch in halves zoom when finger distance halves', () => {
    const { engine } = makeEngine();
    engine.init();
    mockCanvasInstance.getZoom.mockReturnValue(2);

    const wrap = document.getElementById('canvas-wrap')!;
    const startTouches = [makeTouch(0, 0), makeTouch(200, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', startTouches));

    // Fingers move to 100 px apart → scale = 0.5 → zoom = 2 * 0.5 = 1.
    const moveTouches = [makeTouch(0, 0), makeTouch(100, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
    const [, zoomArg] = mockCanvasInstance.zoomToPoint.mock.calls[0] as [unknown, number];
    expect(zoomArg).toBeCloseTo(1, 5);
  });

  it('zoom is clamped to 0.1 at the minimum', () => {
    const { engine } = makeEngine();
    engine.init();
    mockCanvasInstance.getZoom.mockReturnValue(0.11);

    const wrap = document.getElementById('canvas-wrap')!;
    // Start 200 px apart.
    const startTouches = [makeTouch(0, 0), makeTouch(200, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', startTouches));

    // Move to near-zero distance → scale ≈ 0 → raw zoom < 0.1 → clamped to 0.1.
    const moveTouches = [makeTouch(0, 0), makeTouch(11, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
    const [, zoomArg] = mockCanvasInstance.zoomToPoint.mock.calls[0] as [unknown, number];
    expect(zoomArg).toBeGreaterThanOrEqual(0.1);
  });

  it('zoom is clamped to 10 at the maximum', () => {
    const { engine } = makeEngine();
    engine.init();
    mockCanvasInstance.getZoom.mockReturnValue(9.5);

    const wrap = document.getElementById('canvas-wrap')!;
    // Start 10 px apart.
    const startTouches = [makeTouch(0, 0), makeTouch(10, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', startTouches));

    // Move to 1000 px apart → scale = 100 → raw zoom = 950 → clamped to 10.
    const moveTouches = [makeTouch(0, 0), makeTouch(1000, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
    const [, zoomArg] = mockCanvasInstance.zoomToPoint.mock.calls[0] as [unknown, number];
    expect(zoomArg).toBeLessThanOrEqual(10);
  });

  // ── Edge cases ─────────────────────────────────────────────────────────────

  it('touchstart with fingers < 10 px apart does NOT initiate pinch (prevents div-by-zero)', () => {
    const { engine } = makeEngine();
    engine.init();

    const wrap = document.getElementById('canvas-wrap')!;
    // Fingers only 5 px apart – below the 10 px epsilon threshold.
    const startTouches = [makeTouch(0, 0), makeTouch(5, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', startTouches));

    // A subsequent move should not call zoomToPoint (touchStartDist is null).
    const moveTouches = [makeTouch(0, 0), makeTouch(200, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).not.toHaveBeenCalled();
  });

  it('single-touch start resets pinch state so a following two-finger move is ignored', () => {
    const { engine } = makeEngine();
    engine.init();

    const wrap = document.getElementById('canvas-wrap')!;
    // Valid two-finger start, then interrupted by a single-touch start.
    const twoTouches = [makeTouch(0, 0), makeTouch(100, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', twoTouches));
    const oneTouches = [makeTouch(50, 50)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', oneTouches));

    // Now attempt a two-finger move – should be a no-op since state was reset.
    const moveTouches = [makeTouch(0, 0), makeTouch(200, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).not.toHaveBeenCalled();
  });

  it('zoomToPoint is called centred on the midpoint of the two touch points', () => {
    const { engine } = makeEngine();
    engine.init();
    mockCanvasInstance.getZoom.mockReturnValue(1);

    const wrap = document.getElementById('canvas-wrap')!;
    // Fake the wrap's bounding rect so offset calculation is deterministic.
    vi.spyOn(wrap, 'getBoundingClientRect').mockReturnValue(
      { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) },
    );

    const startTouches = [makeTouch(0, 0), makeTouch(200, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchstart', startTouches));

    const moveTouches = [makeTouch(0, 0), makeTouch(400, 0)];
    wrap.dispatchEvent(makeTouchEvent('touchmove', moveTouches, { cancelable: true }));

    expect(mockCanvasInstance.zoomToPoint).toHaveBeenCalled();
    // midX = (0 + 400) / 2 = 200, midY = (0 + 0) / 2 = 0  → Point(200, 0)
    const [pointArg] = mockCanvasInstance.zoomToPoint.mock.calls[0] as [{ x: number; y: number }, number];
    expect(pointArg.x).toBeCloseTo(200);
    expect(pointArg.y).toBeCloseTo(0);
  });
});

// ─── New style controls ────────────────────────────────────────────────────────

describe('CanvasEngine – stroke dash', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setStrokeDash("solid") sets strokeDashType and activates #dash-solid', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeDash('solid');
    expect(engine.strokeDashType).toBe('solid');
    expect(document.getElementById('dash-solid')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('dash-dashed')!.classList.contains('on')).toBe(false);
  });

  it('setStrokeDash("dashed") applies strokeDashArray to active object', () => {
    const activeObj = makeFabricObject({ strokeWidth: 2 });
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeDash('dashed');
    expect(activeObj.set).toHaveBeenCalledWith('strokeDashArray', expect.arrayContaining([expect.any(Number)]));
  });

  it('setStrokeDash("dotted") applies dotted dash array to active object', () => {
    const activeObj = makeFabricObject({ strokeWidth: 2 });
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeDash('dotted');
    expect(activeObj.set).toHaveBeenCalledWith('strokeDashArray', expect.arrayContaining([expect.any(Number)]));
  });

  it('setStrokeDash("solid") passes null (clears) dash array on active object', () => {
    const activeObj = makeFabricObject({ strokeWidth: 2 });
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeDash('solid');
    expect(activeObj.set).toHaveBeenCalledWith('strokeDashArray', null);
  });
});

describe('CanvasEngine – border radius', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setBorderRadius("rounded") sets borderRadiusEnabled=true and activates #br-rounded', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setBorderRadius('rounded');
    expect(engine.borderRadiusEnabled).toBe(true);
    expect(document.getElementById('br-rounded')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('br-sharp')!.classList.contains('on')).toBe(false);
  });

  it('setBorderRadius("sharp") sets borderRadiusEnabled=false', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setBorderRadius('rounded');
    engine.setBorderRadius('sharp');
    expect(engine.borderRadiusEnabled).toBe(false);
  });

  it('setBorderRadius("rounded") on a sketch rect path updates _origGeom rx and regenerates path', () => {
    const origGeom = JSON.stringify({ type: 'rect', left: 0, top: 0, width: 100, height: 80, rx: 3 });
    const sketchPath = makeFabricObject({
      type: 'path',
      _origGeom: origGeom,
      _sloppiness: 'artist',
      _id: 'obj_test1',
    });
    mockCanvasInstance.getActiveObject.mockReturnValue(sketchPath);
    const { engine } = makeEngine();
    engine.init();
    engine.setBorderRadius('rounded');
    // _origGeom should have rx updated to 12
    const updatedGeom = JSON.parse((sketchPath as Record<string, unknown>)._origGeom as string) as { rx: number };
    expect(updatedGeom.rx).toBe(12);
    expect(engine.borderRadiusEnabled).toBe(true);
    expect(document.getElementById('br-rounded')!.classList.contains('on')).toBe(true);
  });

  it('setBorderRadius("sharp") on a sketch rect path reverts rx to 3', () => {
    const origGeom = JSON.stringify({ type: 'rect', left: 0, top: 0, width: 100, height: 80, rx: 12 });
    const sketchPath = makeFabricObject({
      type: 'path',
      _origGeom: origGeom,
      _sloppiness: 'cartoonist',
      _id: 'obj_test2',
    });
    mockCanvasInstance.getActiveObject.mockReturnValue(sketchPath);
    const { engine } = makeEngine();
    engine.init();
    engine.setBorderRadius('sharp');
    const updatedGeom = JSON.parse((sketchPath as Record<string, unknown>)._origGeom as string) as { rx: number };
    expect(updatedGeom.rx).toBe(3);
    expect(engine.borderRadiusEnabled).toBe(false);
  });

  it('setBorderRadius ignores non-rect sketch paths (e.g. ellipse origGeom)', () => {
    const origGeom = JSON.stringify({ type: 'ellipse', cx: 50, cy: 40, rx: 50, ry: 40 });
    const sketchPath = makeFabricObject({ type: 'path', _origGeom: origGeom, _sloppiness: 'artist' });
    mockCanvasInstance.getActiveObject.mockReturnValue(sketchPath);
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    engine.setBorderRadius('rounded');
    // Should not call onBroadcastDraw (no change for non-rect origGeom)
    expect(onBroadcastDraw).not.toHaveBeenCalled();
  });
});

describe('CanvasEngine – opacity', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setOpacity(50) sets opacityValue=50 and updates slider/label', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setOpacity(50);
    expect(engine.opacityValue).toBe(50);
    expect((document.getElementById('opacitySlider') as HTMLInputElement).value).toBe('50');
    expect(document.getElementById('opacityValue')!.textContent).toBe('50%');
  });

  it('setOpacity applies opacity to active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setOpacity(75);
    expect(activeObj.set).toHaveBeenCalledWith('opacity', 0.75);
  });

  it('setOpacity clamps to 0..100', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setOpacity(-10);
    expect(engine.opacityValue).toBe(0);
    engine.setOpacity(200);
    expect(engine.opacityValue).toBe(100);
  });
});

describe('CanvasEngine – sloppiness', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setSloppiness("architect") sets sloppiness and activates button', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setSloppiness('artist');
    engine.setSloppiness('architect');
    expect(engine.sloppiness).toBe('architect');
    expect(document.getElementById('sloppy-architect')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('sloppy-artist')!.classList.contains('on')).toBe(false);
  });

  it('setSloppiness("cartoonist") applies rounded strokeLineCap to active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setSloppiness('cartoonist');
    expect(activeObj.set).toHaveBeenCalledWith(expect.objectContaining({ strokeLineCap: 'round' }));
  });
});

describe('CanvasEngine – layer controls', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('bringToFront() calls canvas.bringObjectToFront with active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.bringToFront();
    expect(mockCanvasInstance.bringObjectToFront).toHaveBeenCalledWith(activeObj);
  });

  it('bringForward() calls canvas.bringObjectForward with active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.bringForward();
    expect(mockCanvasInstance.bringObjectForward).toHaveBeenCalledWith(activeObj);
  });

  it('sendBackward() calls canvas.sendObjectBackwards with active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.sendBackward();
    expect(mockCanvasInstance.sendObjectBackwards).toHaveBeenCalledWith(activeObj);
  });

  it('sendToBack() calls canvas.sendObjectToBack with active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.sendToBack();
    expect(mockCanvasInstance.sendObjectToBack).toHaveBeenCalledWith(activeObj);
  });

  it('bringToFront() is a no-op when no active object', () => {
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    const { engine } = makeEngine();
    engine.init();
    expect(() => engine.bringToFront()).not.toThrow();
    expect(mockCanvasInstance.bringObjectToFront).not.toHaveBeenCalled();
  });
});

describe('CanvasEngine – object link', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setObjectLink stores URL on active object', () => {
    const activeObj = makeFabricObject();
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setObjectLink('https://example.com');
    expect((activeObj as Record<string, unknown>)._link).toBe('https://example.com');
  });

  it('setObjectLink clears link when empty string passed', () => {
    const activeObj = makeFabricObject();
    (activeObj as Record<string, unknown>)._link = 'https://old.com';
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setObjectLink('');
    expect((activeObj as Record<string, unknown>)._link).toBeUndefined();
  });

  it('setObjectLink is a no-op when no active object', () => {
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    const { engine } = makeEngine();
    engine.init();
    expect(() => engine.setObjectLink('https://example.com')).not.toThrow();
  });
});

describe('CanvasEngine – arrow type & heads', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setArrowType("curved") updates arrowType and button state', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setArrowType('curved');
    expect(engine.arrowType).toBe('curved');
    expect(document.getElementById('at-curved')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('at-sharp')!.classList.contains('on')).toBe(false);
  });

  it('setArrowHeads("open", "triangle") updates both head state fields', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setArrowHeads('open', 'triangle');
    expect(engine.arrowHeadStart).toBe('open');
    expect(engine.arrowHeadEnd).toBe('triangle');
  });
});

describe('CanvasEngine – setStrokeWidth applies to selected object', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setStrokeWidth applies to the active canvas object', () => {
    const activeObj = makeFabricObject({ strokeWidth: 1.5 });
    mockCanvasInstance.getActiveObject.mockReturnValue(activeObj);
    const { engine } = makeEngine();
    engine.init();
    engine.setStrokeWidth(5);
    expect(activeObj.set).toHaveBeenCalledWith('strokeWidth', 5);
  });
});

describe('CanvasEngine – new custom properties serialisation', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('init() registers _link, _arrowHeadStart, _arrowHeadEnd, _arrowType, _fillPattern', () => {
    const { engine } = makeEngine();
    (FabricObject as unknown as { customProperties: string[] }).customProperties = [];
    engine.init();
    const props = (FabricObject as unknown as { customProperties: string[] }).customProperties;
    expect(props).toContain('_link');
    expect(props).toContain('_arrowHeadStart');
    expect(props).toContain('_arrowHeadEnd');
    expect(props).toContain('_arrowType');
    expect(props).toContain('_fillPattern');
    expect(props).toContain('_attachedFromAnchorX');
    expect(props).toContain('_attachedFromAnchorY');
    expect(props).toContain('_attachedToAnchorX');
    expect(props).toContain('_attachedToAnchorY');
    expect(props).toContain('_gcx');
    expect(props).toContain('_gcy');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Contextual properties panel: showPropertiesPanelForShape + setTool behavior
// ─────────────────────────────────────────────────────────────────────────────

describe('CanvasEngine – showPropertiesPanelForShape', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('reveals the panel and shows arrow sections only for arrow shape', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('arrow', false);
    expect(document.getElementById('props-panel')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-arrow-type-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-arrow-heads-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-fill-pattern-section')!.classList.contains('hide')).toBe(true);
    expect(document.getElementById('pp-border-radius-section')!.classList.contains('hide')).toBe(true);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(false); // sloppiness now shown for all non-text shapes
  });

  it('shows fill-pattern and border-radius sections for rect', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('rect', false);
    expect(document.getElementById('pp-fill-pattern-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-border-radius-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-arrow-type-section')!.classList.contains('hide')).toBe(true);
  });

  it('shows fill-pattern but not border-radius for ellipse', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('ellipse', false);
    expect(document.getElementById('pp-fill-pattern-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-border-radius-section')!.classList.contains('hide')).toBe(true);
  });

  it('shows sloppiness section for all shapes (pen, rect, line, arrow)', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('pen', false);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(false);
    engine.showPropertiesPanelForShape('rect', false);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(false);
    engine.showPropertiesPanelForShape('line', false);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(false);
    engine.showPropertiesPanelForShape('arrow', false);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(false);
    // fill-pattern still hidden for arrow
    expect(document.getElementById('pp-fill-pattern-section')!.classList.contains('hide')).toBe(true);
    // sloppiness hidden for text
    engine.showPropertiesPanelForShape('text', false);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(true);
  });

  it('hides layer and link sections when isObjectSelected=false', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('rect', false);
    expect(document.getElementById('pp-layer-section')!.classList.contains('hide')).toBe(true);
    expect(document.getElementById('pp-link-section')!.classList.contains('hide')).toBe(true);
  });

  it('shows layer and link sections when isObjectSelected=true', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('rect', true);
    expect(document.getElementById('pp-layer-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-link-section')!.classList.contains('hide')).toBe(false);
  });

  it('hides stroke-width and stroke-dash for text', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('text', false);
    expect(document.getElementById('pp-stroke-width-section')!.classList.contains('hide')).toBe(true);
    expect(document.getElementById('pp-stroke-dash-section')!.classList.contains('hide')).toBe(true);
  });
});

describe('CanvasEngine – setTool panel behavior', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setTool("rect") shows the properties panel', () => {
    const { engine } = makeEngine();
    engine.init();
    // Make sure panel starts hidden
    document.getElementById('props-panel')!.classList.add('hide');
    engine.setTool('rect');
    expect(document.getElementById('props-panel')!.classList.contains('hide')).toBe(false);
  });

  it('setTool("eraser") hides the properties panel', () => {
    const { engine } = makeEngine();
    engine.init();
    document.getElementById('props-panel')!.classList.remove('hide');
    engine.setTool('eraser');
    expect(document.getElementById('props-panel')!.classList.contains('hide')).toBe(true);
  });

  it('setTool("arrow") reveals arrow-specific sections', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('arrow');
    expect(document.getElementById('pp-arrow-type-section')!.classList.contains('hide')).toBe(false);
    expect(document.getElementById('pp-arrow-heads-section')!.classList.contains('hide')).toBe(false);
  });

  it('setTool("select") with no active object hides the panel', () => {
    const { engine } = makeEngine();
    engine.init();
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    document.getElementById('props-panel')!.classList.remove('hide');
    engine.setTool('select');
    expect(document.getElementById('props-panel')!.classList.contains('hide')).toBe(true);
  });
});

describe('CanvasEngine – setArrowHeadStart / setArrowHeadEnd', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('setArrowHeadStart changes only start head, keeps end unchanged', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setArrowHeads('none', 'open');
    engine.setArrowHeadStart('triangle');
    expect(engine.arrowHeadStart).toBe('triangle');
    expect(engine.arrowHeadEnd).toBe('open');
  });

  it('setArrowHeadEnd changes only end head, keeps start unchanged', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setArrowHeads('open', 'none');
    engine.setArrowHeadEnd('triangle');
    expect(engine.arrowHeadStart).toBe('open');
    expect(engine.arrowHeadEnd).toBe('triangle');
  });
});

// ─── Bug-fix tests ─────────────────────────────────────────────────────────────

describe('CanvasEngine – setFillPattern on existing shapes (bug fix)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('applies fill pattern when selected object has a non-transparent fill (fillEnabled=false)', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    expect(engine.fillEnabled).toBe(false);
    const obj = makeFabricObject({ fill: '#ff0000', _fillPattern: 'filled' });
    mockCanvasInstance.getActiveObject.mockReturnValue(obj);
    engine.setFillPattern('striped');
    expect(obj.set).toHaveBeenCalledWith('fill', expect.anything());
    expect(onBroadcastDraw).toHaveBeenCalledWith(true);
  });

  it('does NOT apply fill pattern when object has transparent fill and fillEnabled=false', () => {
    const { engine } = makeEngine();
    engine.init();
    const obj = makeFabricObject({ fill: 'transparent' });
    mockCanvasInstance.getActiveObject.mockReturnValue(obj);
    engine.setFillPattern('striped');
    expect(obj.set).not.toHaveBeenCalledWith('fill', expect.anything());
  });
});

describe('CanvasEngine – link double-click (bug fix)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('registers a mouse:dblclick handler during init()', () => {
    const { engine } = makeEngine();
    engine.init();
    expect(mockCanvasInstance.on).toHaveBeenCalledWith('mouse:dblclick', expect.any(Function));
  });

  it('setObjectLink stores _link on the active object', () => {
    const { engine } = makeEngine();
    engine.init();
    const obj = makeFabricObject({});
    mockCanvasInstance.getActiveObject.mockReturnValue(obj);
    engine.setObjectLink('https://example.com');
    expect((obj as Record<string, unknown>)._link).toBe('https://example.com');
  });

  it('setObjectLink clears _link when empty string is passed', () => {
    const { engine } = makeEngine();
    engine.init();
    const obj = makeFabricObject({ _link: 'https://old.com' });
    mockCanvasInstance.getActiveObject.mockReturnValue(obj);
    engine.setObjectLink('');
    expect((obj as Record<string, unknown>)._link).toBeUndefined();
  });
});

describe('CanvasEngine – sloppiness for all shapes', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('sloppiness section visible for rect, ellipse, line, arrow, pen', () => {
    const { engine } = makeEngine();
    engine.init();
    for (const shape of ['rect', 'ellipse', 'line', 'arrow', 'pen']) {
      engine.showPropertiesPanelForShape(shape, false);
      expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(false);
    }
  });

  it('sloppiness section hidden for text', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.showPropertiesPanelForShape('text', false);
    expect(document.getElementById('pp-sloppiness-section')!.classList.contains('hide')).toBe(true);
  });

  it('setSloppiness updates button states', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setSloppiness('artist');
    expect(document.getElementById('sloppy-artist')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('sloppy-architect')!.classList.contains('on')).toBe(false);
    engine.setSloppiness('architect');
    expect(document.getElementById('sloppy-architect')!.classList.contains('on')).toBe(true);
  });

  it('setSloppiness("doodle") activates only the doodle button', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setSloppiness('doodle');
    expect(document.getElementById('sloppy-doodle')!.classList.contains('on')).toBe(true);
    expect(document.getElementById('sloppy-architect')!.classList.contains('on')).toBe(false);
    expect(document.getElementById('sloppy-artist')!.classList.contains('on')).toBe(false);
    expect(document.getElementById('sloppy-cartoonist')!.classList.contains('on')).toBe(false);
    expect(engine.sloppiness).toBe('doodle');
  });
});

describe('CanvasEngine – sketch path helpers', () => {
  it('seedFromId returns a stable non-negative integer', () => {

    const fn = SnappingManager.seedFromId as (id: string) => number;
    expect(fn('obj_abc123')).toBe(fn('obj_abc123'));
    expect(fn('obj_abc123')).toBeGreaterThanOrEqual(0);
  });

  it('sloppinessAmplitude: 0 for architect, positive for artist, larger for cartoonist, between artist and cartoonist for doodle', () => {

    const fn = SnappingManager.sloppinessAmplitude as (s: string, sw: number) => number;
    expect(fn('architect', 2)).toBe(0);
    expect(fn('artist', 2)).toBeGreaterThan(0);
    expect(fn('doodle', 2)).toBeGreaterThan(fn('artist', 2));
    expect(fn('cartoonist', 2)).toBeGreaterThan(fn('doodle', 2));
  });

  it('makeSketchyPath: rounded rect path contains Q commands and closes', () => {
    const _eng = (SnappingManager as unknown as Record<string, unknown>);
    const engine = new CanvasEngine(vi.fn(), vi.fn());
    const makeSketchyPath = (engine.snappingManager as unknown as Record<string, unknown>).makeSketchyPath as
      (geom: Record<string, unknown>, amp: number, seed: number) => string;
    const geom = { type: 'rect', left: 10, top: 10, width: 100, height: 80, rx: 12 };
    const path = makeSketchyPath.call(engine, geom, 3, 42);
    expect(path).toContain('Q');
    expect(path).toContain('L');
    expect(path.trim().endsWith('Z')).toBe(true);
  });

  it('makeSketchyPath: sharp rect path (rx=0) uses only Q commands to connect corners', () => {
    const engine = new CanvasEngine(vi.fn(), vi.fn());
    const makeSketchyPath = (engine.snappingManager as unknown as Record<string, unknown>).makeSketchyPath as
      (geom: Record<string, unknown>, amp: number, seed: number) => string;
    const geom = { type: 'rect', left: 10, top: 10, width: 100, height: 80, rx: 0 };
    const path = makeSketchyPath.call(engine, geom, 3, 42);
    expect(path).toContain('Q');
    expect(path).not.toContain('L');
    expect(path.trim().endsWith('Z')).toBe(true);
  });

  it('getObjectShapeType: sketch path with rect _origGeom returns "rect"', () => {
    const engine = new CanvasEngine(vi.fn(), vi.fn());
    const getObjectShapeType = (engine as unknown as Record<string, unknown>).getObjectShapeType as
      (o: Record<string, unknown>) => string;
    const sketchRect = { type: 'path', _origGeom: JSON.stringify({ type: 'rect', left: 0, top: 0, width: 100, height: 80, rx: 3 }) };
    expect(getObjectShapeType.call(engine, sketchRect)).toBe('rect');
    const sketchEllipse = { type: 'path', _origGeom: JSON.stringify({ type: 'ellipse', cx: 50, cy: 40, rx: 50, ry: 40 }) };
    expect(getObjectShapeType.call(engine, sketchEllipse)).toBe('ellipse');
    const sketchLine = { type: 'path', _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 100, y2: 100 }) };
    expect(getObjectShapeType.call(engine, sketchLine)).toBe('line');
    const penPath = { type: 'path' };  // no _origGeom → freehand pen
    expect(getObjectShapeType.call(engine, penPath)).toBe('pen');
  });
});

// ─── Bug-fix: toggleFill applies fill immediately to selected object ──────────

describe('CanvasEngine – toggleFill applies fill to active object (bug fix)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('toggleFill() enabling fill applies current fillColor to the selected object', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    // Set fill color directly on engine state (avoids depending on updateFillColor internals)
    engine.fillColor = '#ff0000';
    const obj = makeFabricObject({ fill: 'transparent' });
    mockCanvasInstance.getActiveObject.mockReturnValue(obj);
    engine.toggleFill(); // enable fill
    expect(engine.fillEnabled).toBe(true);
    expect(obj.set).toHaveBeenCalledWith('fill', '#ff0000');
    expect(onBroadcastDraw).toHaveBeenCalledWith(true);
  });

  it('toggleFill() disabling fill sets object fill to transparent', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    const obj = makeFabricObject({ fill: '#ff0000' });
    mockCanvasInstance.getActiveObject.mockReturnValue(obj);
    // Sync engine state: object has a fill so fillEnabled should be true
    engine['fillEnabled'] = true;
    (obj.set as ReturnType<typeof vi.fn>).mockClear();
    engine.toggleFill(); // disable fill
    expect(engine.fillEnabled).toBe(false);
    expect(obj.set).toHaveBeenCalledWith('fill', 'transparent');
    expect(onBroadcastDraw).toHaveBeenCalledWith(true);
  });

  it('toggleFill() with no active object only updates flag and button', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    engine.toggleFill();
    expect(engine.fillEnabled).toBe(true);
    expect(onBroadcastDraw).not.toHaveBeenCalled();
  });
});

// ─── Bug-fix: strokeUniform=true on new shapes ────────────────────────────────

describe('CanvasEngine – strokeUniform on new shapes (bug fix)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('rect shape is created with strokeUniform=true', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('rect');
    canvasEventHandlers['mouse:down']?.({ scenePoint: { x: 10, y: 10 } });
    const [opts] = (Rect as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [Record<string, unknown>];
    expect(opts.strokeUniform).toBe(true);
  });

  it('ellipse shape is created with strokeUniform=true', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('ellipse');
    canvasEventHandlers['mouse:down']?.({ scenePoint: { x: 10, y: 10 } });
    const [opts] = (Ellipse as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [Record<string, unknown>];
    expect(opts.strokeUniform).toBe(true);
  });

  it('line shape is created with strokeUniform=true', () => {
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('line');
    canvasEventHandlers['mouse:down']?.({ scenePoint: { x: 10, y: 10 } });
    const [, opts] = (Line as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [unknown[], Record<string, unknown>];
    expect(opts.strokeUniform).toBe(true);
  });
});

// ─── Bug-fix: applyStrokeUniformToAll called after loadCanvasData ─────────────

describe('CanvasEngine – applyStrokeUniformToAll on canvas load (bug fix)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('loadCanvasData calls applyStrokeUniformToAll to set strokeUniform on existing objects', async () => {
    const obj = makeFabricObject({ strokeUniform: false });
    mockCanvasInstance.getObjects.mockReturnValue([obj]);
    const { engine } = makeEngine();
    engine.init();
    engine.loadCanvasData(JSON.stringify({ version: '5', objects: [] }));
    // Wait for the mocked promise to resolve
    await Promise.resolve();
    expect(obj.set).toHaveBeenCalledWith('strokeUniform', true);
  });
});

// ─── Connector / attachment tests ─────────────────────────────────────────────

describe('CanvasEngine – connector snapping and following', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  it('object:moving on a shape triggers rebuild of an attached arrow group', () => {
    const { engine } = makeEngine();
    engine.init();

    // A shape that will be moved.
    const shape = makeFabricObject({ _id: 'shape-1', left: 100, top: 100, width: 80, height: 60 });

    // An arrow group whose start is attached to shape-1.
    const arrowGroup = makeFabricObject({
      _isArrow: true,
      _attachedFrom: 'shape-1',
      _x1: 0, _y1: 0, _x2: 50, _y2: 50,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });

    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup]);
    mockCanvasInstance.getActiveObject.mockReturnValue(shape);

    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.remove.mockClear();

    // Simulate the user dragging shape-1.
    canvasEventHandlers['object:moving']?.({ target: shape });

    // The old arrow group should be removed and a new Group built.
    expect(arrowGroup.removeAll).toHaveBeenCalled();
    expect(arrowGroup.add).toHaveBeenCalled();

    // The newly added group should carry the same _attachedFrom ID.
    expect((arrowGroup as any)._attachedFrom).toBe('shape-1');
  });

  it('object:moving on a shape updates the _x1/_y1 endpoint of the rebuilt arrow group', () => {
    const { engine } = makeEngine();
    engine.init();

    const shape = makeFabricObject({ _id: 'shape-2', left: 200, top: 150, width: 100, height: 80 });
    // getCenterPoint: { x: 200 + 100/2, y: 150 + 80/2 } = { x: 250, y: 190 }

    const arrowGroup = makeFabricObject({
      _isArrow: true,
      _attachedTo: 'shape-2',
      _x1: 10, _y1: 10, _x2: 200, _y2: 150,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });

    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup]);
    mockCanvasInstance.getActiveObject.mockReturnValue(shape);

    canvasEventHandlers['object:moving']?.({ target: shape });

    // The rebuilt group should have _x2/_y2 snapped to the shape's new center.
    expect((arrowGroup as any)._x2).toBe(250); // center.x
    expect((arrowGroup as any)._y2).toBe(190); // center.y
    // The non-attached endpoint should be unchanged.
    expect((arrowGroup as any)._x1).toBe(10);
    expect((arrowGroup as any)._y1).toBe(10);
  });

  it('arrow group rebuild during shape move does NOT call setActiveObject with the new group', () => {
    // setActiveObject must NEVER be called during in-place rebuilds. Because
    // rebuildArrowGroupInPlace does not remove the group, drag tracking is
    // naturally preserved and we don't need to restore it manually.
    const { engine } = makeEngine();
    engine.init();

    const shape = makeFabricObject({ _id: 'shape-drag', left: 0, top: 0, width: 10, height: 10 });
    const arrowGroup = makeFabricObject({
      _isArrow: true, _attachedFrom: 'shape-drag',
      _x1: 0, _y1: 0, _x2: 50, _y2: 50,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });

    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup]);
    mockCanvasInstance.getActiveObject.mockReturnValue(shape);
    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.setActiveObject.mockClear();

    canvasEventHandlers['object:moving']?.({ target: shape });

    // The new group should have been added to the canvas.
    expect(arrowGroup.removeAll).toHaveBeenCalled();

    // setActiveObject must NEVER be called with the new arrow group or the moving shape.
    expect(mockCanvasInstance.setActiveObject).not.toHaveBeenCalled();
  });

  it('object:moving arrow rebuild does NOT nullify this.activeObj (drawing in progress)', () => {
    // mid-drag (e.g. triggered by object:moving while drawing arrow 2), this prevents
    // clearing the drawing-line reference, which would cause onMouseMove and onMouseUp
    // to bail early and silently discard the in-progress arrow.
    const { engine } = makeEngine();
    engine.init();
    engine.setTool('arrow');

    // Start drawing a second arrow: the engine creates a Line and stores it in activeObj.
    canvasEventHandlers['mouse:down']?.({ e: new MouseEvent('mousedown'), scenePoint: { x: 50, y: 50 } });

    // Verify activeObj was set by onMouseDown.
    const eng = engine as unknown as { activeObj: unknown };
    const drawingLine = eng.activeObj;
    expect(drawingLine).not.toBeNull();

    // While drawing arrow 2, simulate object:moving for a shape that has arrow 1 attached.
    const shape = makeFabricObject({ _id: 'attached-shape', left: 10, top: 10, width: 20, height: 20 });
    const arrowGroup = makeFabricObject({
      _isArrow: true, _attachedFrom: 'attached-shape',
      _x1: 0, _y1: 0, _x2: 30, _y2: 30,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });
    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup, drawingLine as Record<string, unknown>]);
    mockCanvasInstance.getActiveObject.mockReturnValue(shape);

    canvasEventHandlers['object:moving']?.({ target: shape });

    // activeObj must still be the drawing line — NOT null.
    expect(eng.activeObj).toBe(drawingLine);
  });

  it('object:moving does not rebuild arrow groups that are not attached to the moved shape', () => {
    const { engine } = makeEngine();
    engine.init();

    const shape = makeFabricObject({ _id: 'shape-4', left: 0, top: 0, width: 10, height: 10 });
    // Arrow attached to a different shape (shape-99), NOT shape-4.
    const unrelated = makeFabricObject({
      _isArrow: true, _attachedFrom: 'shape-99',
      _x1: 0, _y1: 0, _x2: 50, _y2: 50,
      getObjects: vi.fn().mockReturnValue([]),
    });

    mockCanvasInstance.getObjects.mockReturnValue([shape, unrelated]);
    mockCanvasInstance.getActiveObject.mockReturnValue(shape);
    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.remove.mockClear();

    canvasEventHandlers['object:moving']?.({ target: shape });

    // Unrelated arrow group must NOT be removed or rebuilt.
    expect(mockCanvasInstance.remove).not.toHaveBeenCalledWith(unrelated);
    expect(Group).not.toHaveBeenCalled();
  });

  it('rebuildSelectedArrow preserves _attachedFrom and _attachedTo on the new group', () => {
    const { engine } = makeEngine();
    engine.init();

    // An arrow group with attachment IDs.
    const arrowGroup = makeFabricObject({
      _isArrow: true,
      _attachedFrom: 'shape-A',
      _attachedTo: 'shape-B',
      _x1: 0, _y1: 0, _x2: 100, _y2: 100,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });
    mockCanvasInstance.getActiveObject.mockReturnValue(arrowGroup);
    mockCanvasInstance.add.mockClear();

    // Trigger a rebuild (e.g. changing arrow type).
    engine.setArrowType('curved');

    // The newly added group must carry the preserved attachment IDs.
    const addCalls = mockCanvasInstance.add.mock.calls;
    const lastAdded = addCalls[addCalls.length - 1]?.[0] as Record<string, unknown>;
    expect(lastAdded?._attachedFrom).toBe('shape-A');
    expect(lastAdded?._attachedTo).toBe('shape-B');
  });

  it('arrow groups are excluded from snapLineAttachment snap candidates', () => {
    const { engine } = makeEngine();
    engine.init();

    // Put an arrow group very close to (0, 0) — it must NOT be snapped to.
    const arrowGroup = makeFabricObject({
      _isArrow: true,
      left: 0, top: 0, width: 10, height: 10,
      _id: 'arrow-nearby',
    });
    // A real shape slightly further away but still within snap radius.
    const realShape = makeFabricObject({
      left: 20, top: 0, width: 10, height: 10,
      _id: 'real-shape',
    });
    mockCanvasInstance.getObjects.mockReturnValue([arrowGroup, realShape]);

    // Call the private method via type assertion.
    const eng = engine as unknown as {
      snapLineAttachment: (line: unknown) => void;
    };

    // Create a Line-like object that passes instanceof Line.
    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const testLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 5, y1: 5, x2: 200, y2: 200, _id: 'test-line' }),
    );

    eng.snapLineAttachment(testLine);

    // Arrow group must NOT have been snapped to.
    expect(testLine._attachedFrom).not.toBe('arrow-nearby');
    // Real shape at center (25, 5) is within 30px of (5, 5) → should be snapped.
    expect(testLine._attachedFrom).toBe('real-shape');
  });

  // ── Border-snapping tests ──────────────────────────────────────────────────

  it('snapLineAttachment snaps endpoint near the border (not just center)', () => {
    const { engine } = makeEngine();
    engine.init();

    // Shape: 100×80 at (100, 100) → center (140, 130), bbox [100,100,180,160].
    // Place line endpoint 10px outside the right edge at (190, 130):
    // dist to bbox = 10 < SNAP_RADIUS=30 → should snap.
    const shape = makeFabricObject({ left: 100, top: 100, width: 80, height: 60, _id: 'border-shape' });
    mockCanvasInstance.getObjects.mockReturnValue([shape]);

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const testLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 190, y1: 130, x2: 300, y2: 300, _id: 'my-line' }),
    );

    const eng = engine as unknown as { snapLineAttachment: (l: unknown) => void };
    eng.snapLineAttachment(testLine);

    expect(testLine._attachedFrom).toBe('border-shape');
  });

  it('snapLineAttachment snaps endpoint inside a shape to nearest border', () => {
    const { engine } = makeEngine();
    engine.init();

    // Shape: 100×80 at (100, 100). Endpoint at (150, 115) is inside the shape.
    // dist to bbox = 0 < 30 → snaps.
    const shape = makeFabricObject({ left: 100, top: 100, width: 100, height: 80, _id: 'inner-shape' });
    mockCanvasInstance.getObjects.mockReturnValue([shape]);

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const testLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 150, y1: 115, x2: 0, y2: 0, _id: 'my-line-2' }),
    );

    const eng = engine as unknown as { snapLineAttachment: (l: unknown) => void };
    eng.snapLineAttachment(testLine);

    expect(testLine._attachedFrom).toBe('inner-shape');
    // Endpoint should be projected to the nearest edge.
    // center=(150,140), bbox=[100,100,200,180]. Nearest edge to (150,115) is top (y=100), dist=15.
    expect(testLine.x1).toBe(150); // x stays (projected to top edge)
    expect(testLine.y1).toBe(100); // projected to top edge
  });

  it('snapLineAttachment stores anchor offset from shape center', () => {
    const { engine } = makeEngine();
    engine.init();

    // Shape: 100×80 at (0, 0) → center (50, 40), bbox [0,0,100,80].
    // Endpoint at (110, 40): 10px right of the right edge.
    // Nearest border point = (100, 40), offset from center = (+50, 0).
    const shape = makeFabricObject({ left: 0, top: 0, width: 100, height: 80, _id: 'anchor-shape' });
    mockCanvasInstance.getObjects.mockReturnValue([shape]);

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const testLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 0, y1: 0, x2: 110, y2: 40, _id: 'anchor-line' }),
    );

    const eng = engine as unknown as { snapLineAttachment: (l: unknown) => void };
    eng.snapLineAttachment(testLine);

    // x2/y2 should snap to nearest border point (100, 40).
    expect(testLine.x2).toBe(100);
    expect(testLine.y2).toBe(40);
    // Anchor offset from center (50, 40) → (50, 0).
    expect(testLine._attachedToAnchorX).toBe(50);
    expect(testLine._attachedToAnchorY).toBe(0);
  });

  it('updateAttachedLines uses anchor offset to place line endpoint on shape border', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();

    // Shape moves to center (200, 150).
    const shape = makeFabricObject({ _id: 'offset-shape', left: 150, top: 110, width: 100, height: 80 });
    // line end is attached to 'offset-shape' with anchor (+50, 0) (right border).
    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const attachedLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 0, y1: 0, x2: 0, y2: 0, _id: 'offset-line',
        _attachedTo: 'offset-shape',
        _attachedToAnchorX: 50, _attachedToAnchorY: 0 }),
    );

    mockCanvasInstance.getObjects.mockReturnValue([shape, attachedLine]);
    mockCanvasInstance.getActiveObject.mockReturnValue(null);

    canvasEventHandlers['object:moving']?.({ target: shape });

    // center of shape = (150 + 50, 110 + 40) = (200, 150). Endpoint = center + anchor = (250, 150).
    const setArgs = (attachedLine.set as ReturnType<typeof vi.fn>).mock.calls
      .find((args: unknown[]) => typeof args[0] === 'object' && 'x2' in (args[0] as object));
    expect(setArgs?.[0]).toMatchObject({ x2: 250, y2: 150 });
    expect(onBroadcastDraw).toHaveBeenCalled();
  });

  // ── nearestPointOnBounds helper ────────────────────────────────────────────

  it('nearestPointOnBounds: point outside returns clamped border point', () => {    // Point to the right of the box.
    expect(nearestPointOnBounds(120, 50, 0, 0, 100, 100)).toEqual({ x: 100, y: 50 });
    // Point above the box.
    expect(nearestPointOnBounds(50, -20, 0, 0, 100, 100)).toEqual({ x: 50, y: 0 });
    // Point to the bottom-right corner region.
    expect(nearestPointOnBounds(110, 110, 0, 0, 100, 100)).toEqual({ x: 100, y: 100 });
  });

  it('nearestPointOnBounds: point inside is projected to nearest edge', () => {    // Closest to top edge (y=0, dist=5).
    expect(nearestPointOnBounds(50, 5, 0, 0, 100, 100)).toEqual({ x: 50, y: 0 });
    // Closest to left edge (x=0, dist=3).
    expect(nearestPointOnBounds(3, 50, 0, 0, 100, 100)).toEqual({ x: 0, y: 50 });
    // Closest to right edge (x=100, dist=4).
    expect(nearestPointOnBounds(96, 50, 0, 0, 100, 100)).toEqual({ x: 100, y: 50 });
    // Closest to bottom edge (y=100, dist=2).
    expect(nearestPointOnBounds(50, 98, 0, 0, 100, 100)).toEqual({ x: 50, y: 100 });
  });

  // ── Artist / cartoonist style snap ─────────────────────────────────────────

  it('tryConvertToSketch preserves attachment properties when converting a snapped Line to a Path', () => {
    const { engine } = makeEngine();
    engine.init();

    // Build a Line-like source object with attachment metadata + origGeom so
    // tryConvertToSketch can convert it.
    const lineObj = makeFabricObject({
      type: 'line',
      _id: 'conv-line', _sloppiness: 'artist',
      _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }),
      _attachedFrom: 'shape-A', _attachedTo: 'shape-B',
      _attachedFromAnchorX: -50, _attachedFromAnchorY: 0,
      _attachedToAnchorX:    50, _attachedToAnchorY: 0,
      stroke: '#fff', strokeWidth: 2, fill: 'transparent', opacity: 1,
    });

    mockCanvasInstance.add.mockClear();
    const result = engine.snappingManager.tryConvertToSketch(lineObj as unknown as any, 'artist') as Record<string, unknown> | null;

    expect(result).not.toBeNull();
    expect(result?._attachedFrom).toBe('shape-A');
    expect(result?._attachedTo).toBe('shape-B');
    expect(result?._attachedFromAnchorX).toBe(-50);
    expect(result?._attachedFromAnchorY).toBe(0);
    expect(result?._attachedToAnchorX).toBe(50);
    expect(result?._attachedToAnchorY).toBe(0);
  });

  it('object:moving on a shape triggers rebuild of an attached sketch-path connector', () => {
    const { engine, onBroadcastDraw } = makeEngine();
    engine.init();

    // Shape that will be moved: 100×80 at (0,0) → center (50,40).
    const shape = makeFabricObject({ _id: 'sketch-shape', left: 0, top: 0, width: 100, height: 80 });

    // Sketch-path connector attached to the shape's right border (anchorX=+50, anchorY=0).
    const sketchPath = makeFabricObject({
      type: 'path',
      _id: 'sketch-connector',
      _sloppiness: 'artist',
      _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 100, y2: 40 }),
      _attachedTo: 'sketch-shape',
      _attachedToAnchorX: 50, _attachedToAnchorY: 0,
      stroke: '#fff', strokeWidth: 2, fill: 'transparent', opacity: 1,
    });

    mockCanvasInstance.getObjects.mockReturnValue([shape, sketchPath]);
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    mockCanvasInstance.add.mockClear();
    mockCanvasInstance.remove.mockClear();
    (Path as unknown as ReturnType<typeof vi.fn>).mockClear();

    canvasEventHandlers['object:moving']?.({ target: shape });

    // The old sketch path should be removed from canvas.
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(sketchPath);
    // A new Path should have been added (the rebuilt sketch path).
    expect(Path).toHaveBeenCalled();
    expect(mockCanvasInstance.add).toHaveBeenCalled();
    expect(onBroadcastDraw).toHaveBeenCalled();
  });

  it('rebuildSketchPathForMove updates _origGeom and adds rebuilt path preserving attachment IDs', () => {
    const { engine } = makeEngine();
    engine.init();

    const sketchPath = makeFabricObject({
      type: 'path',
      _id: 'sp-1', _sloppiness: 'artist',
      _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 50, y2: 50 }),
      _attachedFrom: 'shA', _attachedTo: 'shB',
      _attachedFromAnchorX: -30, _attachedFromAnchorY: 0,
      _attachedToAnchorX:    30, _attachedToAnchorY: 0,
      stroke: '#fff', strokeWidth: 2, fill: 'transparent', opacity: 1,
    });

    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    mockCanvasInstance.add.mockClear();
    mockCanvasInstance.remove.mockClear();
    (Path as unknown as ReturnType<typeof vi.fn>).mockClear();

    engine.snappingManager.rebuildSketchPathForMove(sketchPath as unknown as any, 10, 20, 80, 90);

    // Old path removed, new one added.
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(sketchPath);
    expect(Path).toHaveBeenCalled();
    expect(mockCanvasInstance.add).toHaveBeenCalled();

    // The rebuilt path should carry attachment metadata (set by copyCustom).
    const addCalls = mockCanvasInstance.add.mock.calls;
    const added = addCalls[addCalls.length - 1]?.[0] as Record<string, unknown>;
    expect(added?._attachedFrom).toBe('shA');
    expect(added?._attachedTo).toBe('shB');
    expect(added?._attachedFromAnchorX).toBe(-30);
    expect(added?._attachedToAnchorX).toBe(30);
  });

  // ── Re-snap on object:modified (snap existing lines/arrows) ────────────────

  it('object:modified on a Line clears stale attachment and re-snaps to a nearby shape', () => {
    // A Line previously attached to 'old-shape' is moved so its endpoint is
    // now near 'new-shape'.  object:modified should detach from 'old-shape'
    // and attach to 'new-shape'.
    const { engine } = makeEngine();
    engine.init();

    const newShape = makeFabricObject({ _id: 'new-shape', left: 100, top: 90, width: 60, height: 60 });
    // center of newShape = (130, 120); bbox = [100,90,160,150]

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const existingLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({
        _id: 'existing-line',
        x1: 0, y1: 0,
        // x2/y2 close to newShape right border (dist < 30)
        x2: 165, y2: 120,
        // stale attachment from previous position
        _attachedTo: 'old-shape',
        _attachedToAnchorX: 50, _attachedToAnchorY: 0,
      }),
    );

    mockCanvasInstance.getObjects.mockReturnValue([newShape, existingLine]);

    // Fire object:modified as if the user just finished dragging the line.
    canvasEventHandlers['object:modified']?.({ target: existingLine });

    // Old attachment cleared, new attachment set.
    expect(existingLine._attachedTo).toBe('new-shape');
    // x2/y2 should be snapped to the nearest border point of newShape at (165,120)
    // → right border at (160,120).
    const setArgs = (existingLine.set as ReturnType<typeof vi.fn>).mock.calls
      .find((args: unknown[]) => typeof args[0] === 'object' && 'x2' in (args[0] as object));
    expect(setArgs?.[0]).toMatchObject({ x2: 160, y2: 120 });
  });

  it('object:modified on a Line clears attachment when moved away from shape (no re-snap)', () => {
    const { engine } = makeEngine();
    engine.init();

    const shape = makeFabricObject({ _id: 'far-shape', left: 0, top: 0, width: 20, height: 20 });
    // center = (10,10), bbox = [0,0,20,20]

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const existingLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({
        _id: 'moved-away',
        // endpoint is now 200px away — outside SNAP_RADIUS
        x1: 200, y1: 200, x2: 300, y2: 300,
        _attachedFrom: 'far-shape',
        _attachedFromAnchorX: 10, _attachedFromAnchorY: 0,
      }),
    );

    mockCanvasInstance.getObjects.mockReturnValue([shape, existingLine]);
    canvasEventHandlers['object:modified']?.({ target: existingLine });

    // Stale attachment should have been cleared (no shape is nearby).
    expect(existingLine._attachedFrom).toBeUndefined();
  });

  it('object:modified on an arrow group updates _x1/_y1/_x2/_y2 and snaps endpoint to nearby shape', () => {
    // Arrow group was at center (50, 50) when built (_gcx/_gcy=50,50;
    // _x1/_y1=0,0; _x2/_y2=100,100).
    // User moves the group 20px right, 30px down → new center (70,80).
    // New endpoints: x1=20,y1=30; x2=120,y2=130.
    // shape-X has its border 15px away from (20,30) → should snap.
    const { engine } = makeEngine();
    engine.init();

    // Shape whose border is close to the moved x1/y1=(20,30).
    // left=0,top=0,width=10,height=10 → center=(5,5), bbox=[0,0,10,10]
    // dist from (20,30) to bbox = hypot(10,20) ≈ 22.4 which is < 30 → snaps.
    const shape = makeFabricObject({ _id: 'snap-shape', left: 0, top: 0, width: 10, height: 10 });

    const arrowGroup = makeFabricObject({
      _isArrow: true,
      _x1: 0, _y1: 0, _x2: 100, _y2: 100,
      _gcx: 50, _gcy: 50,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });
    // Simulate the group having been dragged: new center = (70, 80).
    (arrowGroup.getCenterPoint as ReturnType<typeof vi.fn>).mockReturnValue({ x: 70, y: 80 });

    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup]);
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.remove.mockClear();

    canvasEventHandlers['object:modified']?.({ target: arrowGroup });

    // Arrow must be rebuilt (old group removed, Group constructor called).
    expect(arrowGroup.removeAll).toHaveBeenCalled();
    expect(arrowGroup.add).toHaveBeenCalled();

    // The rebuilt group should have _attachedFrom set to 'snap-shape'.
    expect((arrowGroup as any)._attachedFrom).toBe('snap-shape');
  });

  it('object:modified on an arrow group with no nearby shapes updates _x1/_y1 without rebuilding', () => {
    const { engine } = makeEngine();
    engine.init();

    // No shapes on canvas.
    const arrowGroup = makeFabricObject({
      _isArrow: true,
      _x1: 0, _y1: 0, _x2: 100, _y2: 100,
      _gcx: 50, _gcy: 50,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });
    // Simulate group moved 10px right, 5px down.
    (arrowGroup.getCenterPoint as ReturnType<typeof vi.fn>).mockReturnValue({ x: 60, y: 55 });

    mockCanvasInstance.getObjects.mockReturnValue([arrowGroup]);
    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.remove.mockClear();

    canvasEventHandlers['object:modified']?.({ target: arrowGroup });

    // No rebuild when no snap occurred.
    expect(mockCanvasInstance.remove).not.toHaveBeenCalledWith(arrowGroup);
    expect(Group).not.toHaveBeenCalled();

    // Stored endpoints should be updated to the new absolute positions.
    expect(arrowGroup._x1).toBe(10);  // 0 + (60-50)
    expect(arrowGroup._y1).toBe(5);   // 0 + (55-50)
    expect(arrowGroup._x2).toBe(110); // 100 + (60-50)
    expect(arrowGroup._y2).toBe(105); // 100 + (55-50)
    // Stored center should be updated for future deltas.
    expect(arrowGroup._gcx).toBe(60);
    expect(arrowGroup._gcy).toBe(55);
  });

  // ── snapLineAttachment: closest candidate wins ──────────────────────────────

  it('snapLineAttachment snaps to the closest shape when two shapes are within SNAP_RADIUS', () => {
    // Two shapes both within SNAP_RADIUS of x1/y1. Only the closer one should win.
    const { engine } = makeEngine();
    engine.init();

    // shapeA: center (20, 0), bbox [15,−5,25,5]. dist from (0,0) to bbox ≈ 15.0
    const shapeA = makeFabricObject({ _id: 'close-shape', left: 15, top: -5, width: 10, height: 10 });
    // shapeB: center (22, 0), bbox [17,−5,27,5]. dist from (0,0) to bbox ≈ 17.0
    const shapeB = makeFabricObject({ _id: 'far-shape',   left: 17, top: -5, width: 10, height: 10 });

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const testLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 0, y1: 0, x2: 999, y2: 999, _id: 'line-closest' }),
    );
    // Both shapes are in SNAP_RADIUS for x1/y1 = (0,0). shapeA is slightly closer.
    mockCanvasInstance.getObjects.mockReturnValue([shapeB, shapeA]); // shapeB first to confirm order doesn't win

    const eng = engine as unknown as { snapLineAttachment: (l: unknown) => void };
    eng.snapLineAttachment(testLine);

    // The closest shape (shapeA) should be chosen, not the last one in iteration order.
    expect(testLine._attachedFrom).toBe('close-shape');
  });

  // ── reSnapOnModified: arrow group selection restoration ─────────────────────

  // ── reSnapOnModified: sketch-path connector ─────────────────────────────────

  it('object:modified on a sketch-path connector snaps and rebuilds it', () => {
    // A sketch-path connector (artist mode) was drawn between (0,0) and (100,0).
    // After being moved so its center is at (60, 0), the logical endpoints become:
    //   x1 = 60 - (100-0)/2 = 10,  y1 = 0
    //   x2 = 60 + (100-0)/2 = 110, y2 = 0
    // A shape is placed at [0,−5,20,5] (center 10,0), so dist(10,0) = 0 < 30 → snaps.
    const { engine } = makeEngine();
    engine.init();

    const shape = makeFabricObject({ _id: 'sp-snap-shape', left: 0, top: -5, width: 20, height: 10 });

    // Build a sketch-path-like object (type='path' with _origGeom).
    const sketchPath = makeFabricObject({
      type: 'path', _id: 'sp-mod',
      _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }),
      _sloppiness: 'artist',
      stroke: '#fff', strokeWidth: 2, fill: 'transparent', opacity: 1,
    });
    // After drag the path center is at (60, 0).
    (sketchPath.getCenterPoint as ReturnType<typeof vi.fn>).mockReturnValue({ x: 60, y: 0 });

    mockCanvasInstance.getObjects.mockReturnValue([shape, sketchPath]);
    mockCanvasInstance.getActiveObject.mockReturnValue(null);
    (Path as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.remove.mockClear();

    canvasEventHandlers['object:modified']?.({ target: sketchPath });

    // Old path removed, new path added (rebuilt via rebuildSketchPathForMove).
    expect(mockCanvasInstance.remove).toHaveBeenCalledWith(sketchPath);
    expect(Path).toHaveBeenCalled();

    // The rebuilt path should carry the attachment to sp-snap-shape.
    const addCalls = mockCanvasInstance.add.mock.calls;
    const rebuilt = addCalls[addCalls.length - 1]?.[0] as Record<string, unknown>;
    expect(rebuilt?._attachedFrom).toBe('sp-snap-shape');
  });

  it('object:modified on a sketch-path connector moved away clears attachment', () => {
    const { engine } = makeEngine();
    engine.init();

    // Shape far from all endpoints.
    const shape = makeFabricObject({ _id: 'sp-far-shape', left: 0, top: 0, width: 10, height: 10 });

    const sketchPath = makeFabricObject({
      type: 'path', _id: 'sp-mod-away',
      _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }),
      _sloppiness: 'artist',
      _attachedFrom: 'sp-far-shape',
      _attachedFromAnchorX: 5, _attachedFromAnchorY: 0,
      stroke: '#fff', strokeWidth: 2, fill: 'transparent', opacity: 1,
    });
    // Move far away — both endpoints will be at ~(500, 0) and ~(510, 0), > 30 from shape.
    (sketchPath.getCenterPoint as ReturnType<typeof vi.fn>).mockReturnValue({ x: 505, y: 0 });

    mockCanvasInstance.getObjects.mockReturnValue([shape, sketchPath]);
    (Path as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.remove.mockClear();

    canvasEventHandlers['object:modified']?.({ target: sketchPath });

    // No snap: path should not be rebuilt.
    expect(mockCanvasInstance.remove).not.toHaveBeenCalledWith(sketchPath);
    expect(Path).not.toHaveBeenCalled();
    // Stale attachment cleared.
    expect(sketchPath._attachedFrom).toBeUndefined();
  });

  // ── scheduleAttachmentUpdate: rAF throttling ────────────────────────────────

  it('scheduleAttachmentUpdate processes the last target when multiple object:moving events fire', () => {
    // With synchronous requestAnimationFrame stub, each fire processes immediately.
    // Verify the correct shape is processed by checking that attached lines update.
    const { engine } = makeEngine();
    engine.init();

    const shape1 = makeFabricObject({ _id: 'throttle-s1', left: 100, top: 100, width: 100, height: 80 });
    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const attachedLine = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({
        x1: 0, y1: 0, x2: 0, y2: 0,
        _attachedTo: 'throttle-s1',
        _attachedToAnchorX: 50, _attachedToAnchorY: 0,
      }),
    );

    mockCanvasInstance.getObjects.mockReturnValue([shape1, attachedLine]);

    // Two rapid object:moving events — with synchronous RAF each runs immediately.
    canvasEventHandlers['object:moving']?.({ target: shape1 });
    canvasEventHandlers['object:moving']?.({ target: shape1 });

    // Line must have been updated (attached endpoint moved with shape).
    const setArgs = (attachedLine.set as ReturnType<typeof vi.fn>).mock.calls
      .find((args: unknown[]) => typeof args[0] === 'object' && 'x2' in (args[0] as object));
    expect(setArgs?.[0]).toMatchObject({ x2: 200, y2: 140 });
  });

  // ── BUG-020: re-entrancy guard on object:modified prevents infinite rebuild ─

  it('re-entrant object:modified during arrow snap does NOT add extra arrows (BUG-020)', () => {
    // Reproduces the crash: Fabric.js v7 can fire object:modified a second time
    // (for the already-removed arrow) when setActiveObject → discardActiveObject
    // → endCurrentTransform re-fires the event.  Without the _reSnapping guard
    // the remove() becomes a no-op but buildArrowGroup still runs, accumulating
    // hundreds of arrows and eventually crashing the tab.
    const { engine } = makeEngine();
    engine.init();

    const shape = makeFabricObject({ _id: 'reen-shape', left: 0, top: 0, width: 10, height: 10 });
    const arrowGroup = makeFabricObject({
      _isArrow: true, _id: 'reen-arrow',
      _x1: 0, _y1: 0, _x2: 100, _y2: 100,
      _gcx: 50, _gcy: 50,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });
    // Simulate the group having been dragged so x1/y1 snaps to the shape.
    (arrowGroup.getCenterPoint as ReturnType<typeof vi.fn>).mockReturnValue({ x: 55, y: 55 });

    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup]);
    mockCanvasInstance.getActiveObject.mockReturnValue(arrowGroup);

    // Simulate Fabric.js v7 re-firing object:modified for the ALREADY-REMOVED
    // old arrow when setActiveObject triggers discardActiveObject → endCurrentTransform.
    // This is the exact re-entrant scenario that caused the "hundreds of arrows" crash.
    // Use mockImplementationOnce so the custom behaviour is discarded after a single
    // call and cannot leak into subsequent tests via the shared mockCanvasInstance.
    mockCanvasInstance.setActiveObject.mockImplementationOnce(() => {
      canvasEventHandlers['object:modified']?.({ target: arrowGroup });
    });

    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();
    mockCanvasInstance.add.mockClear();
    mockCanvasInstance.remove.mockClear();

    // Fire object:modified once (as Fabric.js does on mouse-up).
    canvasEventHandlers['object:modified']?.({ target: arrowGroup });

    // Only ONE Group should have been constructed (one rebuild, not two).
    expect((arrowGroup.removeAll as any).mock.calls.length).toBe(1);
  });

  // ── pending rAF cancelled on snap rebuild ────────────────────────

  it('object:modified snap rebuild cancels any pending scheduleAttachmentUpdate rAF', () => {
    // If a rAF was queued by the last object:moving event before mouse-up, and then
    // object:modified fires and rebuilds the arrow, the stale rAF must be cancelled
    // so it cannot run with a reference to the removed old arrow group.
    const { engine } = makeEngine();
    engine.init();

    // Patch cancelAnimationFrame on the engine's window to detect calls.
    const cancelRaf = vi.spyOn(globalThis, 'cancelAnimationFrame');

    const shape = makeFabricObject({ _id: 'raf-shape', left: 0, top: 0, width: 10, height: 10 });
    const arrowGroup = makeFabricObject({
      _isArrow: true, _id: 'raf-arrow',
      _x1: 0, _y1: 0, _x2: 100, _y2: 100,
      _gcx: 50, _gcy: 50,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
      getObjects: vi.fn().mockReturnValue([]),
    });
    (arrowGroup.getCenterPoint as ReturnType<typeof vi.fn>).mockReturnValue({ x: 55, y: 55 });

    // Queue a rAF via object:moving so that _attachmentRafId is non-null.
    mockCanvasInstance.getObjects.mockReturnValue([shape, arrowGroup]);
    mockCanvasInstance.getActiveObject.mockReturnValue(arrowGroup);
    canvasEventHandlers['object:moving']?.({ target: shape });

    // Verify that a rAF was scheduled (synchronous RAF stub fires immediately in
    // tests, so _attachmentRafId may already be null — simulate by setting it directly).
    const eng = engine as unknown as { _attachmentRafId: number | null };
    eng._attachmentRafId = 42; // inject a fake pending rAF id

    cancelRaf.mockClear();

    // Now fire object:modified with the snapping arrow — should cancel the rAF.
    canvasEventHandlers['object:modified']?.({ target: arrowGroup });

    expect(cancelRaf).toHaveBeenCalledWith(42);

    cancelRaf.mockRestore();
  });
});

// ─── Endpoint controls ────────────────────────────────────────────────────────

describe('CanvasEngine – endpoint selection controls', () => {
  beforeEach(() => resetMocks());

  // ── Line endpoint controls ──────────────────────────────────────────────────

  it('drawing a line applies hasBorders=false and two ep1/ep2 controls', () => {
    const { engine } = makeEngine();
    engine.init();

    engine.setTool('line');
    const downEvent = { scenePoint: { x: 100, y: 100 }, target: undefined };
    canvasEventHandlers['mouse:down']?.(downEvent);

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const lineObj = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 100, y1: 100, x2: 200, y2: 200, _id: 'line-1' }),
    );
    // Supply calcLinePoints so the control positionHandler can call it.
    (lineObj as Record<string, unknown>).calcLinePoints = vi.fn(() => ({ x1: -50, y1: -50, x2: 50, y2: 50 }));

    mockCanvasInstance.getObjects.mockReturnValue([lineObj]);
    const upEvent = { scenePoint: { x: 200, y: 200 }, target: undefined };
    // Inject the active object the engine is drawing.
    (engine as unknown as { activeObj: unknown }).activeObj = lineObj;
    canvasEventHandlers['mouse:up']?.(upEvent);

    expect(lineObj.hasBorders).toBe(false);
    expect(lineObj.controls).toBeDefined();
    expect((lineObj.controls as Record<string, unknown>).ep1).toBeDefined();
    expect((lineObj.controls as Record<string, unknown>).ep2).toBeDefined();
  });

  it('line ep1 actionHandler updates x1, y1 and calls setCoords', () => {
    const { engine } = makeEngine();
    engine.init();

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const lineObj = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 100, y1: 100, x2: 200, y2: 200, _id: 'line-ep' }),
    );
    (lineObj as Record<string, unknown>).calcLinePoints = vi.fn(() => ({ x1: -50, y1: -50, x2: 50, y2: 50 }));
    mockCanvasInstance.getObjects.mockReturnValue([lineObj]);

    const eng = engine as unknown as { applyLineEndpointControls: (l: unknown) => void };
    eng.applyLineEndpointControls(lineObj);

    const ep1 = (lineObj.controls as Record<string, { actionHandler?: (e: unknown, t: { target: unknown }, x: number, y: number) => boolean }>).ep1;
    expect(ep1).toBeDefined();

    const result = ep1?.actionHandler?.({}, { target: lineObj }, 50, 60);
    expect(result).toBe(true);

    const setCall = (lineObj.set as ReturnType<typeof vi.fn>).mock.calls
      .find((args: unknown[]) => typeof args[0] === 'object' && 'x1' in (args[0] as object));
    expect(setCall?.[0]).toMatchObject({ x1: 50, y1: 60 });
    expect(lineObj.setCoords).toHaveBeenCalled();
  });

  it('line ep2 actionHandler updates x2, y2 and calls setCoords', () => {
    const { engine } = makeEngine();
    engine.init();

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const lineObj = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 100, y1: 100, x2: 200, y2: 200, _id: 'line-ep2' }),
    );
    (lineObj as Record<string, unknown>).calcLinePoints = vi.fn(() => ({ x1: -50, y1: -50, x2: 50, y2: 50 }));
    mockCanvasInstance.getObjects.mockReturnValue([lineObj]);

    const eng = engine as unknown as { applyLineEndpointControls: (l: unknown) => void };
    eng.applyLineEndpointControls(lineObj);

    const ep2 = (lineObj.controls as Record<string, { actionHandler?: (e: unknown, t: { target: unknown }, x: number, y: number) => boolean }>).ep2;
    const result = ep2?.actionHandler?.({}, { target: lineObj }, 250, 260);
    expect(result).toBe(true);

    const setCall = (lineObj.set as ReturnType<typeof vi.fn>).mock.calls
      .find((args: unknown[]) => typeof args[0] === 'object' && 'x2' in (args[0] as object));
    expect(setCall?.[0]).toMatchObject({ x2: 250, y2: 260 });
    expect(lineObj.setCoords).toHaveBeenCalled();
  });

  // ── Arrow endpoint controls ─────────────────────────────────────────────────

  it('applyArrowEndpointControls sets hasBorders=false and adds ep1/ep2 controls', () => {
    const { engine } = makeEngine();
    engine.init();

    const arrowGrp = makeFabricObject({
      _id: 'arrow-ctrl', _isArrow: true, _x1: 50, _y1: 50, _x2: 150, _y2: 150,
    });

    const eng = engine as unknown as { applyArrowEndpointControls: (g: unknown) => void };
    eng.applyArrowEndpointControls(arrowGrp);

    expect(arrowGrp.hasBorders).toBe(false);
    const controls = arrowGrp.controls as Record<string, unknown> | undefined;
    expect(controls?.ep1).toBeDefined();
    expect(controls?.ep2).toBeDefined();
  });

  it('arrow ep1 actionHandler calls rebuildArrowGroupInPlace without calling canvas.remove', () => {
    const { engine } = makeEngine();
    engine.init();

    const arrowGrp = makeFabricObject({
      _id: 'arrow-ep-test', _isArrow: true,
      _x1: 100, _y1: 100, _x2: 200, _y2: 200,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
    });
    // Simulate getObjects() returning a child line so rebuildArrowGroupInPlace can
    // read the style from the first child.
    const childLine = makeFabricObject({ stroke: '#aabbcc', strokeWidth: 2 });
    arrowGrp.getObjects = vi.fn(() => [childLine]);
    arrowGrp.removeAll = vi.fn();
    arrowGrp.add = vi.fn();
    mockCanvasInstance.getObjects.mockReturnValue([arrowGrp]);

    const eng = engine as unknown as { applyArrowEndpointControls: (g: unknown) => void };
    eng.applyArrowEndpointControls(arrowGrp);

    const ep1 = (arrowGrp.controls as Record<string, { actionHandler?: (e: unknown, t: { target: unknown }, x: number, y: number) => boolean }>).ep1;
    expect(ep1).toBeDefined();

    mockCanvasInstance.remove.mockClear();

    const result = ep1?.actionHandler?.({}, { target: arrowGrp }, 50, 60);
    expect(result).toBe(true);

    // The arrow group must NOT have been removed from the canvas (that would kill the drag).
    expect(mockCanvasInstance.remove).not.toHaveBeenCalledWith(arrowGrp);

    // removeAll() and add() should be called on the group to update children in-place.
    expect(arrowGrp.removeAll).toHaveBeenCalled();
    expect(arrowGrp.add).toHaveBeenCalled();

    // Metadata should be updated with the new endpoint.
    expect((arrowGrp as Record<string, unknown>)._x1).toBe(50);
    expect((arrowGrp as Record<string, unknown>)._y1).toBe(60);
    // ep2 unchanged.
    expect((arrowGrp as Record<string, unknown>)._x2).toBe(200);
    expect((arrowGrp as Record<string, unknown>)._y2).toBe(200);
  });

  it('arrow ep2 actionHandler updates x2/y2 and leaves x1/y1 unchanged', () => {
    const { engine } = makeEngine();
    engine.init();

    const arrowGrp = makeFabricObject({
      _id: 'arrow-ep2-test', _isArrow: true,
      _x1: 100, _y1: 100, _x2: 200, _y2: 200,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
    });
    const childLine = makeFabricObject({ stroke: '#fff', strokeWidth: 1 });
    arrowGrp.getObjects = vi.fn(() => [childLine]);
    arrowGrp.removeAll = vi.fn();
    arrowGrp.add = vi.fn();
    mockCanvasInstance.getObjects.mockReturnValue([arrowGrp]);

    const eng = engine as unknown as { applyArrowEndpointControls: (g: unknown) => void };
    eng.applyArrowEndpointControls(arrowGrp);

    const ep2 = (arrowGrp.controls as Record<string, { actionHandler?: (e: unknown, t: { target: unknown }, x: number, y: number) => boolean }>).ep2;
    ep2?.actionHandler?.({}, { target: arrowGrp }, 300, 350);

    expect((arrowGrp as Record<string, unknown>)._x2).toBe(300);
    expect((arrowGrp as Record<string, unknown>)._y2).toBe(350);
    expect((arrowGrp as Record<string, unknown>)._x1).toBe(100);
    expect((arrowGrp as Record<string, unknown>)._y1).toBe(100);
  });

  it('buildArrowGroup results in a group with hasBorders=false and ep1/ep2 controls', () => {
    const { engine } = makeEngine();
    engine.init();

    engine.setTool('arrow');
    (Group as unknown as ReturnType<typeof vi.fn>).mockClear();

    // Simulate drawing an arrow start.
    canvasEventHandlers['mouse:down']?.({ e: new MouseEvent('mousedown'), scenePoint: { x: 50, y: 50 } });

    const eng = engine as unknown as { activeObj: unknown };
    const tempLine = eng.activeObj as Record<string, unknown>;
    expect(tempLine).not.toBeNull();

    // Simulate mouse:up to trigger buildArrowGroup (dx=100, dy=100, both > 3).
    mockCanvasInstance.getObjects.mockReturnValue([tempLine]);
    canvasEventHandlers['mouse:up']?.({ scenePoint: { x: 150, y: 150 }, target: undefined });

    // Group() must have been called — buildArrowGroup ran.
    expect((Group as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);
    const newGroup = (Group as unknown as ReturnType<typeof vi.fn>).mock.results[0]?.value as Record<string, unknown>;
    expect(newGroup).toBeDefined();
    expect(newGroup.hasBorders).toBe(false);
    const controls = newGroup.controls as Record<string, unknown> | undefined;
    expect(controls?.ep1).toBeDefined();
    expect(controls?.ep2).toBeDefined();
  });

  // ── postLoadApplyEndpointControls ───────────────────────────────────────────

  it('postLoadApplyEndpointControls applies controls to all lines, arrows, and sketch-path lines', () => {
    const { engine } = makeEngine();
    engine.init();

    const lineProto = (Line as unknown as { prototype: object }).prototype;
    const lineObj = Object.assign(
      Object.create(lineProto) as Record<string, unknown>,
      makeFabricObject({ x1: 0, y1: 0, x2: 100, y2: 100, _id: 'loaded-line' }),
    );
    (lineObj as Record<string, unknown>).calcLinePoints = vi.fn(() => ({ x1: -50, y1: -50, x2: 50, y2: 50 }));

    const arrowGrp = makeFabricObject({
      _id: 'loaded-arrow', _isArrow: true, _x1: 0, _y1: 0, _x2: 100, _y2: 100,
    });
    arrowGrp.getObjects = vi.fn(() => []);

    const sketchPath = makeFabricObject({
      _id: 'loaded-sketch', _origGeom: JSON.stringify({ type: 'line', x1: 0, y1: 0, x2: 100, y2: 100 }),
    });

    mockCanvasInstance.getObjects.mockReturnValue([lineObj, arrowGrp, sketchPath]);

    const eng = engine as unknown as { postLoadApplyEndpointControls: () => void };
    eng.postLoadApplyEndpointControls();

    // Line: endpoint controls applied
    expect(lineObj.hasBorders).toBe(false);
    expect((lineObj.controls as Record<string, unknown> | undefined)?.ep1).toBeDefined();

    // Arrow group: endpoint controls applied
    expect(arrowGrp.hasBorders).toBe(false);
    expect((arrowGrp.controls as Record<string, unknown> | undefined)?.ep1).toBeDefined();

    // Sketch path line: endpoint controls applied
    expect(sketchPath.hasBorders).toBe(false);
    expect((sketchPath.controls as Record<string, unknown> | undefined)?.ep1).toBeDefined();
  });

  it('postLoadApplyEndpointControls ignores non-line sketch paths', () => {
    const { engine } = makeEngine();
    engine.init();

    const rectPath = makeFabricObject({
      _id: 'loaded-rect-sketch',
      _origGeom: JSON.stringify({ type: 'rect', x: 0, y: 0, width: 100, height: 80 }),
    });
    mockCanvasInstance.getObjects.mockReturnValue([rectPath]);

    const eng = engine as unknown as { postLoadApplyEndpointControls: () => void };
    eng.postLoadApplyEndpointControls();

    // Rect sketch path: hasBorders not set, no endpoint controls
    expect(rectPath.hasBorders).toBeUndefined();
    expect(rectPath.controls).toBeUndefined();
  });

  // ── Sketch-path endpoint controls ──────────────────────────────────────────

  it('sketch-path ep1 actionHandler does NOT call canvas.remove on the path', () => {
    const { engine } = makeEngine();
    engine.init();

    const sketchPath = makeFabricObject({
      _id: 'sketch-ep-test',
      _origGeom: JSON.stringify({ type: 'line', x1: 100, y1: 100, x2: 200, y2: 200 }),
      _sloppiness: 'artist',
    });
    mockCanvasInstance.getObjects.mockReturnValue([sketchPath]);

    const eng = engine as unknown as { applySketchLineEndpointControls: (p: unknown) => void };
    eng.applySketchLineEndpointControls(sketchPath);

    mockCanvasInstance.remove.mockClear();

    const ep1 = (sketchPath.controls as Record<string, { actionHandler?: (e: unknown, t: { target: unknown }, x: number, y: number) => boolean }>).ep1;
    expect(ep1).toBeDefined();

    // The actionHandler may return false when tryConvertToSketch can't run (no roughjs),
    // but regardless canvas.remove must NOT be called with the sketch path.
    ep1?.actionHandler?.({}, { target: sketchPath }, 50, 60);

    expect(mockCanvasInstance.remove).not.toHaveBeenCalledWith(sketchPath);
  });

  it('rebuildArrowGroupInPlace assigns _id to each new child shape', () => {
    const { engine } = makeEngine();
    engine.init();

    const childLine = makeFabricObject({ stroke: '#111', strokeWidth: 2 });
    const arrowGrp = makeFabricObject({
      _id: 'arrow-child-id-test', _isArrow: true,
      _x1: 100, _y1: 100, _x2: 200, _y2: 200,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
    });
    arrowGrp.getObjects = vi.fn(() => [childLine]);
    const addedShapes: Record<string, unknown>[] = [];
    arrowGrp.removeAll = vi.fn();
    arrowGrp.add = vi.fn((...shapes: unknown[]) => {
      addedShapes.push(...(shapes as Record<string, unknown>[]));
    });
    mockCanvasInstance.getObjects.mockReturnValue([arrowGrp]);

    const eng = engine as unknown as { rebuildArrowGroupInPlace: (g: unknown, x1: number, y1: number, x2: number, y2: number) => void };
    eng.rebuildArrowGroupInPlace(arrowGrp, 50, 60, 200, 200);

    // Every newly created child must have a stable _id.
    expect(addedShapes.length).toBeGreaterThan(0);
    for (const shape of addedShapes) {
      expect(shape._id).toBeDefined();
      expect(typeof shape._id).toBe('string');
    }
  });

  it('rebuildArrowGroupInPlace carries strokeLineCap/strokeLineJoin from existing child for sharp arrows', () => {
    const { engine } = makeEngine();
    engine.init();

    const childLine = makeFabricObject({ stroke: '#ff0000', strokeWidth: 3, strokeLineCap: 'butt', strokeLineJoin: 'miter' });
    const arrowGrp = makeFabricObject({
      _id: 'arrow-linecap-test', _isArrow: true,
      _x1: 100, _y1: 100, _x2: 200, _y2: 200,
      _arrowHeadStart: 'none', _arrowHeadEnd: 'open', _arrowType: 'sharp',
    });
    arrowGrp.getObjects = vi.fn(() => [childLine]);
    const addedShapes: Record<string, unknown>[] = [];
    arrowGrp.removeAll = vi.fn();
    arrowGrp.add = vi.fn((...shapes: unknown[]) => {
      addedShapes.push(...(shapes as Record<string, unknown>[]));
    });
    mockCanvasInstance.getObjects.mockReturnValue([arrowGrp]);

    const eng = engine as unknown as { rebuildArrowGroupInPlace: (g: unknown, x1: number, y1: number, x2: number, y2: number) => void };
    eng.rebuildArrowGroupInPlace(arrowGrp, 50, 60, 200, 200);

    // The first shape is the body Line for a sharp arrow.
    const bodyShape = addedShapes[0];
    expect(bodyShape?.strokeLineCap).toBe('butt');
    expect(bodyShape?.strokeLineJoin).toBe('miter');
  });

  // ─── Grouping & Alignment ──────────────────────────────────────────────────

  describe('Grouping', () => {
    let engine: CanvasEngine;
    let onBroadcastDraw: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      const setup = makeEngine();
      engine = setup.engine;
      onBroadcastDraw = vi.fn();
      (engine as any).onBroadcastDraw = onBroadcastDraw;
      engine.init();
      mockCanvasInstance.getObjects.mockReturnValue([]);
      mockCanvasInstance.getActiveObject.mockReturnValue(null);
    });

    it('groups multiple selected objects', () => {
      const rect = makeFabricObject({ type: 'rect', _id: 'r1' });
      const circle = makeFabricObject({ type: 'circle', _id: 'c1' });
      const objects = [rect, circle];

      mockCanvasInstance.getObjects.mockReturnValue(objects);
      const activeSelection = { type: 'activeSelection', getObjects: () => objects, removeAll: vi.fn().mockReturnValue(objects), destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn() };
      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      // stub pushHistory to just trigger the mock, or we can just mock pushHistory
      (engine as any).pushHistory = vi.fn();

      engine.groupSelection();

      expect(activeSelection.removeAll).toHaveBeenCalled();
      expect(mockCanvasInstance.setActiveObject).toHaveBeenCalled();
      expect((engine as any).pushHistory).toHaveBeenCalled();
    });

    it('groups multiple selected objects with lowercase activeselection type', () => {
      const rect = makeFabricObject({ type: 'rect', _id: 'r1' });
      const circle = makeFabricObject({ type: 'circle', _id: 'c1' });
      const objects = [rect, circle];

      mockCanvasInstance.getObjects.mockReturnValue(objects);
      const activeSelection = { type: 'activeselection', getObjects: () => objects, removeAll: vi.fn().mockReturnValue(objects), destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn() };
      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      (engine as any).pushHistory = vi.fn();

      engine.groupSelection();

      expect(activeSelection.removeAll).toHaveBeenCalled();
      expect(mockCanvasInstance.setActiveObject).toHaveBeenCalled();
      expect((engine as any).pushHistory).toHaveBeenCalled();
    });

    it('ungroups a selected group', () => {
      const rect = makeFabricObject({ type: 'rect', _id: 'r1', _set: vi.fn() });
      const circle = makeFabricObject({ type: 'circle', _id: 'c1', _set: vi.fn() });

      const removeAllMock = vi.fn(() => [rect, circle]);

      const group = {
        type: 'group',
        _id: 'g1',
        _isArrow: false,
        getObjects: vi.fn(() => [rect, circle]),
        removeAll: removeAllMock,
        destroy: vi.fn(),
        set: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      } as any;

      mockCanvasInstance.getObjects.mockReturnValue([group]);
      mockCanvasInstance.getActiveObject.mockReturnValue(group);

      (engine as any).pushHistory = vi.fn();
      // Stub ActiveSelection from fabric so it doesn't fail deep inside the real class methods
      engine.canvas!.setActiveObject = vi.fn();
      const addMock = vi.spyOn(engine.canvas!, 'add').mockImplementation(vi.fn());

      // We bypass the full Fabric ActiveSelection constructor which causes errors:
      vi.spyOn(engine.canvas!, 'remove').mockImplementation(vi.fn());

      engine.ungroupSelection();

      expect(removeAllMock).toHaveBeenCalled();
      expect(addMock).toHaveBeenCalled();
      expect((engine as any).pushHistory).toHaveBeenCalled();
    });

    it('does nothing if no selection is made for grouping', () => {
      mockCanvasInstance.getActiveObject.mockReturnValue(null);
      engine.groupSelection();
      expect(mockCanvasInstance.add).not.toHaveBeenCalled();
    });

    it('does nothing if active object is not an active selection for grouping', () => {
      const rect = makeFabricObject({ type: 'rect', _id: 'r1' });
      mockCanvasInstance.getActiveObject.mockReturnValue(rect);
      engine.groupSelection();
      expect(mockCanvasInstance.add).not.toHaveBeenCalled();
    });

    it('does nothing if active object is not a group for ungrouping', () => {
      const rect = makeFabricObject({ type: 'rect', _id: 'r1' });
      mockCanvasInstance.getActiveObject.mockReturnValue(rect);
      engine.ungroupSelection();
      expect(mockCanvasInstance.add).not.toHaveBeenCalled();
    });

    it('does nothing if active object is an arrow group for ungrouping', () => {
      const arrowGrp = makeFabricObject({ type: 'group', _isArrow: true, _id: 'a1' });
      mockCanvasInstance.getActiveObject.mockReturnValue(arrowGrp);
      engine.ungroupSelection();
      expect(mockCanvasInstance.add).not.toHaveBeenCalled();
    });

    it('applies styling recursively to all objects inside a group', () => {
      const child1 = makeFabricObject({ type: 'rect', stroke: '#000000', strokeWidth: 1, fill: 'transparent', set: vi.fn() });
      const child2 = makeFabricObject({ type: 'ellipse', stroke: '#000000', strokeWidth: 1, fill: 'transparent', set: vi.fn() });
      const group = makeFabricObject({
        type: 'group',
        getObjects: () => [child1, child2],
        set: vi.fn(),
      });

      mockCanvasInstance.getActiveObject.mockReturnValue(group);
      (engine as any).pushHistory = vi.fn();

      engine.updateStrokeColor('#ffffff');
      expect(child1.set).toHaveBeenCalledWith('stroke', '#ffffff');
      expect(child2.set).toHaveBeenCalledWith('stroke', '#ffffff');

      engine.setStrokeWidth(5);
      expect(child1.set).toHaveBeenCalledWith('strokeWidth', 5);
      expect(child2.set).toHaveBeenCalledWith('strokeWidth', 5);
    });
  });

  describe('Alignment', () => {
    let engine: CanvasEngine;
    let onBroadcastDraw: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      const setup = makeEngine();
      engine = setup.engine;
      onBroadcastDraw = vi.fn();
      (engine as any).onBroadcastDraw = onBroadcastDraw;
      engine.init();
    });

    it('aligns selected objects to the left', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeSelection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn(),
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);
      (engine as any).pushHistory = vi.fn();
      engine.alignSelection('left');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
      expect((engine as any).pushHistory).toHaveBeenCalled();
    });

    it('aligns selected objects to the left with lowercase activeselection type', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeselection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn(),
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);
      (engine as any).pushHistory = vi.fn();
      engine.alignSelection('left');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
      expect((engine as any).pushHistory).toHaveBeenCalled();
    });

    it('aligns selected objects to the right', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeSelection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn(),
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      engine.alignSelection('right');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
    });

    it('aligns selected objects to the top', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeSelection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      engine.alignSelection('top');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
    });

    it('aligns selected objects to the bottom', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeSelection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      engine.alignSelection('bottom');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
    });

    it('aligns selected objects to horizontal center', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeSelection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      engine.alignSelection('centerH');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
    });

    it('aligns selected objects to vertical center', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const activeSelection = {
        type: 'activeSelection',
        getObjects: () => [rect1, rect2],
        forEachObject: (cb: any) => [rect1, rect2].forEach(cb),
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        removeAll: vi.fn(),
        destroy: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(activeSelection);

      engine.alignSelection('centerV');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
    });
    it('aligns selected objects in a group', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const mockGroup = {
        type: 'group',
        _isArrow: false,
        getObjects: () => [rect1, rect2],
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(mockGroup);
      (engine as any).pushHistory = vi.fn();
      engine.alignSelection('left');

      expect(rect1.set).toHaveBeenCalled();
      expect(rect2.set).toHaveBeenCalled();
      expect((engine as any).pushHistory).toHaveBeenCalled();
    });

    it('does nothing if group has fewer than two objects', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const mockGroup = {
        type: 'group',
        _isArrow: false,
        getObjects: () => [rect1],
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(mockGroup);
      (engine as any).pushHistory = vi.fn();
      engine.alignSelection('left');

      expect(rect1.set).not.toHaveBeenCalled();
      expect((engine as any).pushHistory).not.toHaveBeenCalled();
    });

    it('does nothing if active object is a single object', () => {
      const rect1 = makeFabricObject({ type: 'rect', left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      mockCanvasInstance.getActiveObject.mockReturnValue(rect1);
      (engine as any).pushHistory = vi.fn();
      engine.alignSelection('left');

      expect(rect1.set).not.toHaveBeenCalled();
      expect((engine as any).pushHistory).not.toHaveBeenCalled();
    });

    it('does nothing if active object is an arrow group', () => {
      const rect1 = makeFabricObject({ left: 10, top: 10, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });
      const rect2 = makeFabricObject({ left: 110, top: 110, width: 50, height: 50, scaleX: 1, scaleY: 1, set: vi.fn(), setCoords: vi.fn() });

      const mockGroup = {
        type: 'group',
        _isArrow: true,
        getObjects: () => [rect1, rect2],
        left: 100, top: 100, width: 150, height: 150,
        set: vi.fn(),
        setCoords: vi.fn(),
        _calcBounds: vi.fn()
      };

      mockCanvasInstance.getActiveObject.mockReturnValue(mockGroup);
      (engine as any).pushHistory = vi.fn();
      engine.alignSelection('left');

      expect(rect1.set).not.toHaveBeenCalled();
      expect((engine as any).pushHistory).not.toHaveBeenCalled();
    });
  });
});

describe('CanvasEngine – shape templates (P095)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  describe('getSelectionData', () => {
    it('returns null when nothing is selected', () => {
      const { engine } = makeEngine();
      engine.init();
      mockCanvasInstance.getActiveObjects.mockReturnValue([]);
      expect(engine.getSelectionData()).toBeNull();
    });

    it('serialises each selected object with the same custom-properties list as getCanvasData', () => {
      const { engine } = makeEngine();
      engine.init();
      const rect = makeFabricObject({ type: 'rect', _id: 'r1' });
      mockCanvasInstance.getActiveObjects.mockReturnValue([rect]);
      rect.toObject = vi.fn().mockReturnValue({ type: 'rect', left: 5, top: 5 });

      const result = engine.getSelectionData();

      expect(rect.toObject).toHaveBeenCalledWith([
        '_isArrow', '_id', '_link', '_fillPattern', '_fillColor',
        '_arrowHeadStart', '_arrowHeadEnd', '_arrowType',
        '_sloppiness', '_origGeom',
        '_attachedFrom', '_attachedTo',
        '_attachedFromAnchorX', '_attachedFromAnchorY', '_attachedToAnchorX', '_attachedToAnchorY',
        '_x1', '_y1', '_x2', '_y2',
        '_isMermaid', '_mermaidCode',
      ]);
      expect(result).toEqual({ objects: [{ type: 'rect', left: 5, top: 5 }] });
    });

    it('takes the absolute positions of several objects from the canvas', () => {
      const { engine } = makeEngine();
      engine.init();
      mockCanvasInstance.getActiveObjects.mockReturnValue([makeFabricObject({ _id: 'b' }), makeFabricObject({ _id: 'a' })]);
      const [a, b, c] = ['a', 'b', 'c'].map((id, index) => ({ type: 'rect', _id: id, left: index }));
      mockCanvasInstance.toObject.mockReturnValueOnce({ objects: [a, b, c] });
      expect(engine.getSelectionData()).toEqual({ objects: [a, b] });
    });

    it('assigns an _id to any not-yet-tracked selected object before serialising', () => {
      const { engine } = makeEngine();
      engine.init();
      const rect = makeFabricObject({ type: 'rect', _id: undefined });
      rect.toObject = vi.fn().mockReturnValue({ type: 'rect' });
      mockCanvasInstance.getActiveObjects.mockReturnValue([rect]);
      engine.getSelectionData();
      expect(rect._id).toBeTruthy();
    });
  });

  describe('instantiateTemplate', () => {
    it('does nothing for an empty objects array', async () => {
      const { engine } = makeEngine();
      engine.init();
      (engine as any).pushHistory = vi.fn();
      await engine.instantiateTemplate({ objects: [] });
      expect((engine as any).pushHistory).not.toHaveBeenCalled();
      expect(mockCanvasInstance.add).not.toHaveBeenCalled();
    });

    it('enlivens objects, offsets their position, adds them, and selects the single result', async () => {
      const { engine, onBroadcastDraw } = makeEngine();
      engine.init();
      (engine as any).pushHistory = vi.fn();

      await engine.instantiateTemplate({ objects: [{ type: 'rect', left: 10, top: 20 }] });

      expect(util.enlivenObjects).toHaveBeenCalledWith([
        { type: 'rect', left: 34, top: 44, _id: expect.stringMatching(/^obj_/) },
      ]);
      expect(mockCanvasInstance.add).toHaveBeenCalledTimes(1);
      expect(mockCanvasInstance.setActiveObject).toHaveBeenCalledTimes(1);
      expect((engine as any).pushHistory).toHaveBeenCalled();
      expect(onBroadcastDraw).toHaveBeenCalledWith(true);
    });

    it('wraps multiple instantiated objects in an ActiveSelection', async () => {
      const { engine } = makeEngine();
      engine.init();
      (engine as any).pushHistory = vi.fn();

      await engine.instantiateTemplate({
        objects: [
          { type: 'rect', left: 0, top: 0 },
          { type: 'circle', left: 20, top: 20 },
        ],
      });

      expect(mockCanvasInstance.add).toHaveBeenCalledTimes(2);
      const { ActiveSelection } = await import('fabric');
      expect(ActiveSelection).toHaveBeenCalled();
      expect(mockCanvasInstance.setActiveObject).toHaveBeenCalledTimes(1);
    });

    it('gives the objects new ids', async () => {
      const { engine } = makeEngine();
      engine.init();
      (engine as any).pushHistory = vi.fn();

      await engine.instantiateTemplate({ objects: [{ type: 'rect', _id: 'leaked_id', left: 0, top: 0 }] });

      expect(util.enlivenObjects).toHaveBeenCalledWith([
        { type: 'rect', left: 24, top: 24, _id: expect.stringMatching(/^obj_/) },
      ]);
    });
  });
});

describe('CanvasEngine – minimap (P096)', () => {
  beforeEach(() => { setupDom(); resetMocks(); });

  describe('getMinimapData', () => {
    it('returns null before the canvas is initialised', () => {
      const { engine } = makeEngine();
      expect(engine.getMinimapData()).toBeNull();
    });

    it('returns worldBounds: null for an empty canvas, without throwing', () => {
      const { engine } = makeEngine();
      engine.init();
      mockCanvasInstance.getObjects.mockReturnValue([]);
      const data = engine.getMinimapData();
      expect(data?.worldBounds).toBeNull();
      expect(data?.viewport).toEqual({ left: 0, top: 0, width: 800, height: 600 });
    });

    it('computes the union bounding box of all objects', () => {
      const { engine } = makeEngine();
      engine.init();
      const a = makeFabricObject({ getBoundingRect: () => ({ left: 10, top: 20, width: 30, height: 40 }) });
      const b = makeFabricObject({ getBoundingRect: () => ({ left: -50, top: 5, width: 10, height: 10 }) });
      mockCanvasInstance.getObjects.mockReturnValue([a, b]);
      const data = engine.getMinimapData();
      expect(data?.worldBounds).toEqual({ left: -50, top: 5, width: 90, height: 55 });
    });

    it('reads the viewport rectangle from canvas.vptCoords', () => {
      const { engine } = makeEngine();
      engine.init();
      mockCanvasInstance.vptCoords = { tl: { x: 100, y: 200 }, br: { x: 500, y: 800 } };
      const data = engine.getMinimapData();
      expect(data?.viewport).toEqual({ left: 100, top: 200, width: 400, height: 600 });
    });

    it('never produces a zero-size worldBounds for a single degenerate object (guards downstream division by zero)', () => {
      const { engine } = makeEngine();
      engine.init();
      const zeroSize = makeFabricObject({ getBoundingRect: () => ({ left: 5, top: 5, width: 0, height: 0 }) });
      mockCanvasInstance.getObjects.mockReturnValue([zeroSize]);
      const data = engine.getMinimapData();
      expect(data?.worldBounds?.width).toBeGreaterThan(0);
      expect(data?.worldBounds?.height).toBeGreaterThan(0);
    });
  });

  describe('panToWorldPoint', () => {
    it('re-centers the viewport on the given world point at the current zoom', () => {
      const { engine } = makeEngine();
      engine.init();
      mockCanvasInstance.getZoom.mockReturnValue(2);
      mockCanvasInstance.viewportTransform = [2, 0, 0, 2, 0, 0];

      engine.panToWorldPoint(50, 25);

      expect(mockCanvasInstance.setViewportTransform).toHaveBeenCalledWith([2, 0, 0, 2, 300, 250]);
      expect(mockCanvasInstance.requestRenderAll).toHaveBeenCalled();
    });

    it('does nothing when the canvas has no viewportTransform', () => {
      const { engine } = makeEngine();
      engine.init();
      mockCanvasInstance.viewportTransform = undefined as unknown as number[];
      engine.panToWorldPoint(1, 1);
      expect(mockCanvasInstance.setViewportTransform).not.toHaveBeenCalled();
    });
  });

  describe('panByScreenDelta', () => {
    it('delegates to canvas.relativePan with a Point built from the delta', () => {
      const { engine } = makeEngine();
      engine.init();
      engine.panByScreenDelta(15, -20);
      expect(mockCanvasInstance.relativePan).toHaveBeenCalledTimes(1);
      const arg = mockCanvasInstance.relativePan.mock.calls[0][0] as { x: number; y: number };
      expect(arg.x).toBe(15);
      expect(arg.y).toBe(-20);
      expect(mockCanvasInstance.requestRenderAll).toHaveBeenCalled();
    });
  });

  describe('"n" keyboard shortcut', () => {
    it('dispatches sketchgit:toggleMinimap', () => {
      const { engine } = makeEngine();
      engine.init();
      // The engine attaches its keydown listener to window (boundKeydown),
      // not the Fabric canvas — invoke it directly, as the other keyboard
      // shortcut tests in this file do.
      const listener = (engine as any).boundKeydown as (e: KeyboardEvent) => void;
      const spy = vi.fn();
      document.addEventListener('sketchgit:toggleMinimap', spy);
      const event = new KeyboardEvent('keydown', { key: 'n' });
      Object.defineProperty(event, 'target', { value: document.body });
      listener(event);
      expect(spy).toHaveBeenCalledTimes(1);
      document.removeEventListener('sketchgit:toggleMinimap', spy);
    });

    it('does not fire while typing in an input field', () => {
      const { engine } = makeEngine();
      engine.init();
      const listener = (engine as any).boundKeydown as (e: KeyboardEvent) => void;
      const spy = vi.fn();
      document.addEventListener('sketchgit:toggleMinimap', spy);
      const input = document.createElement('input');
      document.body.appendChild(input);
      const event = new KeyboardEvent('keydown', { key: 'n' });
      Object.defineProperty(event, 'target', { value: input });
      listener(event);
      expect(spy).not.toHaveBeenCalled();
      document.removeEventListener('sketchgit:toggleMinimap', spy);
    });
  });
});

describe('CanvasEngine – background', () => {
  const live = mockCanvasInstance as unknown as { backgroundColor: string };
  let broadcast: ReturnType<typeof vi.fn>;
  let engine: CanvasEngine;

  function start() {
    document.body.innerHTML = '<div id="canvas-wrap"></div><input id="strokeColorInput" type="color">';
    broadcast = vi.fn();
    engine = new CanvasEngine(broadcast as unknown as () => void, vi.fn());
    engine.init();
    live.backgroundColor = '#0a0a0f';
  }

  beforeEach(() => {
    document.documentElement.classList.remove('theme-light');
    mockCanvasInstance.getObjects.mockReturnValue([]);
    start();
  });

  it('changes the drawing, tells the room and can be undone', () => {
    engine.setBackground('#ffffff');
    expect(live.backgroundColor).toBe('#ffffff');
    expect(document.documentElement.style.getPropertyValue('--canvas-bg')).toBe('#ffffff');
    expect(engine.isDirty).toBe(true);
    expect(broadcast).toHaveBeenCalledWith(true);
    mockCanvasInstance.loadFromJSON.mockClear();
    engine.undo();
    expect(mockCanvasInstance.loadFromJSON).toHaveBeenCalledTimes(1);
  });

  it('ignores the current background and anything that is no colour', () => {
    engine.setBackground('#0a0a0f');
    engine.setBackground('url(https://example.com)');
    expect(live.backgroundColor).toBe('#0a0a0f');
    expect(engine.isDirty).toBe(false);
  });

  it('keeps the default ink visible, but leaves a chosen colour alone', () => {
    engine.setBackground('#ffffff');
    expect(engine.strokeColor).toBe('#1e1e2e');
    expect((document.getElementById('strokeColorInput') as HTMLInputElement).value).toBe('#1e1e2e');
    engine.setBackground('#10243e');
    expect(engine.strokeColor).toBe('#e2e2ef');
    engine.updateStrokeColor('#ff0000');
    engine.setBackground('#ffffff');
    expect(engine.strokeColor).toBe('#ff0000');
  });

  it('lets only an empty, untouched drawing follow the theme', () => {
    document.documentElement.classList.add('theme-light');
    mockCanvasInstance.getObjects.mockReturnValue([makeFabricObject()]);
    engine.followTheme();
    expect(live.backgroundColor).toBe('#0a0a0f');
    mockCanvasInstance.getObjects.mockReturnValue([]);
    engine.followTheme();
    expect(live.backgroundColor).toBe('#ffffff');
    expect(engine.isDirty).toBe(false);
    live.backgroundColor = '#fdf6e3';
    document.documentElement.classList.remove('theme-light');
    engine.followTheme();
    expect(live.backgroundColor).toBe('#fdf6e3');
  });
});
