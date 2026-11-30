import { neon } from "@neondatabase/serverless";

// A borrowed car often comes with its own driver, who is not on the Drivers page.
// His name and phone live on the booking line. The columns are added once, safely, the first time they are needed.
let done: Promise<void> | null = null;
export function ensureOutsideDriverColumns(): Promise<void> {
  if (!done) {
    const sql = neon(process.env.DATABASE_URL!);
    done = (async () => {
      await sql`ALTER TABLE booking_vehicles ADD COLUMN IF NOT EXISTS borrowed_driver_name TEXT`;
      await sql`ALTER TABLE booking_vehicles ADD COLUMN IF NOT EXISTS borrowed_driver_phone TEXT`;
    })().catch((e) => { done = null; throw e; });
  }
  return done;
}
