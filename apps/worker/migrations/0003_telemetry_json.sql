-- Layer 2: Opt-in Deep Health JSON Telemetry stored on check rows
ALTER TABLE checks ADD COLUMN telemetry_json TEXT;
