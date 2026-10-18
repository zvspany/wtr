import type { CloudLayer } from "@/types/cloud-observation";

// WMO tables 0513 (CL), 0515 (CM), 0509 (CH). These are code categories:
// a category may include several species, rather than one observed species.
// Use the genus when a species is not uniquely identified by the code.
export const CLOUD_TYPE_NAMES: Record<CloudLayer, readonly string[]> = {
  low: [
    "",
    "Cumulus",
    "Cumulus",
    "Cumulonimbus calvus",
    "Stratocumulus cumulogenitus",
    "Stratocumulus",
    "Stratus",
    "Pannus",
    "Cumulus + Stratocumulus",
    "Cumulonimbus capillatus",
  ],
  middle: [
    "",
    "Altostratus translucidus",
    "Altostratus / Nimbostratus",
    "Altocumulus translucidus",
    "Altocumulus translucidus",
    "Altocumulus",
    "Altocumulus",
    "Altocumulus",
    "Altocumulus",
    "Altocumulus",
  ],
  high: [
    "",
    "Cirrus",
    "Cirrus",
    "Cirrus spissatus cumulonimbogenitus",
    "Cirrus",
    "Cirrostratus",
    "Cirrostratus",
    "Cirrostratus",
    "Cirrostratus",
    "Cirrocumulus",
  ],
};

export const CLOUD_TYPE_CODES: Record<CloudLayer, readonly string[]> = {
  low: ["", "Cu", "Cu", "Cb cal", "Sc cugen", "Sc", "St", "St/Cu fra", "Cu + Sc", "Cb cap"],
  middle: ["", "As tr", "As / Ns", "Ac tr", "Ac tr", "Ac", "Ac", "Ac", "Ac", "Ac"],
  high: ["", "Ci", "Ci", "Ci cbgen", "Ci", "Cs", "Cs", "Cs", "Cs", "Cc"],
};
