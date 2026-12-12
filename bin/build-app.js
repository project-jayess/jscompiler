import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileFile } from "jayesstorust";

const root = fileURLToPath(new URL("../", import.meta.url));
const project = mkdtempSync(join(tmpdir(), "jayess-app-build-"));

try {
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const { executablePath: executable } = await compileFile(join(root, "src", "main.js"), project);
  const extension = executable.toLowerCase().endsWith(".exe") ? ".exe" : "";
  const destination = join(root, "dist", `jayess-${version}${extension}`);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(executable, destination);
  console.log(destination);
} catch (error) {
  console.error(`jayess: ${error.message}`);
  process.exitCode = 1;
} finally {
  rmSync(project, { recursive: true, force: true });
}

