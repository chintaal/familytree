import type { FamilyTreeOptions } from "../canvas/familyTree.ts";

export type TreeBranchSpacing = "compact" | "separated" | "wide";

export interface TreePresetPrefs extends FamilyTreeOptions {
  direction: "TB" | "LR";
  branchSpacing: TreeBranchSpacing;
}

const branches: TreePresetPrefs = {
  ancestorDepth: 2,
  descendantDepth: 6,
  showCollateral: true,
  showSpouses: true,
  showSpouseBranches: true,
  direction: "TB",
  branchSpacing: "separated",
};

export const TREE_PRESETS = {
  branches: {
    label: "Family Branches",
    description: "Explore both sides of the family, with room for cousins and their branches.",
    defaults: branches,
  },
  hourglass: {
    label: "Hourglass",
    description: "Put the focus household between its ancestors and descendants.",
    defaults: {
      ...branches,
      ancestorDepth: 3,
      descendantDepth: 3,
      showCollateral: false,
      direction: "LR",
      branchSpacing: "compact",
    },
  },
  descendants: {
    label: "Descendants",
    description: "Follow children and later generations in distinct branches.",
    defaults: {
      ...branches,
      ancestorDepth: 0,
      showCollateral: false,
      showSpouseBranches: false,
    },
  },
  ancestors: {
    label: "Ancestors",
    description: "Start at the focus and trace parents and earlier generations.",
    defaults: {
      ...branches,
      ancestorDepth: 4,
      descendantDepth: 0,
      showCollateral: false,
      showSpouseBranches: false,
      direction: "LR",
    },
  },
} satisfies Record<string, { label: string; description: string; defaults: TreePresetPrefs }>;

export type TreePreset = keyof typeof TREE_PRESETS;
export const TREE_PRESET_IDS = Object.keys(TREE_PRESETS) as TreePreset[];
