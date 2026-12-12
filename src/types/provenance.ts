export type ProvenanceKind = 'Terukur' | 'Dihitung' | 'Parameter' | 'Rujukan' | 'DEMO';

export type ParameterStatus = 'final' | 'nilai_awal' | 'dioptimasi';

export interface ProvenanceInputItem {
  id?: string;
  label: string;
  value: number | string | null;
  unit: string;
  kind: ProvenanceKind;
  source?: string;
}

export interface ProvenanceRecord {
  id: string;
  label: string;
  value: number | string | null;
  unit: string;
  kind: ProvenanceKind;
  formula_latex: string;
  inputs: ProvenanceInputItem[];
  steps: string[];
  code_ref: string;
  reference_ids: string[];
  status: string;
  catatan: string;
  source?: string;
  timestamp?: string;
  page?: string;
}

export interface YamlReferenceEntry {
  id: string;
  ieee: string;
  short: string;
}

export interface YamlParameterEntry {
  id: string;
  module: string;
  label: string;
  value: number | string | boolean;
  unit: string;
  status: ParameterStatus;
  reason: string;
  reference_ids: string[];
  code_ref: string;
}

export interface ParamsYamlDocument {
  version: string;
  project: string;
  updated_at: string;
  references: YamlReferenceEntry[];
  parameters: YamlParameterEntry[];
}
