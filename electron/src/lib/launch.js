// What to do at start, and when the window comes back: attach to the difit server that runs,
// or start one. Pure functions; the probing and the spawning are in main.js.

// GET /api/server-info answers { app: 'difit', mode: 'multi', pid, ... } on the multi-session
// server only. With a pid, it must be the server of that pid.
export function isDifitMultiServer(info, pid) {
  return (
    typeof info === 'object' &&
    info !== null &&
    info.app === 'difit' &&
    info.mode === 'multi' &&
    (pid === undefined || info.pid === pid)
  );
}

// The result of asking a port: { error: code } or { status, body }.
export function classifyProbe(probe) {
  if (probe.error) {
    return probe.error === 'ECONNREFUSED' ? 'refused' : 'no-answer';
  }
  if (probe.status !== 200) {
    return 'other';
  }
  try {
    return isDifitMultiServer(JSON.parse(probe.body)) ? 'difit-multi' : 'other';
  } catch {
    return 'other';
  }
}

// The code of a failed request. localhost may fail as an AggregateError (IPv6 and IPv4) with no
// code of its own: its errors then count when they all share one.
export function probeErrorCode(error) {
  if (typeof error?.code === 'string') {
    return error.code;
  }
  const codes = Array.isArray(error?.errors) ? error.errors.map((one) => one?.code) : [];
  if (
    codes.length > 0 &&
    typeof codes[0] === 'string' &&
    codes.every((code) => code === codes[0])
  ) {
    return codes[0];
  }
  return 'ERROR';
}

// Signal 0 only asks: ESRCH says the process is gone; EPERM says it lives (another user's).
export function isProcessAlive(pid, kill = (target, signal) => process.kill(target, signal)) {
  try {
    kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== 'ESRCH';
  }
}

// state: the parsed server.json or null. probe: classifyProbe of the state's port.
// pidMatches: the server on that port is the one the state names.
// pidAlive: the process the state names lives (when it is not given, it is taken to live).
export function decideLaunch({ state, probe, pidMatches, pidAlive = true }) {
  if (!state) {
    return { action: 'start' };
  }
  if (!pidAlive) {
    return { action: 'start' };
  }
  if (probe === 'difit-multi' && pidMatches) {
    return { action: 'attach', origin: `http://${state.host}:${state.port}` };
  }
  // A process that lives but does not answer may be a busy server: a second one must not
  // be started on top of it.
  if (probe === 'no-answer') {
    return {
      action: 'error',
      key: 'server-not-answering',
      origin: `http://${state.host}:${state.port}`,
    };
  }
  // Nothing there, something else there, or another difit server there: the file is stale.
  return { action: 'start' };
}

const isWebUrl = (value) => {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

// `difit serve --background` prints { port, url, pid } once the server is ready.
export function parseServeOutput(output) {
  for (const line of output.split('\n').reverse()) {
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      continue;
    }
    if (
      typeof value === 'object' &&
      value !== null &&
      typeof value.port === 'number' &&
      typeof value.url === 'string' &&
      typeof value.pid === 'number' &&
      isWebUrl(value.url)
    ) {
      return { port: value.port, url: value.url, pid: value.pid };
    }
  }
  return null;
}
