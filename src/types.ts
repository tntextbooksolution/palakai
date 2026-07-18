export type ToolType =
  | 'select'
  | 'pan'
  | 'pen'
  | 'pencil'
  | 'highlighter'
  | 'laser'
  | 'eraser'
  | 'line'
  | 'arrow'
  | 'rectangle'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'text'
  | 'sticky';

export interface Point {
  x: number;
  y: number;
  pressure?: number;
}

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type FillStyle = 'none' | 'solid' | 'semi';

export interface ElementStyle {
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  fillStyle: FillStyle;
  opacity: number;
  fontSize: number;
  fontFamily: 'sans' | 'serif' | 'mono';
  stickyColor?: string; // Yellow, green, blue, pink, orange, purple
}

export interface WhiteboardElement {
  id: string;
  type: ToolType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // in radians
  points?: Point[]; // For pen, pencil, highlighter
  text?: string;
  style: ElementStyle;
  isLocked?: boolean;
}

export interface CanvasState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  gridEnabled: boolean;
  gridSize: number;
  snapToGrid: boolean;
  gridType: 'dots' | 'lines';
  theme: 'light' | 'dark';
}

export type HistoryActionType =
  | 'create'
  | 'delete'
  | 'update'
  | 'order'
  | 'clear';

export interface HistoryAction {
  type: HistoryActionType;
  elementsBefore?: WhiteboardElement[];
  elementsAfter?: WhiteboardElement[];
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: string;
  elements: WhiteboardElement[];
}
