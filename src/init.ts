import { cpSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const TEMPLATE_DIR = resolve(here, "..", "templates", "starter", "handoff");

export interface InitResult {
  created: boolean;
  target: string;
  message: string;
}

/** Copy the starter .handoff/ folder into `root`. Never overwrites an existing folder. */
export function init(root: string): InitResult {
  const target = join(root, ".handoff");
  if (existsSync(target)) {
    return { created: false, target, message: `${target} already exists; nothing was changed` };
  }
  cpSync(TEMPLATE_DIR, target, { recursive: true });
  return { created: true, target, message: `created ${target}` };
}
