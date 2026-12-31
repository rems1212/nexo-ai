import assert from "node:assert/strict"
import { detectLocalIntent } from "../services/localIntent.js"

const cases=[
 ["recycle bin open kar",{kind:"system",target:"recycle_bin",confidence:"high"}],
 ["pictures khol",{kind:"system",target:"pictures",confidence:"high"}],
 ["open downloads",{kind:"system",target:"downloads",confidence:"high"}],
 ["open file report.pdf",{kind:"file",target:"report.pdf",confidence:"medium"}],
 ["open file ../secret.txt",null],
 ["open file C:\\secret.txt",null],
 ["open file report.pdf && calc",null],
 ["Tell me about downloads",null]
]

for(const [message,expected] of cases){
 const actual=detectLocalIntent(message)
 if(!expected){
  assert.equal(actual,null,`Expected no intent: ${message}`)
 }else{
  assert.equal(actual?.kind,expected.kind)
  assert.equal(actual?.target,expected.target)
  assert.equal(actual?.confidence,expected.confidence)
 }
}

console.log(`Local intent verification passed (${cases.length} cases).`)
