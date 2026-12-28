# Phone app rules
- The native phone app lives in expo/ and reaches data only through typed operations under src/routes/api/public/ (never direct table reads), because installed builds keep calling the shapes they shipped with; the old Capacitor wrapper (android/, ios/) is not the phone app.
