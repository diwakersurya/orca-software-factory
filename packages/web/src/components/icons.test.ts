import { describe, expect, test } from "bun:test";
import { BUILTIN_BLUEPRINTS, FACTORY_STAGES, FACTORY_STAGE_IDS } from "@orca-software-factory/core";
import {
  AlertTriangle,
  CheckCircle2,
  LayoutTemplate,
  Loader2,
  SkipForward,
  Stethoscope,
  XCircle,
} from "lucide-react";
import {
  BLUEPRINT_ICONS,
  DOCTOR_CHECK_ICONS,
  INTAKE_SOURCE_ICONS,
  ISOLATION_TIER_ICONS,
  RUN_STAGE_ICONS,
  STAGE_ICONS,
  getBlueprintIcon,
  getDoctorCheckIcon,
  getRunStatusIcon,
} from "./iconMap.ts";

describe("web icon mappings", () => {
  test("maps every factory stage to a distinct icon", () => {
    const seen = new Set();
    for (const stage of FACTORY_STAGES) {
      const icon = STAGE_ICONS[stage.id];
      expect(icon).toBeDefined();
      expect(seen.has(icon)).toBe(false);
      seen.add(icon);
    }
  });

  test("maps every telemetry run stage to a valid icon", () => {
    for (const stageId of FACTORY_STAGE_IDS) {
      expect(RUN_STAGE_ICONS[stageId]).toBeDefined();
    }
  });

  test("maps every built-in blueprint and falls back for unknown ids", () => {
    for (const bp of BUILTIN_BLUEPRINTS) {
      expect(BLUEPRINT_ICONS[bp.id]).toBeDefined();
      expect(getBlueprintIcon(bp.id)).toBe(BLUEPRINT_ICONS[bp.id]);
    }
    expect(getBlueprintIcon("custom-blueprint")).toBe(LayoutTemplate);
  });

  test("maps doctor checks and intake/isolation enums cleanly", () => {
    expect(Object.keys(DOCTOR_CHECK_ICONS).length).toBeGreaterThanOrEqual(5);
    expect(getDoctorCheckIcon("unknown-check")).toBe(Stethoscope);
    expect(INTAKE_SOURCE_ICONS.github).toBeDefined();
    expect(INTAKE_SOURCE_ICONS.jira).toBeDefined();
    expect(INTAKE_SOURCE_ICONS.linear).toBeDefined();
    expect(ISOLATION_TIER_ICONS["local-worktree"]).toBeDefined();
    expect(ISOLATION_TIER_ICONS["docker-recipe"]).toBeDefined();
    expect(ISOLATION_TIER_ICONS["cloud-recipe"]).toBeDefined();
  });

  test("maps run status strings to semantic status icons", () => {
    expect(getRunStatusIcon("completed")).toBe(CheckCircle2);
    expect(getRunStatusIcon("running")).toBe(Loader2);
    expect(getRunStatusIcon("skipped_precheck")).toBe(SkipForward);
    expect(getRunStatusIcon("failed")).toBe(XCircle);
    expect(getRunStatusIcon("cancelled")).toBe(AlertTriangle);
  });
});
