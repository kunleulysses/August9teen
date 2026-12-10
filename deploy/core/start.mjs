// Keep the Node entry point distinct from the compiled module. Some original
// modules compare import.meta.url to argv[1] to protect their standalone CLIs.
import './core.mjs';
