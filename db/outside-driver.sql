-- Re-runnable. Lets a booking line carry a driver who is not on the Drivers page (a borrowed car with its own driver).
ALTER TABLE booking_vehicles ADD COLUMN IF NOT EXISTS borrowed_driver_name TEXT;
ALTER TABLE booking_vehicles ADD COLUMN IF NOT EXISTS borrowed_driver_phone TEXT;
