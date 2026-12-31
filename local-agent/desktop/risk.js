const sensitivePatterns=[
 /password/i,/credential/i,/otp/i,/secret/i,/private key/i,/ssh/i,/wallet/i,/crypto/i,/bank/i,/payment/i,/card number/i,/delete/i,/remove/i,/uninstall/i,/format/i,/diskpart/i,/terminal/i,/cmd\.exe/i,/powershell/i,/registry/i,/sudo/i,/root/i
]

const blockedCombos=[
 "ctrl+alt+delete","alt+f4","ctrl+shift+escape","win+r","ctrl+l","ctrl+shift+i","ctrl+shift+j","cmd+q","cmd+option+esc","command+q","command+option+escape"
]

export const classifyAction=(action,target="",combo="")=>{
 const text=`${target} ${combo}`.toLowerCase()
 if(sensitivePatterns.some(pattern=>pattern.test(text))) return {risk:"blocked",reason:"Sensitive or destructive target blocked by default."}
 const normalized=combo.toLowerCase().replace(/\s+/g,"").replace(/command/g,"cmd").replace(/option/g,"alt")
 if(blockedCombos.includes(normalized)) return {risk:"blocked",reason:"Sensitive system key combo blocked by default."}
 if(["right_click","drag","drop"].includes(action)) return {risk:"high",reason:"High-risk mouse action requires explicit approval."}
 if(["key_combo","type","double_click"].includes(action)) return {risk:"medium",reason:"Keyboard/text action requires review."}
 if(["click","scroll","move"].includes(action)) return {risk:"low",reason:"Low-risk pointer action."}
 return {risk:"blocked",reason:"Unknown desktop action."}
}
