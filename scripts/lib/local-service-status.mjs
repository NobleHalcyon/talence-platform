import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
export const workerHeartbeatName = "integration-worker.json";
export const workerStopName = "integration-worker.stop";

export async function findPlatformRoot(cwd = process.cwd()) {
  for (const candidate of [cwd, path.resolve(cwd, "../..")]) {
    try {
      const pkg = JSON.parse(await readFile(path.join(candidate, "package.json"), "utf8"));
      if (pkg.name === "talence-platform") return candidate;
    } catch {
      // Next runs from apps/web; the CLI runs from the repository root.
    }
  }
  throw new Error("Talence repository not found.");
}

export async function findDocker() {
  if (process.platform === "win32") {
    const candidates = [
      [process.env.LOCALAPPDATA, "Programs/DockerDesktop/resources/bin/docker.exe"],
      [process.env.LOCALAPPDATA, "Programs/Docker/resources/bin/docker.exe"],
      [process.env.ProgramFiles, "Docker/Docker/resources/bin/docker.exe"],
    ];
    for (const [base, suffix] of candidates) {
      if (!base) continue;
      const candidate = path.join(base, suffix);
      try {
        await access(candidate);
        return candidate;
      } catch {
        // Fall back to the next supported installation, then PATH.
      }
    }
    return "docker.exe";
  }
  return "docker";
}

export function isLiveHeartbeat(value, now = Date.now(), isAlive = processAlive) {
  if (!value || value.schema_version !== 1 || !Number.isSafeInteger(value.pid) || value.pid <= 0)
    return false;
  if (typeof value.heartbeat_at !== "string") return false;
  const age = now - Date.parse(value.heartbeat_at);
  return Number.isFinite(age) && age >= -5_000 && age <= 20_000 && isAlive(value.pid);
}

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function readWorkerHeartbeat(root) {
  try {
    const value = JSON.parse(
      await readFile(path.join(root, ".talence", workerHeartbeatName), "utf8"),
    );
    return isLiveHeartbeat(value) ? value : null;
  } catch {
    return null;
  }
}

export function containersReady(output) {
  try {
    const states = output
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));
    return (
      states.length === 5 &&
      states.every(
        (state) =>
          state.Running === true &&
          !state.Paused &&
          !state.Restarting &&
          (!state.Health || state.Health.Status === "healthy"),
      )
    );
  } catch {
    return false;
  }
}

export async function readLocalServiceStatus(root) {
  const docker = await findDocker();
  const options = { timeout: 2_500, windowsHide: true, maxBuffer: 64 * 1024 };
  const [engine, containers, heartbeat] = await Promise.allSettled([
    execute(docker, ["info", "--format", "{{.ServerVersion}}"], options),
    execute(
      docker,
      [
        "inspect",
        "--format",
        "{{json .State}}",
        ...["db", "auth", "rest", "storage", "kong"].map(
          (service) => `supabase_${service}_talence-platform`,
        ),
      ],
      options,
    ),
    readWorkerHeartbeat(root),
  ]);
  const dockerOnline = engine.status === "fulfilled" && Boolean(engine.value.stdout.trim());
  return {
    checked_at: new Date().toISOString(),
    docker: dockerOnline,
    supabase:
      dockerOnline && containers.status === "fulfilled" && containersReady(containers.value.stdout),
    worker: heartbeat.status === "fulfilled" && heartbeat.value !== null,
  };
}
