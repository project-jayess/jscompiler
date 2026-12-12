import * as array from "jayess:array";
import * as fs from "jayess:fs";
import * as json from "jayess:json";
import * as path from "jayess:path";
import { endsWith, includes, slice, startsWith, toLower } from "jayess:string";
import { v4 } from "jayess:uuid";

function nearestPackage(source) {
  var directory = path.dirname(fs.realPathSync(source));
  while (true) {
    const candidate = path.join(directory, "package.json");
    if (fs.statSync(candidate).isFile) { return candidate; }
    const parent = path.dirname(directory);
    if (parent === directory) { return ""; }
    directory = parent;
  }
  return "";
}

function copyFields(value, skip, alsoSkip, entries) {
  for (const key of json.keys(value)) {
    if (key !== skip && key !== alsoSkip) {
      const field = json.get(value, key);
      const encoded = field === null ? "null" : json.stringify(field);
      array.push(entries, `${json.stringify(key)}:${encoded}`);
    }
  }
}

export function selectPackage(source, packageJson) {
  return packageJson === "" ? nearestPackage(source) : path.resolve(packageJson);
}

export function readPackage(filename) {
  const manifest = json.parse(filename === "" || !fs.statSync(filename).exists ? "{}" : fs.readTextSync(filename));
  if (json.kind(manifest) !== "object") { throw "Project package must contain a JSON object."; }
  return manifest;
}

function projectSettings(manifest) {
  const value = json.get(manifest, "jayess");
  if (value === null) { return json.parse("{}"); }
  const kind = json.kind(value);
  if (kind === "string" || kind === "null") { return json.parse("{}"); }
  if (kind !== "object") { throw "jayess requires a settings object."; }
  return value;
}

function validateVersion(version = "") {
  const alphanumeric = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  if (version === "" || !includes(alphanumeric, slice(version, 0, 1)) || endsWith(version, ".")) {
    throw "Version must be a portable artifact name suffix, such as 1.2.3.";
  }
  for (const character of version) {
    if (!includes(`${alphanumeric}.+-`, character)) { throw "Version must be a portable artifact name suffix, such as 1.2.3."; }
  }
}

export function packageVersion(manifest) {
  const version = json.get(manifest, "version");
  if (version === null) { return ""; }
  const value = json.asString(version) ?? "";
  validateVersion(value);
  return value;
}

export function versionedArtifacts(manifest, mode) {
  if (mode !== "") { return mode === "on"; }
  const option = json.get(projectSettings(manifest), "versionedArtifacts");
  if (option === null) { return true; }
  const enabled = json.asBoolean(option);
  if (enabled === null) { throw "jayess.versionedArtifacts must be a boolean."; }
  return enabled;
}

export function savePackageVersion(filename = "", version = "") {
  validateVersion(version);
  const destination = fs.realPathSync(filename);
  const manifest = readPackage(destination);
  const fields = array.mutable([`"version":${json.stringify(version)}`]);
  copyFields(manifest, "version", "version", fields);
  const updated = json.stringifyPretty(json.parse(`{${array.join(fields, ",")}}`), 2);
  const scratch = path.join(path.dirname(destination), `.jayess-version-${v4()}.tmp`);
  fs.writeNewTextSync(scratch, `${updated}\n`);
  try {
    fs.renameSync(scratch, destination);
  } finally {
    if (fs.lstatSync(scratch).exists) { fs.removeSync(scratch); }
  }
}

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== "" && relative !== ".." && !startsWith(relative, "../") &&
    !startsWith(relative, "..\\") && !path.isAbsolute(relative);
}

function configuredIcon(manifest, settings, filename) {
  var value = json.get(settings, "icon");
  if (value === null) {
    const legacy = json.get(manifest, "jayessApp");
    if (legacy === null) { return ""; }
    if (json.kind(legacy) !== "object") { throw "jayessApp must be an object."; }
    value = json.get(legacy, "icon");
  }
  if (value === null) { return ""; }
  const relative = json.asString(value) ?? "";
  if (relative === "" || path.isAbsolute(relative) || includes(relative, "\\") || includes(relative, ":") || includes(relative, "\0")) {
    throw "jayess.icon requires a relative image path.";
  }
  const root = fs.realPathSync(path.dirname(filename));
  const candidate = path.join(root, relative);
  if (!isInside(root, candidate)) { throw "jayess.icon escapes the package directory."; }
  const canonical = fs.realPathSync(candidate);
  if (!isInside(root, canonical)) { throw "jayess.icon escapes the package directory."; }
  return canonical;
}

export function stageSettings(manifest, selected, icon, mode, scratch) {
  const settings = projectSettings(manifest);
  const iconPath = icon === "" ? configuredIcon(manifest, settings, selected) : icon;
  const settingFields = array.mutable([""]);
  array.pop(settingFields);
  copyFields(settings, "icon", mode === "" ? "icon" : "versionedArtifacts", settingFields);
  if (mode !== "") { array.push(settingFields, mode === "on" ? '"versionedArtifacts":true' : '"versionedArtifacts":false'); }
  if (iconPath !== "") {
    const iconName = `icon${toLower(path.extname(iconPath))}`;
    fs.copySync(iconPath, path.join(scratch, iconName));
    array.push(settingFields, `"icon":${json.stringify(iconName)}`);
  }
  const fields = array.mutable([`"jayess":{${array.join(settingFields, ",")}}`]);
  copyFields(manifest, "jayess", "jayessApp", fields);
  const temporaryPackage = path.join(scratch, "package.json");
  fs.writeNewTextSync(temporaryPackage, `{${array.join(fields, ",")}}`);
  return temporaryPackage;
}
