import { spawn } from "node:child_process";
import { mkdir, open, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseEnv } from "node:util";
import { repositoryRoot, readLocalSupabaseStatus } from "./lib/local-supabase.mjs";
import {
  findDocker,
  readWorkerHeartbeat,
  workerHeartbeatName,
  workerStopName,
} from "./lib/local-service-status.mjs";

const runtime = path.join(repositoryRoot, ".talence");
const heartbeatPath = path.join(runtime, workerHeartbeatName);
const stopPath = path.join(runtime, workerStopName);
const lockPath = path.join(runtime, "worker-start.lock");
const logPath = path.join(runtime, "integration-worker.log");

async function main() {
  await mkdir(runtime, { recursive: true });
  if (process.argv.includes("--stop")) {
    if (await readWorkerHeartbeat(repositoryRoot)) {
      await writeFile(stopPath, "stop\n");
      console.log("Integration worker will stop after its current job completes.");
    } else console.log("Integration worker is already offline.");
    return;
  }

  let lock;
  const lockDeadline = Date.now() + 25_000;
  while (!lock) {
    if (await readWorkerHeartbeat(repositoryRoot)) {
      console.log("Integration worker is already online.");
      return;
    }
    try {
      lock = await open(lockPath, "wx");
      await lock.writeFile(JSON.stringify({ pid: process.pid }));
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      // Reclaim exited owners; a slow live startup must never create a duplicate.
      try {
        const owner = JSON.parse(await readFile(lockPath, "utf8"));
        if (Number.isSafeInteger(owner.pid) && owner.pid > 0) {
          try {
            process.kill(owner.pid, 0);
          } catch (ownerError) {
            if (ownerError.code === "ESRCH") {
              await unlink(lockPath);
              continue;
            }
          }
        }
      } catch (lockError) {
        if (lockError.code === "ENOENT") continue;
      }
      if (Date.now() >= lockDeadline)
        throw new Error("Another integration worker startup is still pending. Retry shortly.");
      await delay(250);
    }
  }

  try {
    const env = { ...process.env };
    try {
      const configured = parseEnv(
        await readFile(path.join(repositoryRoot, "services/catalog-worker/.env.local"), "utf8"),
      );
      for (const [name, value] of Object.entries(configured)) {
        if (name.startsWith("TALENCE_") && value.trim() && !env[name]) env[name] = value;
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const docker = await findDocker();
    process.env.PATH = `${path.dirname(docker)}${path.delimiter}${process.env.PATH ?? ""}`;
    // This launcher always targets this repository's existing local database.
    env.TALENCE_DATABASE_URL = readLocalSupabaseStatus().databaseUrl;
    env.TALENCE_CATALOG_USER_AGENT ||=
      "Talence-Catalog-Worker (+https://github.com/NobleHalcyon/talence-platform)";
    env.PYTHONUNBUFFERED = "1";
    const python = path.join(
      repositoryRoot,
      process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python",
    );
    await stat(python).catch(() => {
      throw new Error("Worker Python environment is missing. Run scripts/setup-python.ps1 first.");
    });
    await unlink(heartbeatPath).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    await unlink(stopPath).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    const log = await open(logPath, "a");
    try {
      const child = spawn(
        python,
        [
          "-m",
          "talence_catalog",
          "work-queue",
          "--watch",
          "--limit",
          "1",
          "--heartbeat-file",
          heartbeatPath,
        ],
        {
          cwd: repositoryRoot,
          env,
          detached: true,
          windowsHide: true,
          stdio: ["ignore", log.fd, log.fd],
        },
      );
      let spawnError;
      child.on("error", (error) => {
        spawnError = error;
      });
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        if (spawnError || child.exitCode !== null)
          throw new Error(`Integration worker failed to start. See ${logPath}`);
        if (await readWorkerHeartbeat(repositoryRoot)) {
          child.unref();
          console.log(`Integration worker is online. Log: ${logPath}`);
          return;
        }
        await delay(250);
      }
      child.kill();
      throw new Error(`Integration worker did not become ready. See ${logPath}`);
    } finally {
      await log.close();
    }
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
