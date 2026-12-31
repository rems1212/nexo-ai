import { execFile } from "node:child_process"

const launch = (args) => new Promise((resolve, reject) => {
  execFile("open", args, { shell: false }, error => error ? reject(error) : resolve())
})

export const openSystemLocation = async (kind, target) => {
  if (kind === "recycle_bin") throw new Error("Recycle Bin is not available on macOS.")
  await launch([target])
}

export const openFileLocation = async (target) => {
  await launch(["-R", target])
}
