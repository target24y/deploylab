import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 7, title: 'Persistent storage and databases', icon: '💾', blurb: 'Keep your data when containers are replaced, and protect it during updates.',
  lessons: [
    { id: '7.1', title: 'Why container storage is temporary: volumes and bind mounts', level: 'Beginner', time: 16, diagram: 'volumes',
      objectives: ['Explain why data written in a container can disappear', 'Compare named volumes and bind mounts', 'Choose the right one'],
      sections: [
        { h: 'The disposable container', html: h`<p>A container's own filesystem is a thin writable layer that exists only as long as the container does. <code>docker rm</code>, or <code>docker compose up</code> recreating it after an update, <strong>deletes it</strong>. Containers are meant to be disposable; <strong>data must live outside them</strong>.</p><p>Try it in the <em>Data that survives</em> lab: the visit counter restarts at 1 without a volume.</p>` },
        { h: 'Two ways to persist', html: h`<table><tr><th></th><th>Named volume</th><th>Bind mount</th></tr><tr><td>Syntax</td><td><code>-v appdata:/data</code></td><td><code>-v /srv/app/data:/data</code></td></tr><tr><td>Managed by</td><td>Docker (under /var/lib/docker/volumes)</td><td>You (any host folder)</td></tr><tr><td>Best for</td><td>Databases, app state</td><td>Config files, code in development, uploads you want to access directly</td></tr><tr><td>Ownership issues</td><td>Rare</td><td>Common: host UID must match container user</td></tr><tr><td>Backups</td><td>Use a helper container or <code>docker run --rm -v</code></td><td>Plain file copy</td></tr></table><p>Rule of thumb: <strong>named volume for data the app owns, bind mount for files you edit.</strong> A path starting with <code>/</code> or <code>./</code> is a bind mount; a bare name is a volume.</p>` },
      ],
      terms: [['Volume', 'Docker-managed storage that outlives containers.'], ['Bind mount', 'A host path mounted into a container.'], ['Writable layer', 'Per-container, deleted with it.']],
      mistakes: ['Storing the database inside the container.', 'down -v on production.', 'Anonymous volumes that nobody can find later.'],
      quiz: [{ q: 'Which survives docker rm?', o: ['Files in the container layer', 'A named volume', 'Environment variables', 'The container name'], a: 1, why: 'Volumes are separate objects.' }, { q: 'Which is a bind mount?', o: ['-v data:/data', '-v /srv/app:/data', '--volume-driver', '-p 80:80'], a: 1, why: 'A host path starting with / is a bind mount.' }],
      summary: ['Container layer = temporary.', 'Named volumes for app data; bind mounts for files you manage.', 'down -v deletes volumes.'],
      refs: refs('volumes', 'bind'), lab: 'volumes' },
    { id: '7.2', title: 'SQLite, database containers, uploads and file ownership', level: 'Intermediate', time: 18,
      objectives: ['Persist a SQLite file', 'Run PostgreSQL with a volume and healthcheck', 'Fix "unable to open database file" ownership problems'],
      sections: [
        { h: 'SQLite', html: h`<p>SQLite stores everything in one file. Put it in a mounted directory (<code>/data/app.db</code>) and mount a volume there. Run <strong>one</strong> app process per SQLite file where possible, and do not place it on network filesystems.</p>` },
        { h: 'Database containers', html: h`<p>For several writers or larger apps use PostgreSQL. Official image rules: set <code>POSTGRES_PASSWORD</code> (otherwise it refuses to start), mount a volume at <code>/var/lib/postgresql/data</code> (for <code>postgres:16</code>), pin the major version (upgrading across majors needs a dump/restore), and never publish port 5432 to the internet.</p>` },
        { h: 'Uploaded media', html: h`<p>User uploads must also be on a volume or bind mount (for example <code>/data/uploads</code>), otherwise every deployment deletes them. Large media is often better in object storage.</p>` },
        { h: 'File ownership', html: h`<p>A container user has a numeric UID (our image uses <code>10001</code>). A bind-mounted host folder owned by <code>root</code> is not writable by it: the app fails with <em>unable to open database file</em> or <em>Permission denied</em>. Fix on the host:</p><pre data-lang="bash">ls -ln data               # -n shows numeric owners
sudo chown -R 10001:10001 data</pre><p>Do not "fix" it with <code>chmod 777</code>. Try the <em>bind-mount ownership</em> scenario in the troubleshooting labs.</p>` },
      ],
      terms: [['UID', 'Numeric user id; containers use numbers, not names, on the host.'], ['pg_isready', 'PostgreSQL tool that checks if the server accepts connections.']],
      mistakes: ['Missing POSTGRES_PASSWORD.', 'Publishing the DB port.', 'Mounting an empty host folder over data you needed.'],
      quiz: [{ q: 'Postgres container exits immediately with a password message. Fix?', o: ['Publish 5432', 'Set POSTGRES_PASSWORD', 'Use :latest', 'Remove the volume'], a: 1, why: 'The image requires it for initialisation.' }, { q: 'Bind mount owned by root, app runs as UID 10001. Symptom?', o: ['Faster writes', 'Permission denied / unable to open database file', 'Image rebuild', 'Nothing'], a: 1, why: 'The app user cannot write to a root-owned directory.' }],
      summary: ['SQLite: one file on a volume.', 'Postgres: password, volume, pinned major version, unpublished port.', 'Match numeric ownership on bind mounts.'],
      refs: refs('volumes', 'pgDump', 'sqliteBackup'), lab: 't-persist' },
    { id: '7.3', title: 'Backup, restore, safe migrations, preventing data loss', level: 'Intermediate', time: 18,
      objectives: ['Back up and restore a named volume', 'Use the right backup method for SQLite and Postgres', 'List the habits that prevent accidental loss'],
      sections: [
        { h: 'Backing up a volume', html: h`<pre data-lang="bash"># backup: a throwaway container mounts the volume and your folder
docker run --rm -v appdata:/data -v "$PWD":/backup alpine tar czf /backup/appdata.tgz -C /data .
# restore into a (new) volume
docker run --rm -v appdata:/data -v "$PWD":/backup alpine tar xzf /backup/appdata.tgz -C /data</pre><p>Stop the writer (or use the database's own dump tool) for a consistent copy. SQLite offers an online backup: <code>sqlite3 app.db ".backup 'copy.db'"</code>. PostgreSQL: <code>pg_dump</code>/<code>pg_dumpall</code>. Copy backups <strong>off the server</strong> (another machine or storage), and <strong>practise a restore</strong>: a backup you never restored is a hope, not a backup.</p>` },
        { h: 'Safe migrations', html: h`<ol><li>Back up and verify the backup file exists and is not empty.</li><li>Read the migration, try it on a copy first.</li><li>Apply during a quiet moment; keep the old image tag for rollback.</li><li>Check <code>logs</code> and a real request afterwards.</li></ol>` },
        { h: 'Preventing accidental loss', html: h`<ul><li>Never run <code>docker compose down -v</code>, <code>docker volume prune -a</code>, <code>docker system prune --volumes</code> without reading the prompt.</li><li>Name volumes explicitly so you recognise them.</li><li>Snapshots from the provider are an extra layer, not a replacement.</li><li>Keep a written restore procedure.</li></ul>` },
      ],
      terms: [['Snapshot', 'Provider copy of the whole disk.'], ['Dump', 'Logical export of a database.'], ['RPO/RTO', 'How much data you can lose / how fast you must recover.']],
      mistakes: ['Backups stored only on the same disk.', 'Never testing restore.', 'Copying a database file while it is being written.'],
      quiz: [{ q: 'What makes a backup trustworthy?', o: ['It exists', 'You have restored it successfully', 'It is big', 'It is recent'], a: 1, why: 'Only a tested restore proves it.' }, { q: 'Which command can delete named volumes by accident?', o: ['docker compose down -v', 'docker ps', 'docker logs', 'docker compose up'], a: 0, why: '-v removes volumes.' }],
      summary: ['tar via helper container, or native dump tools.', 'Off-server copies and tested restores.', 'Read prune/down -v prompts.'],
      refs: refs('volumes', 'sqliteCli', 'pgDump'), lab: 'volumes' },
  ],
};
