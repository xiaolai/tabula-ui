export interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
  r01: number;
  g01: number;
  b01: number;
  hex: string;
  hex8: string;
  raw: string;
}

export class UnresolvedColorError extends Error {
  raw: string;
  context: string;
  constructor(raw: string, context?: string);
}

export interface ParsedShadow {
  raw: string;
  inset: boolean;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
  colorRaw: string;
  color: ParsedColor | null;
}

export function splitTopLevel(str: string, delim?: string): string[];
export function parseCssColor(raw: string): ParsedColor | null;
export function requireCssColor(raw: string, context?: string): ParsedColor;
export function compositeOver(
  topInput: ParsedColor | string,
  groundInput: ParsedColor | string
): ParsedColor;
export function compositeLayerStack(
  layers: Array<{ color: string; opacity?: number }>,
  fallbackCanvas?: string
): ParsedColor;
export function compositeForegroundAndBackground(
  fgInput: ParsedColor | string,
  bgLayers?: Array<{ color: string; opacity?: number }>,
  fallbackCanvas?: string,
  fgSelfOpacity?: number
): { fg: ParsedColor; bg: ParsedColor };
export function computeContrast(
  fgInput: ParsedColor | string,
  bgInput: ParsedColor | string
): number;
export function parseBoxShadowColors(boxShadowStr: string): ParsedShadow[];
