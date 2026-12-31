export const toolEvent = ({
 id,
 name,
 status,
 durationMs,
 input,
 output
})=>({
 type:"tool",
 id,
 name,
 status,
 durationMs,
 input,
 output
})

export const approvalEvent = ({
 id,
 action,
 reason,
 expiresInSeconds=300
})=>({
 type:"approval_required",
 id,
 action,
 reason,
 expiresInSeconds
})
