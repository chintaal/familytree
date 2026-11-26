import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import { test } from "node:test";
import { acquireDatabaseLock } from "../src/services/lock.ts";
import { removeTestWorkspace } from "../../e2e/workspace.ts";
import { migrate, SCHEMA_VERSION } from "../src/db/migrations.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const node = process.execPath;

test("backup and restore CLIs recover a complete database and refuse invalid or live replacements", () => {
  const directory = mkdtempSync(join(tmpdir(), "ft-operations-"));
  const database = join(directory, "family.sqlite"),
    backups = join(directory, "backups");
  const env = { ...process.env, FT_DB_PATH: database, FT_BACKUP_DIR: backups };
  const run = (args: string[]) =>
    execFileSync(node, ["--disable-warning=ExperimentalWarning", ...args], {
      cwd: root,
      env,
      encoding: "utf8",
    });
  const endpoint = new URL("../src/app.ts", import.meta.url).href,
    repository = new URL("../src/db/db.ts", import.meta.url).href;
  const seed = `
    const {createApp}=await import(${JSON.stringify(endpoint)});
    const {db}=await import(${JSON.stringify(repository)});
    const app=createApp();
    async function post(path, body) {
      const r=await app.request('/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(r.status!==201)throw new Error(await r.text());
      return r.json();
    }
    const person=await post('/persons',{name:'Restore fixture',dob:'1980',place:'Pune'});
    const data=new FormData();
    data.set('file',new File(['original document'],'register.txt'));
    const upload=await app.request('/api/persons/'+person.pid+'/attachments',{method:'POST',body:data});
    if(upload.status!==201)throw new Error(await upload.text());
    const attachment=await upload.json();
    const source=await post('/sources',{title:'Register',attachmentId:attachment.id});
    await post('/persons/'+person.pid+'/citations',{claim:'dob',claimValue:'1980',sourceId:source.id,locator:'Page 7'});
    db().close();
  `;
  try {
    run(["--input-type=module", "-e", seed]);
    run(["server/scripts/backup.ts"]);
    const original = join(backups, readdirSync(backups)[0]);
    const d = new DatabaseSync(database);
    d.exec("UPDATE person SET name='Later edit'; DELETE FROM genealogy_source");
    d.close();
    run(["server/scripts/restore-backup.ts", original]);
    const restored = new DatabaseSync(database, { readOnly: true });
    assert.equal(restored.prepare("SELECT name FROM person").get()?.name, "Restore fixture");
    assert.equal(
      restored
        .prepare(
          `SELECT s.title, c.locator, CAST(b.bytes AS TEXT) AS content
           FROM citation c JOIN genealogy_source s ON s.id=c.source_id
           JOIN attachment a ON a.id=s.attachment_id JOIN file_blob b ON b.hash=a.hash`,
        )
        .get()?.content,
      "original document",
    );
    assert.equal(restored.prepare("SELECT locator FROM citation").get()?.locator, "Page 7");
    assert.equal(restored.prepare("SELECT count(*) AS n FROM change_history").get()?.n, 4);
    assert.equal(restored.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok");
    restored.close();
    assert.ok(readdirSync(backups).some((n) => n.startsWith("familytree-before-restore")));
    const corrupt = join(directory, "broken.sqlite");
    writeFileSync(corrupt, "not a database");
    const before = readFileSync(database);
    const failed = spawnSync(node, ["server/scripts/restore-backup.ts", corrupt], {
      cwd: root,
      env,
      encoding: "utf8",
    });
    assert.notEqual(failed.status, 0);
    assert.deepEqual(readFileSync(database), before);
    const release = acquireDatabaseLock(database);
    try {
      const live = spawnSync(node, ["server/scripts/restore-backup.ts", original], {
        cwd: root,
        env,
        encoding: "utf8",
      });
      assert.notEqual(live.status, 0);
      assert.match(live.stderr, /Database is in use/);
      const importLive = spawnSync(node, ["server/scripts/import-xlsm.ts"], {
        cwd: root,
        env,
        encoding: "utf8",
      });
      assert.notEqual(importLive.status, 0);
      assert.match(importLive.stderr, /Database is in use/);
    } finally {
      release();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("opening a v1 database and restoring a v1 backup preserve old history and data", () => {
  const directory = mkdtempSync(join(tmpdir(), "ft-migration-"));
  const database = join(directory, "family.sqlite");
  const backup = join(directory, "legacy.sqlite");
  const env = { ...process.env, FT_DB_PATH: database, FT_BACKUP_DIR: join(directory, "backups") };
  const run = (args: string[]) => execFileSync(node, args, { cwd: root, env, encoding: "utf8" });
  try {
    const legacy = new DatabaseSync(database);
    legacy.exec(readFileSync(new URL("../src/db/schema.sql", import.meta.url), "utf8"));
    legacy.exec(`
      PRAGMA user_version=1;
      INSERT INTO person(pid,name,dob) VALUES ('LEGACY','Before edit','1980');
      INSERT INTO file_blob VALUES ('hash',X'4142');
      INSERT INTO attachment VALUES ('file','LEGACY','note.txt','text/plain',2,'','hash','2026');
      INSERT INTO source_template(filename,bytes) VALUES ('template.xlsm', X'0102');
    `);
    const snapshot = Object.fromEntries(
      [
        "person",
        "marriage",
        "media",
        "attachment",
        "app_meta",
        "source_template",
        "import_run",
        "place_location",
      ].map((table) => [
        table,
        legacy
          .prepare(`SELECT * FROM ${table}`)
          .all()
          .map((row) =>
            Object.fromEntries(
              Object.entries(row).map(([key, value]) => [
                key,
                value instanceof Uint8Array
                  ? { base64: Buffer.from(value).toString("base64") }
                  : value,
              ]),
            ),
          ),
      ]),
    );
    legacy
      .prepare("INSERT INTO change_history(at,summary,snapshot) VALUES ('2026','Legacy edit',?)")
      .run(gzipSync(JSON.stringify(snapshot)));
    legacy.exec("UPDATE person SET name='After edit'");
    legacy.prepare("VACUUM INTO ?").run(backup);
    legacy.close();
    const backupBytes = readFileSync(backup);
    const exercise = `
      import assert from 'node:assert/strict';
      import {db} from './server/src/db/db.ts';
      import {restoreBefore, history, change} from './server/src/db/history.ts';
      const d=db();
      assert.equal(d.prepare('PRAGMA user_version').get().user_version, ${SCHEMA_VERSION});
      assert.equal(d.prepare('SELECT name FROM person').get().name, 'After edit');
      change('New evidence', () => d.exec(\`
        INSERT INTO genealogy_source VALUES ('s','Register','','file');
        INSERT INTO citation VALUES ('c','LEGACY','dob','s','Entry 6','');
      \`));
      restoreBefore(1);
      assert.equal(d.prepare('SELECT name FROM person').get().name, 'Before edit');
      assert.equal(d.prepare('SELECT count(*) AS n FROM citation').get().n, 0);
      assert.equal(d.prepare('SELECT count(*) AS n FROM genealogy_source').get().n, 0);
      assert.equal(d.prepare('SELECT hex(bytes) AS value FROM source_template').get().value, '0102');
      assert.equal(d.prepare('SELECT hex(bytes) AS value FROM file_blob JOIN attachment USING(hash)').get().value, '4142');
      restoreBefore(history()[0].id);
      assert.equal(d.prepare('SELECT locator FROM citation').get().locator, 'Entry 6');
      assert.equal(d.prepare('SELECT attachment_id FROM genealogy_source').get().attachment_id, 'file');
      assert.equal(d.prepare('SELECT name FROM person').get().name, 'After edit');
      d.close();
    `;
    run(["--input-type=module", "-e", exercise]);
    run(["server/scripts/restore-backup.ts", backup]);
    const installed = new DatabaseSync(database, { readOnly: true });
    assert.equal(installed.prepare("PRAGMA user_version").get()?.user_version, SCHEMA_VERSION);
    installed.close();
    run(["--input-type=module", "-e", exercise]);
    assert.deepEqual(readFileSync(backup), backupBytes);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("migrations upgrade unversioned files, roll back partial DDL and reject newer files", () => {
  const d = new DatabaseSync(":memory:");
  try {
    const baseline = readFileSync(new URL("../src/db/schema.sql", import.meta.url), "utf8").split(
      "-- Immutable file content",
    )[0];
    d.exec(
      `${baseline} INSERT INTO person(pid,name) VALUES ('P','Legacy'); CREATE TABLE citation (id TEXT);`,
    );
    assert.throws(() => migrate(d), /citation already exists/);
    assert.equal(d.prepare("PRAGMA user_version").get()?.user_version, 0);
    const table = d.prepare("SELECT name FROM sqlite_master WHERE name=?");
    assert.equal(table.get("genealogy_source"), undefined);
    assert.equal(table.get("attachment"), undefined);
    d.exec("DROP TABLE citation");
    migrate(d);
    migrate(d);
    assert.equal(d.prepare("SELECT name FROM person").get()?.name, "Legacy");
    assert.ok(table.get("attachment"));
    assert.equal(d.prepare("PRAGMA user_version").get()?.user_version, SCHEMA_VERSION);
    assert.equal(d.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
    d.exec(`PRAGMA user_version=${SCHEMA_VERSION + 1}`);
    assert.throws(() => migrate(d), /newer Family Tree version/);
    assert.equal(d.prepare("PRAGMA user_version").get()?.user_version, SCHEMA_VERSION + 1);
  } finally {
    d.close();
  }
});

test("test teardown never removes an unowned directory", () => {
  const directory = mkdtempSync(join(tmpdir(), "familytree-e2e-unowned-"));
  try {
    writeFileSync(join(directory, "sentinel"), "keep");
    removeTestWorkspace(directory, "wrong-owner");
    assert.ok(existsSync(resolve(directory, "sentinel")));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
