// The page the window shows when the server cannot be reached or started: what happened,
// what to do, and a button to try again (preload.cjs wires the button).

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const BUILD_STEPS = (dir) => [
  `cd ${dir}`,
  'pnpm install --frozen-lockfile',
  'pnpm run build',
  'Then press Retry.',
];

const INFO = {
  'no-repo-dir': () => ({
    title: 'The difit clone is not set',
    cause: 'The app runs the CLI of a local difit clone, and does not know where it is.',
    steps: [
      'Set the DIFIT_REPO_DIR environment variable to the clone, then start the app again,',
      'or build the app again with DIFIT_REPO_DIR set (it is written to difit-repo.json in the app).',
    ],
  }),
  'repo-missing': ({ dir }) => ({
    title: 'The difit clone was not found',
    cause: `The folder ${dir} does not exist.`,
    steps: [
      'Set DIFIT_REPO_DIR to the folder of the difit clone, then start the app again,',
      'or build the app again with DIFIT_REPO_DIR set.',
    ],
  }),
  'cli-missing': ({ dir, cli }) => ({
    title: 'difit is not built',
    cause: `${cli} was not found in ${dir}.`,
    steps: BUILD_STEPS(dir),
  }),
  'start-failed': ({ detail }) => ({
    title: 'The difit server did not start',
    cause: `difit serve --background failed: ${detail || 'no reason was given'}`,
    steps: [
      'Run the same command in a terminal to see the error: node dist/cli/index.js serve',
      'Then press Retry.',
    ],
  }),
  'server-not-answering': ({ origin }) => ({
    title: 'The difit server does not answer',
    cause: `The server recorded in server.json (${origin}) is running but did not answer in time.`,
    steps: [
      'Wait a moment and press Retry.',
      'If it stays like this, stop it with difit stop, then press Retry.',
    ],
  }),
  'server-stopped': () => ({
    title: 'The difit server stopped',
    cause: 'The server this window was showing no longer answers (for example after difit stop).',
    steps: ['Press Retry to start it again and come back to this page.'],
  }),
};

export function errorInfo(key, params = {}) {
  const make = INFO[key];
  if (make) {
    return make(params);
  }
  return {
    title: 'The app could not start',
    cause: params.detail ? String(params.detail) : 'An unexpected error happened.',
    steps: ['Press Retry.'],
  };
}

export function errorPageHtml(info) {
  const steps = info.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('\n      ');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'" />
    <title>difit</title>
    <style>
      body { font-family: -apple-system, system-ui, sans-serif; background: #0d1117; color: #f0f6fc; margin: 0; padding: 48px; }
      main { max-width: 640px; margin: 0 auto; }
      h1 { font-size: 20px; margin: 0 0 12px; }
      p { color: #c9d1d9; line-height: 1.5; }
      ol { color: #c9d1d9; line-height: 1.7; padding-left: 20px; }
      button { margin-top: 16px; padding: 6px 16px; font-size: 14px; color: #f0f6fc; background: #238636; border: 1px solid #30363d; border-radius: 6px; cursor: pointer; }
    </style>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(info.title)}</h1>
      <p>${escapeHtml(info.cause)}</p>
      <ol>
      ${steps}
      </ol>
      <button id="retry" type="button">Retry</button>
    </main>
  </body>
</html>
`;
}
