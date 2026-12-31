import { lstatSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const exists = (path: string) => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

/**
 * The project that `start` belongs to: the nearest folder upwards that has `.handoff/`. The search ends at the
 * top of the Git repository. Returns `start` when there is none, so that messages name the current folder.
 */
export function findRoot(start = "."): string {
  const from = resolve(start);
  // `validate` also accepts a folder that holds roles.yaml itself, such as a template.
  if (exists(join(from, "roles.yaml")) && basename(from) !== ".handoff") return from;
  for (let dir = from; ; dir = dirname(dir)) {
    if (exists(join(dir, ".handoff"))) return dir;
    if (exists(join(dir, ".git")) || dirname(dir) === dir) return from;
  }
}
