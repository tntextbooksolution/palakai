# Online Teaching Whiteboard Software — Master Plan

An advanced, web-first **Progressive Web App (PWA)** designed for online teaching. It runs natively in modern browsers with full stylus/tablet support and can be packaged for desktop (Electron/Tauri) or mobile (WebView/Capacitor) without rewriting the core rendering engine.

---

## 1. Advanced Feature Blueprint

### A. Core Canvas & Stylus Engine
* **Infinite Pan & Zoom Canvas:** Smooth 60 FPS vector rendering with a mini-map navigator, background toggles (blank, ruled, dot grid, graph paper, dark chalkboard), and multi-page slide management.
* **Pro-Grade Digital Ink:** Pressure-sensitive, tilt-aware pens (fountain, marker, highlighter, chalk) powered by the Pointer Events API, with Bezier stroke smoothing and hardware-level **palm rejection** for tablets.
* **Smart Object Manipulation:** Lasso select, move, resize, rotate, group/ungroup, z-index layer ordering (bring to front / send to back), lock objects to background, and infinite undo/redo history.

### B. STEM & Subject-Specific Teaching Tools
* **Virtual Geometry Kit:** Interactive on-canvas **ruler, protractor, set square, and compass** that snap to standard angles ($15^\circ, 30^\circ, 45^\circ, 60^\circ, 90^\circ$) and draw crisp lines/arcs along their edges.
* **Math & Science Engine:** Native **LaTeX / KaTeX** equation editor, handwriting-to-math conversion, interactive 2D coordinate graphing (e.g., plotting $y = x^2 - 4$ or $f(x) = \sin(x)$), and a searchable library of reusable SVG science/math diagrams.
* **Presentation & Focus Tools:** Fading **laser pointer** trail to guide student focus, plus a draggable **Curtain / Spotlight** shade to hide answers and reveal them step-by-step.

### C. Media, Textbook & Recording Suite
* **PDF & Image Annotation:** Drag-and-drop multi-page PDFs (textbooks, worksheets, question banks), split pages across slides, crop specific questions onto the board, and annotate directly over them.
* **Built-in Lesson Recorder:** One-click recording of the canvas + teacher's microphone + optional floating webcam bubble ("talk-and-draw" mode), exporting to WebM/MP4 or saving as a lightweight **interactive stroke-by-stroke replay**.
* **Multi-Format Export:** Export full lessons as multi-page PDFs, high-resolution PNGs/SVGs, or shareable read-only web links.

### D. Real-Time Collaboration & Classroom Control
* **Live Multi-User Sync:** Low-latency real-time drawing and live cursor tracking via WebSockets.
* **Teacher Moderation Controls:**
  * **"Follow Me" Mode:** Locks all student viewports to follow the teacher's pan and zoom in real time.
  * **Granular Permissions:** Toggle individual students or the entire class between *View-Only* and *Can Edit*.
  * **Freeze Board:** Instantly pause student input during explanations.
* **Classroom Engagement:** Built-in countdown timer, live quick-polls / MCQ overlays, sticky notes, and emoji reactions.

### E. AI-Powered Teaching Assistants
* **Auto-Shape & Ink Cleanup:** Automatically snaps rough hand-drawn circles, triangles, arrows, axes, and tables into clean vector geometry.
* **Smart Diagram & Question Generator:** Prompt-based generation (e.g., *"Draw a labeled plant cell"* or *"Generate 5 quadratic equation practice problems"*) inserting editable SVGs or text directly onto the board.
* **Instant Lesson Summary:** Converts board content into structured revision notes and key formula sheets at the end of class.

---

## 2. Recommended Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend UI** | React + TypeScript + Tailwind CSS | Fast, modular floating toolbars, modals, and responsive property panels. |
| **Canvas Rendering** | HTML5 Canvas / Konva.js (or custom 2D engine) | High-performance 2D vector rendering, hit-testing, and layer caching. |
| **Freehand Ink** | `perfect-freehand` | Generates natural, pressure-sensitive variable-width polygon strokes. |
| **Math & Graphs** | KaTeX + Function-Plot / Desmos API | Instant equation rendering and interactive 2D graphing. |
| **PDF Handling** | `pdf.js` (Mozilla) | Renders PDF pages directly onto canvas layers client-side with zero server overhead. |
| **Real-Time Sync** | WebSockets + **Yjs (CRDT)** | Conflict-free multi-user editing with automatic offline recovery. |
| **Backend & Storage** | Cloudflare Workers / Durable Objects + R2 / D1 *(or Node.js + MongoDB)* | Stateful WebSocket rooms at the edge with inexpensive blob storage for PDFs/images. |
| **Recording** | `MediaRecorder API` + `canvas.captureStream()` | Native browser recording of canvas, mic, and webcam without third-party plugins. |

---

## 3. Core Architecture Principles

1. **Vector JSON State (Not Raster Pixels):**
   Store every stroke, shape, image, PDF page, and equation as a structured JSON object with world-space `(x, y)` coordinates, styling metadata, and a unique UUID. This ensures crisp infinite zoom, tiny file sizes, instant undo/redo, and clean CRDT synchronization.

   ```json
   {
     "id": "stroke_9f8a2b",
     "type": "freehand",
     "layer": 2,
     "color": "#2563eb",
     "size": 4,
     "opacity": 1,
     "points": [[120.5, 340.2, 0.45], [122.0, 341.8, 0.52]]
   }
   ```

2. **Dual-Layer Canvas Rendering:**
   * **Static Background Canvas:** Renders grids, imported PDFs, and all finalized strokes/shapes.
   * **Active Top Canvas:** Renders *only* the stroke or selection box currently being drawn.
   * *Benefit:* Maintains 60 FPS performance even when a lesson contains thousands of strokes.

3. **Offline-First Persistence:**
   Continuously autosave board state snapshots to browser `IndexedDB`. If the teacher's internet drops or the browser crashes mid-class, the entire board recovers seamlessly on reload.

---

## 4. Phased Development Roadmap

### Phase 1: Core Engine (Weeks 1–3)
**Goal:** A rock-solid, zero-lag single-user drawing application.
- [ ] Infinite pan & zoom viewport with screen-to-world coordinate transforms.
- [ ] Dual-layer HTML5 Canvas setup with `perfect-freehand` pressure-sensitive ink.
- [ ] Pen, highlighter, object/pixel eraser, basic shapes, and text tool.
- [ ] Grid, ruled, dot, and dark-mode background toggles.
- [ ] Undo/redo command stack and local autosave via `IndexedDB` + JSON import/export.

### Phase 2: Teaching Toolkit (Weeks 4–6)
**Goal:** Classroom-ready solo teaching suite.
- [ ] Multi-page slide/board manager with thumbnail sidebar.
- [ ] `pdf.js` integration for importing, splitting, cropping, and annotating PDFs.
- [ ] Native KaTeX math equation editor and 2D coordinate graph plotter.
- [ ] Interactive virtual geometry kit (ruler, protractor, compass).
- [ ] Laser pointer, curtain/spotlight reveal tool, and multi-page PDF/PNG export.

### Phase 3: Recording & Media (Weeks 7–8)
**Goal:** Self-contained lesson creation and replay platform.
- [ ] Built-in `MediaRecorder` studio (canvas + mic + draggable webcam bubble).
- [ ] Lightweight stroke-by-stroke playback engine.
- [ ] Reusable asset & STEM diagram library with drag-and-drop insertion.

### Phase 4: Real-Time Collaboration & AI (Weeks 9–12)
**Goal:** Full interactive online classroom.
- [ ] WebSocket + Yjs CRDT synchronization for live multi-user boards.
- [ ] Teacher controls: "Follow Me" viewport lock, student permissions, and Freeze Board.
- [ ] Live polls, countdown timer, and sticky notes.
- [ ] AI auto-shape cleanup, handwriting-to-LaTeX conversion, and end-of-class AI summary notes.
- [ ] Cloud authentication and board syncing.