import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 9, title: 'Application deployment project', icon: '🚀', blurb: 'Deploy a small Flask application end to end.',
  lessons: [
    { id: '9.1', title: 'Prepare the Flask application', level: 'Intermediate', time: 14, diagram: 'deploy',
      objectives: ['Read the example app and its configuration', 'Separate code from secrets', 'Prepare .env.example and .dockerignore'],
      sections: [
        { h: 'The example app', html: h`<p>The practice repository (<code>flask-demo</code>) contains a tiny Flask app with two routes: <code>/</code> counts visits in SQLite, <code>/health</code> returns <code>{"status":"ok"}</code>.</p><pre data-lang="python">import os, sqlite3
from flask import Flask, jsonify

VERSION = "1.0"
app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]      # required: fail fast
DB_PATH = os.path.join(os.environ.get("DATA_DIR", "/data"), "app.db")</pre><p>Notice: configuration comes from <strong>environment variables</strong>, the data path is separate from the code, and a health endpoint exists for monitoring. Files: <code>app.py</code>, <code>requirements.txt</code> (flask, gunicorn pinned), <code>Dockerfile</code>, <code>compose.yaml</code>, <code>.env.example</code>, <code>.dockerignore</code>.</p>` },
        { h: 'Secrets stay out of Git', html: h`<ul><li>Commit <code>.env.example</code> with <em>fake</em> values; list <code>.env</code> in <code>.gitignore</code> and <code>.dockerignore</code>.</li><li>Generate a real key on the server, for example <code>python3 -c "import secrets; print(secrets.token_hex(32))"</code>.</li><li>If a secret was ever committed, treat it as leaked and rotate it.</li></ul>` },
      ],
      terms: [['Fail fast', 'Crash immediately when required config is missing.'], ['Health endpoint', 'URL that reports the app is working.']],
      mistakes: ['Hard-coding SECRET_KEY.', 'No health endpoint.', 'Unpinned requirements.'],
      quiz: [{ q: 'Where should the real SECRET_KEY live?', o: ['In app.py', 'In a .env on the server, outside Git', 'In the Dockerfile', 'In README'], a: 1, why: 'Never commit real secrets.' }, { q: 'Why use os.environ["SECRET_KEY"] (not .get)?', o: ['Faster', 'It fails immediately if missing', 'It encrypts', 'Required by Flask'], a: 1, why: 'Fail fast beats running insecurely.' }],
      summary: ['Config via environment, data in /data.', '.env.example committed, .env ignored.', 'Add /health.'],
      refs: refs('flaskDeploy', 'twelveFactor', 'owaspSecrets') },
    { id: '9.2', title: 'Containerise and test locally', level: 'Intermediate', time: 18,
      objectives: ['Write the Dockerfile and Compose file', 'Build and run locally', 'Verify health before shipping'],
      sections: [
        { h: 'Build and run', html: h`<p>Use the Dockerfile from module 5 and the Compose file from module 6, then on your own machine:</p><pre data-lang="bash">cp .env.example .env        # then put a long random SECRET_KEY in .env
docker compose up -d --build
docker compose ps
curl http://localhost:8000/health
curl http://localhost:8000/
docker compose logs --tail 50 web</pre><p>If it fails locally it will fail on the server too, but more painfully. Only deploy what already works on your laptop. Do the <em>Build and run the Flask image</em> and <em>Compose the Flask stack</em> labs first.</p>` },
        { h: 'Windows note', html: h`<p>Docker Desktop on Windows runs Linux containers; run the same <code>docker</code> commands in PowerShell, but copy files with <code>Copy-Item .env.example .env</code> instead of <code>cp</code>. Keep text files with LF line endings (set your editor, or <code>.gitattributes</code>) so shell scripts keep working.</p>` },
      ],
      terms: [['Smoke test', 'Quick check that the basics work.']],
      mistakes: ['Skipping the local test.', 'Port 8000 already used on your laptop.'],
      quiz: [{ q: 'First check after docker compose up -d?', o: ['Buy a domain', 'docker compose ps and /health', 'Delete images', 'Reboot'], a: 1, why: 'Verify containers and the health endpoint.' }],
      summary: ['Build, run, curl /health locally first.', 'Copy .env.example to .env.', 'Read logs on failure.'],
      refs: refs('compose', 'dockerfile'), lab: 'compose' },
    { id: '9.3', title: 'Move it to the server and start it', level: 'Intermediate', time: 20,
      objectives: ['Choose how code reaches the server', 'Connect with SSH and start the stack', 'Open the firewall safely'],
      sections: [
        { h: 'Getting the code there', html: h`<table><tr><th>Method</th><th>When</th></tr><tr><td><code>git clone</code> / <code>git pull</code> on the server</td><td>Best default: repeatable, tracked</td></tr><tr><td><code>scp -r</code> / <code>rsync</code></td><td>No Git host; one-off</td></tr><tr><td>Push images to a registry, <code>docker compose pull</code></td><td>Teams, CI; server never builds</td></tr></table><p>For private repositories use a read-only <strong>deploy key</strong> (a key pair whose public half is added to the repository settings), never your personal key.</p>` },
        { h: 'The sequence', html: h`<pre data-lang="bash">ssh vps
git clone https://git.example.com/demo/flask-demo.git
cd flask-demo
echo "SECRET_KEY=$(openssl rand -hex 24)" &gt; .env   # on a real server (openssl)
chmod 600 .env
docker compose up -d --build
curl localhost:8000/health

sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable</pre><p>The practice shell does not include <code>openssl</code>; there, type any long random string. Run the full flow in the <em>Deploy the Flask app</em> lab.</p>` },
      ],
      terms: [['Deploy key', 'Read-only SSH key tied to one repository.'], ['rsync', 'Efficient file synchroniser, works over SSH.']],
      mistakes: ['Enabling the firewall before allowing SSH.', 'Using your personal key as a deploy key.', 'Building on a 1 GB server without swap or limits.'],
      quiz: [{ q: 'Preferred credential for a server to pull a private repo?', o: ['Your personal SSH key', 'A read-only deploy key', 'Your password', 'Root password'], a: 1, why: 'Least privilege and revocable.' }],
      summary: ['git pull on the server is the simple default.', 'chmod 600 .env.', 'Firewall: SSH first.'],
      refs: refs('gitClone', 'deployKeys', 'ufw'), lab: 'deploy' },
    { id: '9.4', title: 'Domain, HTTPS and verification (and other workflows)', level: 'Intermediate', time: 18, diagram: 'proxy',
      objectives: ['Point a domain at the server', 'Put a reverse proxy with HTTPS in front', 'Verify health from outside', 'Know the alternative workflows'],
      sections: [
        { h: 'Domain + proxy + HTTPS', html: h`<ol><li>Create an <code>A</code> record: <code>app.example.com → 203.0.113.10</code>. Verify with <code>dig +short</code>.</li><li>Publish the app on loopback only: <code>127.0.0.1:8000:8000</code>.</li><li>Configure the proxy (Caddy: <code>reverse_proxy 127.0.0.1:8000</code>, or Nginx + certbot).</li><li>Verify from <em>outside</em>: <code>curl -I https://app.example.com/health</code> returns <code>200</code>.</li></ol><p>If the status is 502, 504, or a certificate error, use the troubleshooting module.</p>` },
        { h: 'Alternative workflows (when you outgrow this)', html: h`<ul><li><strong>Registry-based:</strong> CI builds an image, pushes it to a registry; the server only does <code>docker compose pull &amp;&amp; docker compose up -d</code>.</li><li><strong>Manual copy:</strong> <code>scp</code>/<code>rsync</code> for tiny one-off sites.</li><li><strong>Managed platforms</strong> (PaaS) hide the server for a monthly price.</li></ul><p>Start with git-pull deploys; automate later.</p>` },
      ],
      terms: [['Smoke test (prod)', 'Health request from outside after deploy.']],
      mistakes: ['Testing only on localhost.', 'Leaving 8000 published to the world as well.'],
      quiz: [{ q: 'How do you verify the deployment from the user\'s point of view?', o: ['docker ps', 'curl -I https://your-domain/health from outside', 'ls', 'top'], a: 1, why: 'Test the full path: DNS, proxy, TLS, app.' }],
      summary: ['A record → proxy → app on loopback.', 'Verify externally.', 'Registry deploys are the next step.'],
      refs: refs('caddyProxy', 'nginxProxy', 'certbot', 'composeProd'), lab: 'deploy' },
  ],
};
