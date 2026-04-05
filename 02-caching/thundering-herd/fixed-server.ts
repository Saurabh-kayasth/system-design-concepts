import express from 'express';
import type { Request, Response } from 'express';

const app = express();

// 1. Admission Control (Token Bucket)
class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(private capacity: number, private refillRate: number) {
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  public tryConsume(): boolean {
    const now = Date.now();
    const gained = ((now - this.lastRefill) / 1000) * this.refillRate;
    this.tokens = Math.min(this.capacity, this.tokens + gained);
    this.lastRefill = now;

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
}

// 2. Database Connection Pool
class DatabasePool {
  private activeConnections = 0;
  constructor(private maxConnections: number) {}

  async acquireAndExecute<T>(queryFn: () => Promise<T>): Promise<T> {
    if (this.activeConnections >= this.maxConnections) {
      throw new Error("503: Database Busy");
    }
    this.activeConnections++;
    try {
      return await queryFn();
    } finally {
      this.activeConnections--;
    }
  }
}

const admissionControl = new TokenBucket(100, 50);
const dbPool = new DatabasePool(10);
const inFlightPromises = new Map<string, Promise<any>>();

app.get('/data/:resourceId', async (req: Request, res: Response) => {
  const resourceId = req.params.resourceId as string;

  // STEP 1: Admission Control
  if (!admissionControl.tryConsume()) {
    return res.status(429).json({ error: "Rate limit exceeded" });
  }

  // STEP 2: Request Collapsing
  if (inFlightPromises.has(resourceId)) {
    return res.json(await inFlightPromises.get(resourceId));
  }

  // STEP 3: Execute through Pool
  const fetchTask = dbPool.acquireAndExecute(async () => {
    // Artificial 500ms Database Latency
    return new Promise(res => setTimeout(() => res({ id: resourceId, data: "Success" }), 500));
  }).finally(() => {
    inFlightPromises.delete(resourceId);
  });

  inFlightPromises.set(resourceId, fetchTask);

  try {
    const result = await fetchTask;
    res.json(result);
  } catch (err: any) {
    res.status(503).json({ error: err.message });
  }
});

app.listen(3000);
