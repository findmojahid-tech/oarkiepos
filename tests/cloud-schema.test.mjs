import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const sql=fs.readFileSync("cloud/schema-draft.sql","utf8");
test("cloud schema enables RLS and restricts grants",()=>{
 for(const t of ["oarkie_workspaces","oarkie_memberships","oarkie_pending_changes"]){
  assert.ok(sql.includes("alter table public."+t+" enable row level security"),t+" missing RLS");
 }
 assert.ok(!/^\s*security\s+definer/im.test(sql.replace(/--[^\n]*/g,"")));
 assert.ok(!/grant\s+all\b/i.test(sql));
 assert.match(sql,/actor_user_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/where m\.workspace_id=oarkie_pending_changes\.workspace_id/);
});
test("members cannot change their own roles and events are append-only",()=>{
 assert.match(sql,/role='owner' and active/);
 assert.doesNotMatch(sql,/create policy\s+"[^"]+"\s+on public\.oarkie_memberships\s+for update/i);
 assert.doesNotMatch(sql,/create policy\s+"[^"]+"\s+on public\.oarkie_pending_changes\s+for update/i);
 assert.match(sql,/primary key \(workspace_id,operation_id\)/);
});
