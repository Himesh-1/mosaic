// Connectivity detector with actual backend health probing

type ConnectivityListener = (isOnline: boolean) => void;

class ConnectivityMonitor {
  private isOnline: boolean = typeof window !== "undefined" ? navigator.onLine : true;
  private listeners: Set<ConnectivityListener> = new Set();
  private probeTimer: NodeJS.Timeout | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => this.handleBrowserOnline());
      window.addEventListener("offline", () => this.handleBrowserOffline());
      // Probe periodically every 30 seconds
      this.probeTimer = setInterval(() => this.probeBackend(), 30000);
    }
  }

  public getStatus(): boolean {
    return this.isOnline;
  }

  public subscribe(listener: ConnectivityListener): () => void {
    this.listeners.add(listener);
    listener(this.isOnline);
    return () => this.listeners.delete(listener);
  }

  private handleBrowserOnline() {
    // navigator.onLine is just a hint; probe backend to be sure
    this.probeBackend();
  }

  private handleBrowserOffline() {
    this.updateStatus(false);
  }

  public async probeBackend(): Promise<boolean> {
    if (typeof window === "undefined") return true;
    if (!navigator.onLine) {
      this.updateStatus(false);
      return false;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch("/api/v1/health", {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timeoutId);

      const reachable = res.ok;
      this.updateStatus(reachable);
      return reachable;
    } catch {
      this.updateStatus(false);
      return false;
    }
  }

  private updateStatus(newStatus: boolean) {
    if (this.isOnline !== newStatus) {
      this.isOnline = newStatus;
      this.listeners.forEach((fn) => fn(this.isOnline));
    }
  }
}

export const connectivityMonitor = new ConnectivityMonitor();
