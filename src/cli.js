import * as array from "jayess:array";
import * as console from "jayess:console";
import * as fs from "jayess:fs";
import * as path from "jayess:path";
import * as text from "jayess:string";
import { compileFile, transpileFile } from "jayesstorust";
import { packageVersion, readPackage, selectPackage, stageSettings, versionedArtifacts } from "./settings.js";

function showHelp() {
  console.print("Usage:\n  jayess compile <main.js> [options]\n  jayess transpile <main.js> [options]\n  jayess gui\n\nOptions:\n  -d, --out-dir <directory>  New or empty output directory (default: build)\n  -o, --output <filename>    Native executable or Rust entry filename\n      --package-json <file>  Use this package.json instead of automatic discovery\n      --icon <image>         Override jayess.icon with an ICO or raster image\n      --versioned-artifacts  Include the package version in the executable name\n      --no-versioned-artifacts  Omit the version from the executable name\n      --versioned-build-dir  Append the package version to the output directory\n  -h, --help                 Show this help");
}

function withExtension(filename, extension) {
  if (text.endsWith(text.toLower(filename), text.toLower(extension))) { return filename; }
  return `${filename}${extension}`;
}

function executableName(filename, extension, version) {
  const hasExtension = extension !== "" && text.endsWith(text.toLower(filename), extension);
  const stem = hasExtension ? path.parse(filename).name : filename;
  return version === "" ? withExtension(filename, extension) : `${stem}-${version}${extension}`;
}

function validateOutput(filename) {
  if (filename === "" || text.endsWith(filename, ".") || text.endsWith(filename, " ")) {
    throw "Specify a valid output filename.";
  }
  for (const character of filename) {
    if (text.includes("<>:\"/\\|?*\n\r\t", character)) { throw "Specify a filename without a directory or reserved characters."; }
  }
  const dot = text.indexOf(filename, ".");
  const stem = text.toLower(dot === -1 ? filename : text.slice(filename, 0, dot));
  if (text.includes("|con|prn|aux|nul|com1|com2|com3|com4|com5|com6|com7|com8|com9|lpt1|lpt2|lpt3|lpt4|lpt5|lpt6|lpt7|lpt8|lpt9|", `|${stem}|`)) {
    throw "Specify a filename that is not reserved on Windows.";
  }
}

function renameRustEntry(entry, manifest, filename) {
  const name = withExtension(filename, ".rs");
  const original = path.basename(entry);
  if (text.toLower(name) === original) { return entry; }
  const destination = path.join(path.dirname(entry), name);
  const cargo = text.replaceFirst(fs.readTextSync(manifest), "[package]\n", "[package]\nautobins = false\nautolib = false\n");
  const target = original === "main.rs" ? '[[bin]]\nname = "jayess_program"' : "[lib]";
  fs.writeNewTextSync(destination, fs.readTextSync(entry));
  fs.writeTextSync(manifest, `${cargo}\n${target}\npath = "src/${name}"\n`);
  fs.removeSync(entry);
  return destination;
}

export function runCli(args) {
  const command = array.get(args, 1) ?? "";
  if (command === "--help" || command === "-h") { showHelp(); return 0; }
  var scratch = "";
  try {
    if (command !== "compile" && command !== "transpile") { throw "Expected compile, transpile, or gui. Run jayess --help for usage."; }
    var source = "";
    var directory = "build";
    var output = "";
    var packageJson = "";
    var icon = "";
    var naming = "";
    var versionedDirectory = false;
    var positional = false;
    var index = 2;
    while (index < array.length(args)) {
      const arg = array.get(args, index) ?? "";
      index = index + 1;
      if (!positional && arg === "--") { positional = true; continue; }
      if (!positional && (arg === "-h" || arg === "--help")) { showHelp(); return 0; }
      if (!positional && arg === "--versioned-artifacts") { naming = "on"; continue; }
      if (!positional && arg === "--no-versioned-artifacts") { naming = "off"; continue; }
      if (!positional && arg === "--versioned-build-dir") { versionedDirectory = true; continue; }
      if (!positional && text.startsWith(arg, "-")) {
        const equals = text.indexOf(arg, "=");
        const option = equals === -1 ? arg : text.slice(arg, 0, equals);
        if (option === "--shared-library" || option === "--catch-export-errors") {
          throw "The standalone compiler currently builds executable projects only.";
        }
        if (option !== "-d" && option !== "--out-dir" && option !== "-o" && option !== "--output" &&
            option !== "--package-json" && option !== "--icon") {
          throw `Unknown option: ${arg}`;
        }
        const value = equals === -1 ? array.get(args, index) ?? "" : text.slice(arg, equals + 1);
        if (equals === -1) { index = index + 1; }
        if (value === "" || (equals === -1 && text.startsWith(value, "-"))) { throw `Provide a value for ${option}.`; }
        if (option === "-d" || option === "--out-dir") { directory = value; }
        else if (option === "--package-json") { packageJson = value; }
        else if (option === "--icon") { icon = value; }
        else { validateOutput(value); output = value; }
      } else {
        if (source !== "") { throw "Specify exactly one main .js source file."; }
        source = arg;
      }
    }
    if (text.toLower(path.extname(source)) !== ".js") { throw "Specify exactly one main .js source file."; }
    const selected = selectPackage(source, packageJson);
    const manifest = readPackage(selected);
    const useVersion = versionedArtifacts(manifest, naming);
    const version = useVersion || versionedDirectory ? packageVersion(manifest) : "";
    if (versionedDirectory) {
      if (version === "") { throw "--versioned-build-dir requires a version in package.json."; }
      const requested = path.parse(path.resolve(directory));
      if (requested.base === "") { throw "Choose an output directory below the filesystem root."; }
      directory = path.join(requested.dir, `${requested.base}-${version}`);
    }
    if (icon !== "" || naming !== "") {
      scratch = fs.tempDirectorySync("jayess-project-settings");
      packageJson = stageSettings(manifest, selected, icon, naming, scratch);
    }
    const options = { packageJson };
    if (command === "transpile") {
      const project = transpileFile(source, directory, options);
      const entry = output === "" ? project.entryPath : renameRustEntry(project.entryPath, project.manifestPath, output);
      console.print(`Rust entry: ${entry}\nCargo project: ${project.manifestPath}`);
    } else {
      const project = compileFile(source, directory, options);
      var executable = project.executablePath;
      if (output !== "") {
        const extension = text.endsWith(text.toLower(executable), ".exe") ? ".exe" : "";
        const destination = path.join(path.dirname(project.manifestPath), executableName(output, extension, useVersion ? version : ""));
        if (fs.lstatSync(destination).exists) { throw `Output filename already exists: ${destination}`; }
        fs.renameSync(executable, destination);
        executable = destination;
      }
      console.print(executable);
    }
    return 0;
  } catch (error) {
    console.error(`jayess: ${error}`);
    return 1;
  } finally {
    if (scratch !== "") { fs.removeRecursiveSync(scratch); }
  }
}
