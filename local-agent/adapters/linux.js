import { execFile } from "node:child_process"

const launch = (args) => new Promise((resolve, reject) => {
  execFile("xdg-open", args, { shell: false }, error => error ? reject(error) : resolve())
})

export const openSystemLocation = async (kind, target) => {
  if (kind === "recycle_bin") throw new Error("Recycle Bin is not available on Linux.")
  await launch([target])
}

export const openFileLocation = async (target) => {
  const parent = target.slice(0, Math.max(target.lastIndexOf("/"), 0))
  await launch([parent || "/"])
}
