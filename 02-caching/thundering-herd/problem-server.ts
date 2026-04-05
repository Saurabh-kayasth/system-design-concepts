import express from 'express';
import type { Request, Response } from 'express';

const app = express();
const port = 3000;

interface ResourceData {
  id: string;
  payload: string;
  timestamp: number;
}

let dbHits = 0;
let requestCount = 0;

// Simulated Heavy DB Call
const fetchFromDatabase = (id: string): Promise<ResourceData> => {
  return new Promise((resolve) => {
    // Artificial 500ms delay to simulate a slow query
    setTimeout(() => {
      dbHits++;
      resolve({
        id,
        payload: "Expensive Database Result",
        timestamp: Date.now()
      });
    }, 500);
  });
};

/**
 * THE VULNERABLE ENDPOINT
 * Every request that hits this endpoint immediately calls fetchFromDatabase.
 * In a Thundering Herd scenario, 10,000 concurrent users = 10,000 DB queries.
 */
app.get('/vulnerable/:id', async (req: Request, res: Response) => {
  requestCount++;
  const resourceId = req.params.id as string;

  try {
    // No "in-flight" check. Straight to the DB.
    const data = await fetchFromDatabase(resourceId);
    res.json(data);
  } catch (error) {
    res.status(500).send("Database Overload/Error");
  }
});

app.get('/stats', (_req: Request, res: Response) => {
  res.json({ 
    incomingRequests: requestCount, 
    databaseQueries: dbHits 
  });
});

app.listen(port, () => {
  console.log(`Vulnerable TS Server running at http://localhost:${port}`);
});