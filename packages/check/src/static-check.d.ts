export interface StaticViolation {
  rule: string;
  file: string;
  line: number;
  column: number;
  message: string;
}

export interface StaticCheckOptions {
  root?: string;
  src?: string[];
  primitivesDir?: string | null;
  styles?: string[];
  mode?: "library" | "consumer";
  strictPortability?: boolean;
  portabilityAllowlist?: string[];
  ignore?: string[];
}

export interface StaticCheckResult {
  ok: boolean;
  mode: "library" | "consumer";
  root: string;
  primitivesDir: string | null;
  stats: {
    tsFilesChecked: number;
    cssFilesChecked: number;
    componentsChecked: number;
    violationsCount: number;
  };
  violations: StaticViolation[];
}

export function runStaticCheck(options?: StaticCheckOptions): StaticCheckResult;
