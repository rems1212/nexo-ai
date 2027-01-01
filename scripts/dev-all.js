import { spawn } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const commands = [
  { name: "server", cwd: path.join(root, "server"), command: process.platform === "win32" ? "npm.cmd" : "npm", args: ["run", "dev"] },
  { name: "client", cwd: path.join(root, "client"), command: process.platform === "win32" ? "npm.cmd" : "npm", args: ["run", "dev"] },
  { name: "local-agent", cwd: path.join(root, "local-agent"), command: process.platform === "win32" ? "npm.cmd" : "npm", args: ["run", "dev"] }
]

const children = commands.map(({ name, cwd, command, args }) => {
  const child = spawn(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32"
  })
  child.on("exit", code => {
    console.log(`[${name}] exited with code ${code}`)
  })
  return child
})

const stop = () => {
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  process.exit(0)
}

process.on("SIGINT", stop)
process.on("SIGTERM", stop)
