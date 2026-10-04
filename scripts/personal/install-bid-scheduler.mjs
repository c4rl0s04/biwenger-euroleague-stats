#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const label = 'com.carlos.biwenger-bid-probe';
const agentPath = join(homedir(), 'Library', 'LaunchAgents', `${label}.plist`);
const scriptPath = join(dirname(fileURLToPath(import.meta.url)), 'biwenger-bid-probe.mjs');
const nodePath = process.execPath;
const escapeXml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

await mkdir(dirname(agentPath), { recursive: true });
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array>
    <string>${escapeXml(nodePath)}</string>
    <string>${escapeXml(scriptPath)}</string>
    <string>--run-due</string>
  </array>
  <key>StartInterval</key><integer>60</integer>
  <key>StandardOutPath</key><string>${escapeXml(join(homedir(), 'Library', 'Logs', 'biwenger-bid-probe.log'))}</string>
  <key>StandardErrorPath</key><string>${escapeXml(join(homedir(), 'Library', 'Logs', 'biwenger-bid-probe-error.log'))}</string>
</dict></plist>
`;
await writeFile(agentPath, plist, { mode: 0o600 });
const domain = `gui/${process.getuid()}`;
try {
  execFileSync('launchctl', ['bootout', domain, agentPath], { stdio: 'ignore' });
} catch {
  // The agent may not be loaded yet.
}
execFileSync('launchctl', ['bootstrap', domain, agentPath], { stdio: 'inherit' });
console.log(`Programador instalado: ${agentPath}`);
