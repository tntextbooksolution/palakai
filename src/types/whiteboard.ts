export type ThemeMode = 'light' | 'dark' | 'invert';
export type ViewMode = 'slide' | 'scroll';
export type BackgroundPattern = 'blank' | 'ruled' | 'dot' | 'graph' | 'chalkboard';
export type LineStyle = 'solid' | 'dashed' | 'dotted' | 'dash-dot';
export type ToolbarDock = 'left' | 'bottom' | 'hidden';

export type ToolId =
  | 'select'
  | 'lasso'
  | 'hand'
  | 'pen'
  | 'calligraphy'
  | 'highlighter'
  | 'eraser'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'text'
  | 'callout'
  | 'cloud'
  | 'underline'
  | 'strikethrough'
  | 'redaction'
  | 'sticky'
  | 'measure_calibrate'
  | 'measure_length'
  | 'measure_polylength'
  | 'measure_area'
  | 'laser'
  | 'signature'
  | 'hyperlink'
  | 'bookmark'
  | 'audio';

export type MeasurementUnit = 'cm' | 'mm' | 'm' | 'in' | 'ft' | 'px';

export interface PageScale {
  pixelsPerUnit: number;
  unit: MeasurementUnit;
  preset: string; // e.g. '1:50', '1:100', '1:1', 'Custom'
}

export interface Point {
  x: number;
  y: number;
  pressure?: number;
}

export interface StrokeStyle {
  color: string;
  fillColor?: string;
  size: number;
  opacity: number;
  lineStyle?: LineStyle;
  fontSize?: number;
  behindText?: boolean;
}

export type BoardObjectType =
  | 'freehand'
  | 'calligraphy'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'text'
  | 'callout'
  | 'cloud'
  | 'underline'
  | 'strikethrough'
  | 'redaction'
  | 'sticky'
  | 'measurement_length'
  | 'measurement_polylength'
  | 'measurement_area'
  | 'math'
  | 'graph'
  | 'diagram'
  | 'image'
  | 'signature'
  | 'hyperlink'
  | 'bookmark'
  | 'audio';

export interface GraphEquation {
  id: string;
  expression: string;
  color: string;
  visible: boolean;
}

export interface BoardObject {
  id: string;
  type: BoardObjectType;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  locked?: boolean;
  groupId?: string;
  createdAt: number;
  author?: string;
  style: StrokeStyle;
  tags: string[];
  label?: string;
  // Geometry / freehand data (relative to world coordinates for points)
  points?: [number, number, number?][];
  // Text / callout / sticky / math / hyperlink / bookmark
  text?: string;
  latex?: string;
  url?: string;
  targetPageId?: string;
  calloutAnchor?: { x: number; y: number };
  // Graph data
  graphConfig?: {
    equations: GraphEquation[];
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    showGrid: boolean;
  };
  // Diagram / Image / Audio
  svgMarkup?: string;
  imageDataUrl?: string;
  audioDataUrl?: string;
  audioDuration?: number;
  // Computed measurement cache
  computedValue?: number;
  computedFormatted?: string;
  computedAngleDeg?: number;
}

export interface BoardPage {
  id: string;
  title: string;
  width: number;
  height: number;
  rotation: number; // 0 | 90 | 180 | 270
  background: BackgroundPattern;
  backgroundImage?: string;
  cropInsets?: { top: number; right: number; bottom: number; left: number };
  scale: PageScale;
  objects: BoardObject[];
}

export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}

export interface GeometryKitState {
  ruler: { visible: boolean; x: number; y: number; angle: number; length: number };
  protractor: { visible: boolean; x: number; y: number; angle: number; radius: number };
  setSquare: { visible: boolean; x: number; y: number; angle: number; size: number };
  compass: { visible: boolean; x: number; y: number; radius: number; angle: number };
  snapAngles: boolean;
}

export interface CurtainState {
  enabled: boolean;
  mode: 'curtain' | 'spotlight';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MarkupLibraryItem {
  id: string;
  title: string;
  category: 'STEM' | 'Engineering' | 'Stamp' | 'Custom' | 'Signature';
  tags: string[];
  type: BoardObjectType;
  svgMarkup?: string;
  text?: string;
  style?: Partial<StrokeStyle>;
  width: number;
  height: number;
  points?: [number, number, number?][];
}

export interface ClassroomParticipant {
  id: string;
  name: string;
  role: 'teacher' | 'student';
  color: string;
  canEdit: boolean;
  cursor?: { x: number; y: number; pageId: string };
}

export interface ClassroomPoll {
  id: string;
  question: string;
  options: { id: string; text: string; votes: number }[];
  active: boolean;
  votedBy: string[];
}

export interface ClassroomTimer {
  durationSec: number;
  remainingSec: number;
  running: boolean;
  updatedAt: number;
}

export interface ClassroomState {
  roomId: string;
  connected: boolean;
  followMe: boolean;
  frozen: boolean;
  globalCanEdit: boolean;
  participants: ClassroomParticipant[];
  activePoll: ClassroomPoll | null;
  timer: ClassroomTimer;
}

export interface WhiteboardDocument {
  id: string;
  title: string;
  updatedAt: number;
  activePageId: string;
  pages: BoardPage[];
}

export interface FeatureFlags {
  calligraphyPro: boolean;
  inkToShapePro: boolean;
  aiAssistant: boolean;
}

export type SidePanelTab =
  | null
  | 'pages'
  | 'history'
  | 'stem'
  | 'library'
  | 'classroom'
  | 'ai'
  | 'record';

export type StylusButtonMode = 'toggle' | 'hold';

export interface LiveCursorState {
  visible: boolean;
  /** Page-local world coordinates (relative to active page top-left) */
  x: number;
  y: number;
  pageId: string;
  tool: ToolId;
  color: string;
  size: number;
  pressed: boolean;
  pointerType: string;
  updatedAt: number;
}

export type BoardSyncEvent =
  | { type: 'object:created'; pageId: string; object: BoardObject; senderId?: string }
  | { type: 'object:updated'; pageId: string; objectId: string; patch: Partial<BoardObject>; senderId?: string }
  | { type: 'object:deleted'; pageId: string; objectId: string; senderId?: string }
  | { type: 'page:updated'; pageId: string; patch: Partial<BoardPage>; senderId?: string }
  | { type: 'doc:replaced'; document: WhiteboardDocument; senderId?: string };
