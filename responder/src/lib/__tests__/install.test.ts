import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RESPONDER_ROOT = path.resolve(__dirname, "../../..");
const INSTALL_SCRIPT = path.join(RESPONDER_ROOT, "scripts", "install.mjs");
const HAS_LOCAL_MODELS = fs.existsSync(
  path.join(RESPONDER_ROOT, "model", "laya-multilingual", "config.json"),
);

describe("cross-platform responder model installation", () => {
  it("reports workspace model readiness accurately via install.mjs --check --json", () => {
    const res = spawnSync(
      process.execPath,
      [INSTALL_SCRIPT, "--check", "--json"],
      { cwd: RESPONDER_ROOT, encoding: "utf8" },
    );
    const parsed = JSON.parse(res.stdout) as {
      ok: boolean;
      models: Array<{ name: string; ready: boolean; missing_files: string[] }>;
    };
    expect(parsed.models.map((m) => m.name)).toEqual([
      "laya-multilingual",
      "cactus-mirage",
    ]);
    if (HAS_LOCAL_MODELS) {
      expect(res.status).toBe(0);
      expect(parsed.ok).toBe(true);
      for (const model of parsed.models) {
        expect(model.ready).toBe(true);
        expect(model.missing_files).toEqual([]);
      }
    } else {
      expect(res.status).toBe(1);
      expect(parsed.ok).toBe(false);
    }
  });

  it("exits non-zero when checking an empty model directory", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rakshak-empty-models-"));
    try {
      const res = spawnSync(
        process.execPath,
        [INSTALL_SCRIPT, "--check", "--json", "--model-dir", tmpDir],
        { cwd: RESPONDER_ROOT, encoding: "utf8" },
      );
      expect(res.status).toBe(1);
      const parsed = JSON.parse(res.stdout) as { ok: boolean };
      expect(parsed.ok).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("skips download cleanly when models are already present", () => {
    if (!HAS_LOCAL_MODELS) {
      return;
    }
    const raw = execFileSync(
      process.execPath,
      [INSTALL_SCRIPT, "--models-only", "--json"],
      { cwd: RESPONDER_ROOT, encoding: "utf8" },
    );
    const parsed = JSON.parse(raw) as {
      ok: boolean;
      outcomes: Record<string, string>;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.outcomes).toEqual({
      "laya-multilingual": "skipped",
      "cactus-mirage": "skipped",
    });
  });

  it("exposes cross-platform setup and model scripts in package.json", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(RESPONDER_ROOT, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };

    expect(pkg.scripts.setup).toBe("node scripts/install.mjs");
    expect(pkg.scripts["models:download"]).toBe("node scripts/install.mjs --models-only");
    expect(pkg.scripts["models:check"]).toBe("node scripts/install.mjs --check");
    expect(pkg.scripts["ai:start"]).toBe("node scripts/run_ai_service.mjs");
  });
});
