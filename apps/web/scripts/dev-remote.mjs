#!/usr/bin/env node
// Runs the dev server so other devices can open it over HTTPS: on your tailnet
// through `tailscale serve`, or on the local network with a self-signed
// certificate.
// usage: pnpm dev:tailnet | pnpm dev:lan

import { execFileSync, spawn } from "node:child_process"
import { createSocket } from "node:dgram"

const DEV_PORT = 3000
const mode = process.argv[2]

function fail(message) {
  console.error(`\ndev:${mode}: ${message}\n`)
  process.exit(1)
}

function tailnetHost() {
  let status
  try {
    status = JSON.parse(
      execFileSync("tailscale", ["status", "--json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    )
  } catch {
    fail("Tailscale isn't installed or running.")
  }
  if (status.BackendState !== "Running") {
    fail(`Tailscale is ${status.BackendState}, not Running. Connect it first.`)
  }
  const host = status.Self?.CertDomains?.[0]
  if (!host) {
    fail(
      "this tailnet has no HTTPS certificates. Enable MagicDNS and HTTPS at https://login.tailscale.com/admin/dns",
    )
  }
  return host
}

// Connecting a UDP socket sends no packets; it only selects the interface that
// holds the default route, whose address the socket then reports.
function lanAddress() {
  return new Promise((resolve) => {
    const socket = createSocket("udp4")
    socket.on("error", () => fail("no network connection."))
    socket.connect(53, "1.1.1.1", () => {
      resolve(socket.address().address)
      socket.close()
    })
  })
}

const children = []
const devEnv = { ...process.env }
let origin

if (mode === "lan") {
  origin = `https://${await lanAddress()}:${DEV_PORT}`
  devEnv.DEV_LAN = "1"
} else if (mode === "tailnet") {
  origin = `https://${tailnetHost()}`
  // Foreground serve: tailscaled drops this serve config when the process
  // exits. Own process group, since `tailscale` can be a shell wrapper.
  const serve = spawn("tailscale", ["serve", `http://localhost:${DEV_PORT}`], {
    stdio: ["ignore", "ignore", "inherit"],
    detached: true,
  })
  serve.on("exit", stop)
  children.push(serve)
} else {
  fail("usage: node scripts/dev-remote.mjs tailnet|lan")
}

// Process environment wins over the root .env: dotenv-cli and Vite never
// overwrite variables that are already set.
Object.assign(devEnv, {
  DEV_APP_ORIGIN: origin,
  BETTER_AUTH_URL: origin,
  VITE_SITE_ORIGIN: origin,
})

console.log(`\n  ➜  Open on your other device: ${origin}\n`)

// Own process group: signalling pnpm alone leaves Vite running. --strictPort
// fails fast instead of moving to a port the printed URL doesn't name.
const dev = spawn(
  "pnpm",
  ["run", "dev", "--port", String(DEV_PORT), "--strictPort"],
  {
    stdio: ["ignore", "inherit", "inherit"],
    detached: true,
    env: devEnv,
  },
)
children.push(dev)

function stop() {
  for (const child of children) {
    try {
      process.kill(-child.pid)
    } catch {
      // The group already exited.
    }
  }
}

dev.on("exit", (code) => {
  stop()
  process.exit(code ?? 0)
})
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, stop)
}
