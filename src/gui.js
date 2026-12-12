import * as array from "jayess:array";
import { allSettledConcurrent, sleep, waitSync } from "jayess:async";
import * as canvas from "jayess:canvas";
import * as dialog from "jayess:dialog";
import * as window from "jayess:window";
import { systemDefaultFont } from "jayess:font";
import { slice } from "jayess:string";
import { run } from "jayess:subprocess";
import { packageVersion, readPackage, savePackageVersion } from "./settings.js";

function color(red, green, blue) {
  return { red, green, blue, alpha: 1 };
}

function hit(x, y, left, top, width, height) {
  return x >= left && x < left + width && y >= top && y < top + height;
}

function removeLast(value = "") {
  var length = 0;
  for (const character of value) { length = length + 1; }
  return slice(value, 0, length - 1);
}

function openCompiler(executable, compilerVersion = "") {
  const view = window.create({ title: `Jayess Compiler ${compilerVersion}`, width: 760, height: 760 });
  const surface = canvas.create(760, 760);
  const logo = canvas.packImage("../assets/jayess_logo_32x32.png");
  const title = systemDefaultFont({ size: 32 });
  const font = systemDefaultFont({ size: 17 });
  const small = systemDefaultFont({ size: 14 });
  const ink = color(230, 239, 246);
  const muted = color(158, 179, 196);
  const panel = color(31, 46, 62);
  const primary = color(51, 210, 172);
  const dark = color(12, 30, 34);
  var source = "";
  var outDir = "";
  var output = "";
  var packageJson = "";
  var icon = "";
  var focus = "";
  var version = "";
  var naming = "";
  var versionedDirectory = false;
  var status = "Choose a Jayess source file and a new or empty output directory.";
  var failed = false;

  const field = (label = "", value = "", y = 0, browse = false, clear = false) => {
    canvas.text(surface, label, 30, y, { font: small, color: muted });
    const width = clear ? 504 : browse ? 584 : 700;
    canvas.fillRect(surface, 30, y + 22, width, 36, panel);
    canvas.drawTextBox(surface, value, { x: 42, y: y + 29, width: width - 24, height: 24 }, { font, color: ink });
    if (browse) {
      canvas.fillRect(surface, 624, y + 22, 106, 36, panel);
      canvas.text(surface, "Browse…", 645, y + 29, { font, color: ink });
    }
    if (clear) {
      canvas.fillRect(surface, 544, y + 22, 70, 36, panel);
      canvas.text(surface, "Clear", 558, y + 29, { font, color: ink });
    }
  };

  const draw = () => {
    canvas.clear(surface, color(15, 25, 37));
    canvas.drawImage(surface, logo, 30, 23);
    canvas.text(surface, "Jayess Compiler", 74, 22, { font: title, color: ink });
    field("Main source file", source, 76, true, false);
    field("Output directory", outDir === "" ? "build" : outDir, 148, true, false);
    field("Output filename (optional)", output === "" && focus !== "output" ? "Use the default filename" : output, 220, false, false);
    if (focus === "output") { canvas.fillRect(surface, 30, 278, 700, 2, primary); }
    field("Package settings (optional)", packageJson === "" ? "Find package.json from the source file" : packageJson, 292, true, packageJson !== "");
    field("Executable icon (optional)", icon === "" ? "Use the icon from package settings" : icon, 364, true, icon !== "");

    canvas.text(surface, "Package version", 30, 437, { font: small, color: muted });
    canvas.fillRect(surface, 30, 459, 584, 36, panel);
    const versionLabel = packageJson === "" ? "Select package.json to edit the version" : version;
    canvas.drawTextBox(surface, versionLabel, { x: 42, y: 466, width: 560, height: 24 }, { font, color: ink });
    if (packageJson !== "") {
      canvas.fillRect(surface, 624, 459, 106, 36, panel);
      canvas.text(surface, "Save", 655, 466, { font, color: ink });
    }
    if (focus === "version") { canvas.fillRect(surface, 30, 495, 584, 2, primary); }
    canvas.fillRect(surface, 30, 514, 325, 36, panel);
    const namingLabel = naming === "on" ? "On" : naming === "off" ? "Off" : "Package default";
    canvas.text(surface, `Version in executable name: ${namingLabel}`, 42, 521, { font, color: ink });
    canvas.fillRect(surface, 365, 514, 365, 36, panel);
    const directoryLabel = versionedDirectory ? "[x] Include version in output folder" : "[ ] Include version in output folder";
    canvas.text(surface, directoryLabel, 377, 521, { font, color: ink });

    canvas.fillRect(surface, 30, 567, 140, 42, panel);
    canvas.text(surface, "Transpile", 65, 577, { font, color: ink });
    canvas.fillRect(surface, 183, 567, 140, 42, primary);
    canvas.text(surface, "Compile", 222, 577, { font, color: dark });
    canvas.fillRect(surface, 30, 629, 700, 109, panel);
    canvas.drawTextBox(surface, status, { x: 42, y: 641, width: 676, height: 85 },
      { font: small, color: failed ? color(255, 164, 156) : ink });
    window.present(view, surface);
  };

  const build = (command = "") => {
    if (source === "") {
      failed = true;
      status = "Choose the main .js source file first.";
      return;
    }
    const buildArgs = array.mutable([command]);
    if (outDir !== "") { array.push(buildArgs, "--out-dir"); array.push(buildArgs, outDir); }
    if (output !== "") { array.push(buildArgs, "--output"); array.push(buildArgs, output); }
    if (packageJson !== "") { array.push(buildArgs, "--package-json"); array.push(buildArgs, packageJson); }
    if (icon !== "") { array.push(buildArgs, "--icon"); array.push(buildArgs, icon); }
    if (naming === "on") { array.push(buildArgs, "--versioned-artifacts"); }
    if (naming === "off") { array.push(buildArgs, "--no-versioned-artifacts"); }
    if (versionedDirectory) { array.push(buildArgs, "--versioned-build-dir"); }
    array.push(buildArgs, "--"); array.push(buildArgs, source);
    failed = false;
    status = command === "compile" ? "Compiling…" : "Transpiling…";
    draw();
    var running = true;
    const perform = async () => {
      try {
        const result = await run(executable, array.snapshot(buildArgs));
        failed = result.exitCode !== 0;
        status = failed ? result.stderr : result.stdout;
      } catch (error) {
        failed = true;
        status = error;
      } finally {
        running = false;
      }
    };
    const pump = async () => {
      while (running && !window.shouldClose(view)) {
        window.pollEvents(view);
        await sleep(25);
      }
    };
    waitSync(allSettledConcurrent([perform(), pump()]));
  };

  draw();
  window.show(view);
  while (!window.shouldClose(view)) {
    const event = window.waitEvent(view, 50);
    if (event === null) { continue; }
    try {
      if (event.type === "mouseUp" && event.button === "left") {
        const x = (event.x ?? 0) * 760 / window.width(view);
        const y = (event.y ?? 0) * 760 / window.height(view);
        focus = "";
        if (hit(x, y, 30, 242, 700, 36)) { focus = "output"; }
        if (packageJson !== "" && hit(x, y, 30, 459, 584, 36)) { focus = "version"; }
        if (hit(x, y, 30, 98, 700, 36)) {
          source = waitSync(dialog.openFile({
            title: "Choose the main Jayess source",
            filters: [{ name: "Jayess source", extensions: ["js"] }],
          })) ?? source;
        }
        if (hit(x, y, 30, 170, 700, 36)) {
          outDir = waitSync(dialog.openDirectory({ title: "Choose a new or empty output directory" })) ?? outDir;
        }
        if (hit(x, y, 624, 314, 106, 36)) {
          const selected = waitSync(dialog.openFile({
            title: "Choose project package.json",
            filters: [{ name: "JSON settings", extensions: ["json"] }],
          })) ?? "";
          if (selected !== "") {
            packageJson = selected;
            version = "";
            version = packageVersion(readPackage(selected));
          }
        }
        if (hit(x, y, 624, 386, 106, 36)) {
          icon = waitSync(dialog.openFile({
            title: "Choose the executable icon",
            filters: [{ name: "Icon or image",
              extensions: ["ico", "png", "jpg", "jpeg", "bmp", "gif", "webp", "tif", "tiff", "tga", "pnm", "pbm", "pgm", "ppm"] }],
          })) ?? icon;
        }
        if (hit(x, y, 544, 314, 70, 36)) { packageJson = ""; version = ""; }
        if (hit(x, y, 544, 386, 70, 36)) { icon = ""; }
        if (packageJson !== "" && hit(x, y, 624, 459, 106, 36)) {
          savePackageVersion(packageJson, version);
          failed = false;
          status = `Saved version ${version} to package.json.`;
        }
        if (hit(x, y, 30, 514, 325, 36)) { naming = naming === "" ? "on" : naming === "on" ? "off" : ""; }
        if (hit(x, y, 365, 514, 365, 36)) { versionedDirectory = !versionedDirectory; }
        if (hit(x, y, 30, 567, 140, 42)) { build("transpile"); }
        if (hit(x, y, 183, 567, 140, 42)) { build("compile"); }
        if (!window.shouldClose(view)) { draw(); }
      }
      if (focus !== "" && event.type === "textInput") {
        const input = event.text ?? "";
        if (focus === "version") { version = `${version}${input}`; }
        else { output = `${output}${input}`; }
        draw();
      }
      if (focus !== "" && event.type === "keyDown") {
        if (event.key === "backspace") {
          if (focus === "version") { version = removeLast(version); }
          else { output = removeLast(output); }
        }
        if (event.key === "escape" || event.key === "enter") { focus = ""; }
        draw();
      }
    } catch (error) {
      failed = true;
      status = error;
      draw();
    }
  }
  window.close(view);
  return 0;
}

export { openCompiler };
