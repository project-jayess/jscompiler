import * as array from "jayess:array";
import * as console from "jayess:console";
import * as process from "jayess:process";
import { runCli } from "./cli.js";
import { openCompiler } from "./gui.js";

function main() {
  const version = "0.2.0";
  const args = array.mutable(["jayess"]);
  array.pop(args);
  for (const arg of process.argv()) {
    array.push(args, arg);
  }
  const command = array.get(args, 1) ?? "";
  if (array.length(args) === 2 && (command === "--version" || command === "-v")) {
    console.print(version);
    return 0;
  }
  if (array.length(args) <= 1 || (array.length(args) === 2 && command === "gui")) {
    return openCompiler(array.get(args, 0) ?? "jayess", version);
  }
  return runCli(args);
}
