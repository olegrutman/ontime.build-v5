# Phone app rules
- The native phone app lives in expo/ and reaches data only through typed operations under src/routes/api/public/ (never direct table reads), because installed builds keep calling the shapes they shipped with; the old Capacitor wrapper (android/, ios/) is not the phone app.
- Photos go through a typed operation as base64 JPEG shrunk to fit the 1 MB request limit, never a direct phone upload to storage; camera modules load optionally, and the picker plugin keeps the microphone off until a feature records sound.
