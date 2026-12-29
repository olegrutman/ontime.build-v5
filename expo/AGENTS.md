# Phone app rules
- The native phone app lives in expo/ and reaches data only through typed operations under src/routes/api/public/ (never direct table reads), because installed builds keep calling the shapes they shipped with; the old Capacitor wrapper (android/, ios/) is not the phone app.
- Photos go through a typed operation as base64 JPEG shrunk to fit the 1 MB request limit, never a direct phone upload to storage; camera modules load optionally, and the picker plugin keeps the microphone off until a feature records sound.
- Voice notes are mono 24 kbps recordings capped at 3 minutes so the base64 fits the 1 MB request limit; the microphone purpose text is set on both the expo-audio and expo-image-picker plugins, because a false on either removes it.
