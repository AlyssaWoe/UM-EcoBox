// External integrations are authenticated and handled by the existing Java backend.
export default function handler(_req, res) { return res.status(410).json({ ok: false, error: 'Start the Java backend for this feature.' }); }
