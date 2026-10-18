import type { CloudLayer } from "@/types/cloud-observation";

// WMO tables 0513 (CL), 0515 (CM), 0509 (CH). These are code categories:
// a category may include several species, rather than one observed species.
// Slashes preserve the alternatives in the reported category; they do not
// indicate that every listed species was observed.
export const CLOUD_TYPE_NAMES: Record<CloudLayer, readonly string[]> = {
  low: [
    "",
    "Cumulus humilis / fractus",
    "Cumulus mediocris / congestus",
    "Cumulonimbus calvus",
    "Stratocumulus cumulogenitus",
    "Stratocumulus",
    "Stratus nebulosus / fractus",
    "Stratus / Cumulus fractus (pannus)",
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
    "Altocumulus cumulogenitus / cumulonimbogenitus",
    "Altocumulus",
    "Altocumulus castellanus / floccus",
    "Altocumulus",
  ],
  high: [
    "",
    "Cirrus fibratus / uncinus",
    "Cirrus spissatus / castellanus / floccus",
    "Cirrus spissatus cumulonimbogenitus",
    "Cirrus uncinus / fibratus",
    "Cirrostratus / Cirrus",
    "Cirrostratus / Cirrus",
    "Cirrostratus",
    "Cirrostratus",
    "Cirrocumulus",
  ],
};

export const CLOUD_TYPE_CODES: Record<CloudLayer, readonly string[]> = {
  low: ["", "Cu hum/fra", "Cu med/con", "Cb cal", "Sc cugen", "Sc", "St neb/fra", "St/Cu fra", "Cu + Sc", "Cb cap"],
  middle: ["", "As tr", "As / Ns", "Ac tr", "Ac tr", "Ac", "Ac cugen/cbgen", "Ac", "Ac cas/flo", "Ac"],
  high: ["", "Ci fib/unc", "Ci spi/cas/flo", "Ci cbgen", "Ci fib/unc", "Cs / Ci", "Cs / Ci", "Cs", "Cs", "Cc"],
};
