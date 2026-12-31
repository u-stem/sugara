import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

// The root `overrides` forces a glob major that @sentry/bundler-plugins does not
// support, and patches/ adapts the plugin to it. A build without a Sentry token never
// reaches this code, so only this test notices when a version bump drops the patch
// while it is still needed.
const requireFromSentry = createRequire(
  createRequire(import.meta.url).resolve("@sentry/nextjs/package.json"),
);
const cjsEntry = requireFromSentry.resolve("@sentry/bundler-plugins/core");
// require.resolve only follows the "require" condition, so read the "import" one directly.
const pluginPackageJson = requireFromSentry.resolve("@sentry/bundler-plugins/package.json");
const esmEntry = path.join(
  path.dirname(pluginPackageJson),
  requireFromSentry(pluginPackageJson).exports["./core"].import,
);

const CHUNKS = path.resolve(".next/static/chunks");

async function stageChunks(entry: string, chunkPaths: string[]) {
  const { createSentryBuildPluginManager } = await import(
    /* @vite-ignore */ pathToFileURL(entry).href
  );
  const manager = createSentryBuildPluginManager(
    {
      org: "org",
      project: "project",
      authToken: "token",
      telemetry: false,
      silent: true,
      // Same shapes as the patterns @sentry/nextjs passes: absolute and relative.
      sourcemaps: {
        assets: [`${CHUNKS}/**`],
        ignore: [`${CHUNKS}/framework-*`, "**/server-reference-manifest.js"],
      },
    },
    { loggerPrefix: "[test]", buildTool: "webpack" },
  );
  const staging = await manager.createUploadStaging();
  try {
    const results: string[] = [];
    for (const chunkPath of chunkPaths) {
      results.push(
        await staging.stage({
          code: 'var id="sentry-dbid-11111111-1111-4111-8111-111111111111";',
          mapSource: JSON.stringify({ version: 3, sources: ["a.ts"], names: [], mappings: "" }),
          mapDir: path.dirname(chunkPath),
          chunkPath,
        }),
      );
    }
    return results;
  } finally {
    await staging.discard();
  }
}

describe("Sentry source map staging with the installed glob", () => {
  it.each([
    ["cjs", cjsEntry],
    ["esm", esmEntry],
  ])("stages chunks and applies assets / ignore patterns (%s)", async (_format, entry) => {
    const results = await stageChunks(entry, [
      path.join(CHUNKS, "app/page-1.js"),
      path.join(CHUNKS, "framework-1.js"),
      path.join(CHUNKS, "app/server-reference-manifest.js"),
      path.resolve(".next/other/page-1.js"),
    ]);

    expect(results).toEqual(["staged", "excluded", "excluded", "excluded"]);
  });
});
