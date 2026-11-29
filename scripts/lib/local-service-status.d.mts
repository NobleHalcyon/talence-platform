export interface LocalServiceStatus {
  checked_at: string;
  docker: boolean;
  supabase: boolean;
  worker: boolean;
}
export interface WorkerHeartbeat {
  schema_version: 1;
  pid: number;
  heartbeat_at: string;
}
export const workerHeartbeatName: string;
export const workerStopName: string;
export function findPlatformRoot(cwd?: string): Promise<string>;
export function findDocker(): Promise<string>;
export function isLiveHeartbeat(
  value: unknown,
  now?: number,
  isAlive?: (pid: number) => boolean,
): boolean;
export function readWorkerHeartbeat(root: string): Promise<WorkerHeartbeat | null>;
export function containersReady(output: string): boolean;
export function readLocalServiceStatus(root: string): Promise<LocalServiceStatus>;
