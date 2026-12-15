import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 10, title: 'Production operations', icon: '🛠️', blurb: 'Keep it running: updates, logs, monitoring, backups, rollbacks and secrets.',
  lessons: [
    { id: '10.1', title: 'Updates, rollbacks and logs', level: 'Intermediate', time: 18,
      objectives: ['Perform a safe application update', 'Roll back to a previous version', 'Read logs effectively'],
      sections: [
        { h: 'A safe update routine', html: h`<ol><li><strong>Backup</strong> the data (module 7). Confirm the file exists.</li><li>Note the current version: <code>git log --oneline -1</code> and <code>docker compose ps</code>.</li><li><code>git pull</code></li><li><code>docker compose up -d --build</code></li><li>Check <code>docker compose ps</code>, <code>docker compose logs --tail 50</code>, and <code>curl /health</code>.</li></ol><p>Compose recreates only changed services; named volumes are kept, so data survives (the final lab proves it).</p>` },
        { h: 'Rollback', html: h`<p>If the new version misbehaves, go back quickly:</p><pre data-lang="bash">git log --oneline            # find the previous commit
git checkout a1b2c3d         # or: git revert for a permanent undo
docker compose up -d --build
# registry workflow: pin the previous image tag in compose.yaml and
docker compose up -d</pre><p>Database migrations are the hard part: a code rollback cannot undo a schema change, which is why you backed up first. Tag images with version numbers (<code>flask-demo:1.0</code>, <code>:2.0</code>), not only <code>latest</code>.</p>` },
        { h: 'Logs', html: h`<pre data-lang="bash">docker compose logs -f --tail 100 web   # follow
docker logs --tail 200 CONTAINER
sudo journalctl -u docker --since "1 hour ago"   # host service log
sudo tail -n 50 /var/log/auth.log                # SSH logins</pre><p>Read from the <em>bottom up</em>, find the first error, not the last. Container logs grow without bound by default: configure a log size limit (<code>logging</code> options) on long-lived servers.</p>` },
      ],
      terms: [['Rollback', 'Return to a previously working version.'], ['Migration', 'Change to database structure or data.'], ['Immutable tag', 'A version tag that never changes.']],
      mistakes: ['Updating without a backup.', 'Only using :latest so nothing is roll-backable.', 'Ignoring log growth.'],
      quiz: [{ q: 'First step of an update?', o: ['git pull', 'Backup the data', 'docker system prune', 'Reboot'], a: 1, why: 'You must be able to recover.' }, { q: 'Why can a code rollback fail after a migration?', o: ['Git forgets', 'The database schema was changed and remains changed', 'Docker blocks it', 'DNS'], a: 1, why: 'Schema changes are not undone by switching code.' }],
      summary: ['Backup → pull → rebuild → verify.', 'Keep version tags to roll back.', 'Logs: find the first error.'],
      refs: refs('composeProd', 'dockerCli', 'gitClone'), lab: 'final' },
    { id: '10.2', title: 'Health, monitoring, disk usage and backups', level: 'Intermediate', time: 16,
      objectives: ['Monitor CPU, memory and disk', 'Free disk space safely', 'Schedule and test backups'],
      sections: [
        { h: 'What to watch', html: h`<pre data-lang="bash">docker compose ps            # health status
docker stats --no-stream     # per-container CPU / RAM
df -h                        # disk (alert at ~80-85%)
free -h
docker system df             # what Docker uses</pre><p>External uptime monitors (many free tiers exist) that call your <code>/health</code> URL tell you about outages before users do.</p>` },
        { h: 'Freeing disk space safely', html: h`<p>Old images and build cache pile up. <code>docker image prune</code> removes dangling images; <code>docker system prune -a</code> removes all unused images and stopped containers (it asks first). It does <strong>not</strong> touch named volumes unless you add <code>--volumes</code>. On a shared server read the prompt: another project's stopped containers count as "unused".</p>` },
        { h: 'Backups', html: h`<ul><li>Automate with a scheduler (<code>cron</code>) running a script that dumps/archives data and copies it off the server.</li><li>Keep several generations (daily for a week, weekly for a month).</li><li>Encrypt backups that leave the server; protect their keys like SSH keys.</li><li>Restore into a scratch environment regularly.</li></ul>` },
      ],
      terms: [['cron', 'Time-based job scheduler.'], ['Retention', 'How long backups are kept.']],
      mistakes: ['Pruning volumes.', 'Backups only on the same disk.', 'Alerts nobody reads.'],
      quiz: [{ q: 'Does docker system prune -a delete named volumes?', o: ['Yes always', 'No, not unless --volumes is added', 'Only on Windows', 'Only anonymous images'], a: 1, why: 'Volumes need --volumes.' }, { q: 'Disk usage threshold to act?', o: ['100%', 'About 80-85%', '10%', 'Never'], a: 1, why: 'Act before it is full.' }],
      summary: ['Watch health, CPU, RAM, disk.', 'Prune carefully; volumes are protected by default.', 'Automated, off-server, tested backups.'],
      refs: refs('dockerCli', 'resources', 'sqliteBackup', 'pgDump'), lab: 't-disk' },
    { id: '10.3', title: 'Secrets, security updates, image maintenance and shared servers', level: 'Intermediate', time: 18,
      objectives: ['Manage secrets properly', 'Keep the OS and images patched', 'Operate responsibly on a shared VPS'],
      sections: [
        { h: 'Secrets', html: h`<ul><li>Not in Git, images, Dockerfiles, chat, tickets or screenshots.</li><li>On the server: <code>.env</code> with mode 600 owned by the deploy user; Compose <code>secrets</code> or env_file for containers.</li><li>Rotate a secret when someone leaves or when exposure is suspected.</li><li>Use a password manager for human credentials.</li></ul>` },
        { h: 'Patching', html: h`<p>OS: <code>sudo apt update && sudo apt upgrade</code> regularly (or <code>unattended-upgrades</code> for security patches); reboot when the kernel updates. Images: base images get security fixes, but only when you <strong>rebuild</strong>: schedule <code>docker compose pull &amp;&amp; docker compose up -d --build</code>, then delete old images. Pin versions but bump them deliberately.</p>` },
        { h: 'Sharing a VPS responsibly', html: h`<ul><li>Get authorisation before changing anything on a server that others use.</li><li>Do not stop or restart other people's services; limit your own CPU/RAM.</li><li>Do not run global cleanup commands (<code>prune</code>) without checking what is affected.</li><li>Document what you changed.</li></ul>` },
      ],
      terms: [['Rotation', 'Replacing a secret with a new one.'], ['unattended-upgrades', 'Ubuntu package for automatic security updates.']],
      mistakes: ['Never rebuilding images.', 'Reusing one password everywhere.', 'Working on other people\'s containers.'],
      quiz: [{ q: 'You rebuilt nothing for months. What is stale?', o: ['The domain', 'Base image packages inside your images', 'SSH keys', 'DNS'], a: 1, why: 'Images do not update themselves.' }, { q: 'A secret appeared in a chat. Do you...', o: ['Ignore', 'Rotate it', 'Hide the message only', 'Wait'], a: 1, why: 'Assume exposure and rotate.' }],
      summary: ['Secrets: outside Git/images, mode 600, rotate.', 'Patch OS and rebuild images.', 'Be a good citizen on shared hosts.'],
      refs: refs('composeSecrets', 'owaspSecrets', 'security', 'ubuntuServer'), lab: 't-cpu' },
  ],
};
