import test from "node:test";
import assert from "node:assert/strict";
import { permitted, valid, script } from "./firewall.mjs";
test("only live public peers can be blocked", () => {
  const ip = "1.1.1.1";
  assert.equal(permitted("block", ip, [{ ip }], []), true);
  assert.equal(permitted("block", ip, [], []), false);
  assert.equal(permitted("block", ip, [{ ip }], [{ ip }]), false);
  assert.equal(permitted("unblock", ip, [], [{ ip }]), true);
  assert.equal(permitted("unblock", ip, [{ ip }], []), false);
  assert.equal(valid("2606:4700:4700::1111"), true);
  for (const bad of [
    "127.0.0.1",
    "10.0.0.1",
    "::1",
    "::ffff:127.0.0.1",
    "0.0.0.0/0",
    "*",
    "1.1.1.1;exit",
  ])
    assert.equal(valid(bad), false);
  assert.throws(() => script("block", "1.1.1.1'"));
});
test("manual blacklist works without an active peer and rejects duplicate or unsafe targets", () => {
  const v6 = "2606:4700:4700::1111";
  for (const ip of ["1.1.1.1", v6]) {
    assert.equal(permitted("blacklist", ip, [], []), true);
    assert.equal(permitted("block", ip, [], []), false);
    assert.equal(permitted("blacklist", ip, [], [{ ip }]), false);
    const command = script("blacklist", ip);
    assert.match(command, /New-NetFirewallRule -PolicyStore PersistentStore/);
    assert.match(command, /'Outbound','Inbound'/);
    assert.match(command, /-Action Block -Enabled True -Profile Any/);
  }
  assert.equal(
    permitted("blacklist", "2606:4700:4700:0:0:0:0:1111", [], [{ ip: v6 }]),
    false,
  );
  for (const ip of [
    "localhost",
    "192.168.1.1",
    "::1",
    "10.0.0.0/8",
    "*",
    "1.1.1.1;exit",
    "127.0.0.1",
  ]) {
    assert.equal(permitted("blacklist", ip, [], []), false);
  }
});
