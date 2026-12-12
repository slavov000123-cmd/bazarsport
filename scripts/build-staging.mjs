import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Explicit staging build. Normal npm run build remains the Sites build.
// Do not add this command to the main branch's production deployment workflow
// until Cloudflare Access, test D1 schema and staging validation are complete.
const vite = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
const command = spawnSync(process.execPath, [vite, "build"], {
  stdio: "inherit",
  env: { ...process.env, BAZARSPORT_STAGING_BUILD: "1" },
});
if (command.error) throw command.error;
if (command.status !== 0) process.exit(command.status ?? 1);
const sha = process.env.WORKERS_CI_COMMIT_SHA || spawnSync("git", ["rev-parse","HEAD"], { encoding:"utf8" }).stdout?.trim();
if (sha && /^[0-9a-f]{40}$/i.test(sha)) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync("dist/client/version.txt", "BAZARSPORT staging\n" + sha + "\n");
}
