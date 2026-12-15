import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 6, title: 'Docker Compose', icon: '🧩', blurb: 'Describe a multi-container application in one file and manage it with a few commands.',
  lessons: [
    { id: '6.1', title: 'Compose basics: services, ports, environment', level: 'Beginner', time: 16,
      objectives: ['Read and write a compose.yaml', 'Map docker run flags to Compose keys', 'Use .env and env_file correctly'],
      sections: [
        { h: 'Why Compose', html: h`<p>Long <code>docker run</code> commands are hard to remember and review. <strong>Docker Compose</strong> describes your application (<em>services</em>, networks, volumes) in a YAML file kept next to your code. The modern command is <code>docker compose</code> (with a space); the old standalone <code>docker-compose</code> is the previous generation.</p><pre data-lang="yaml">name: flask-demo

services:
  web:
    build: .                 # build from ./Dockerfile
    ports:
      - "127.0.0.1:8000:8000"
    env_file: .env
    restart: unless-stopped
    volumes:
      - appdata:/data

volumes:
  appdata:</pre><div class="callout tip">The top-level <code>version:</code> key is obsolete in the Compose Specification; Compose v2 ignores it and warns. Do not add it. YAML uses <strong>spaces</strong> for indentation, never tabs, and indentation defines structure.</div>` },
        { h: 'docker run flag ⇄ Compose key', html: h`<table><tr><th>docker run</th><th>Compose</th></tr><tr><td><code>--name</code></td><td>service name (avoid <code>container_name</code>)</td></tr><tr><td><code>-p 8000:8000</code></td><td><code>ports: ["8000:8000"]</code></td></tr><tr><td><code>-e KEY=val</code></td><td><code>environment:</code></td></tr><tr><td><code>--env-file f</code></td><td><code>env_file: f</code></td></tr><tr><td><code>-v vol:/data</code></td><td><code>volumes:</code></td></tr><tr><td><code>--restart</code></td><td><code>restart:</code></td></tr><tr><td><code>-m 256m</code></td><td><code>mem_limit: 256m</code></td></tr></table>` },
        { h: 'Variables: two different things', html: h`<p>A <code>.env</code> file next to <code>compose.yaml</code> supplies values for <strong>substitution inside the Compose file</strong> (<code>&#36;{POSTGRES_PASSWORD}</code>). <code>env_file:</code> instead injects variables <strong>into the container</strong>. A missing variable becomes blank with a warning. Keep real <code>.env</code> files out of Git; commit a <code>.env.example</code> with fake values.</p>` },
      ],
      terms: [['Service', 'A container definition in Compose.'], ['Project', 'A named group of services (default: folder name).'], ['Interpolation', 'Replacing ${VAR} using .env or the shell.']],
      mistakes: ['Tabs in YAML.', 'Using version: 3.', 'Committing .env.', 'Confusing .env substitution with env_file.'],
      quiz: [{ q: 'Which command starts the stack in the background?', o: ['docker compose run', 'docker compose up -d', 'docker compose start -d', 'docker up'], a: 1, why: 'up creates and starts; -d detaches.' }, { q: 'Where do variables from env_file go?', o: ['Into the compose file text', 'Into the container environment', 'Into Docker Hub', 'Nowhere'], a: 1, why: 'env_file populates the container; .env substitutes inside the YAML.' }, { q: 'YAML indentation uses...', o: ['Tabs', 'Spaces', 'Either', 'Semicolons'], a: 1, why: 'Tabs are not allowed.' }],
      summary: ['One file describes the stack.', 'docker compose up -d starts it.', 'Keep secrets out of the file and out of Git.'],
      refs: refs('compose', 'composeFile', 'composeEnv'), lab: 'compose' },
    { id: '6.2', title: 'Networks, volumes, dependencies, health, limits', level: 'Intermediate', time: 20, diagram: 'network',
      objectives: ['Connect services by name on the default network', 'Order startup with healthchecks and depends_on', 'Set restart policies and resource limits'],
      sections: [
        { h: 'Networks', html: h`<p>Compose creates a default network per project. Services reach each other by <strong>service name</strong>: from <code>web</code>, the database host is simply <code>db</code> (no IP needed, no published port needed). Publish only what outsiders must reach; keep databases unpublished.</p>` },
        { h: 'Dependencies and health', html: h`<p><code>depends_on</code> controls start order. By default it waits only until the container <em>started</em>, not until the app is <em>ready</em> (a database needs seconds to accept connections). Use a health check and the long form:</p><pre data-lang="yaml">services:
  web:
    build: .
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: &#36;{POSTGRES_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10
volumes:
  pgdata:</pre>` },
        { h: 'Restart policies and limits', html: h`<table><tr><th>restart</th><th>Behaviour</th></tr><tr><td><code>no</code> (default)</td><td>Never restarts</td></tr><tr><td><code>on-failure</code></td><td>Restart on non-zero exit</td></tr><tr><td><code>always</code></td><td>Restart whatever the reason; also on daemon start</td></tr><tr><td><code>unless-stopped</code></td><td>Like always, but not if you stopped it manually</td></tr></table><pre data-lang="yaml">    mem_limit: 256m        # simple limit (also: cpus)
    # or the Compose Specification form:
    deploy:
      resources:
        limits:
          memory: 256M</pre><p>Limits protect neighbours on a shared VPS. A restart policy does not fix a crash: a container that dies at startup loops forever. Read its logs.</p>` },
      ],
      terms: [['Healthcheck', 'Command that tells Docker whether the service is ready.'], ['Restart policy', 'What Docker does when a container exits.'], ['Named volume', 'Docker-managed persistent storage.']],
      mistakes: ['Publishing the database port.', 'Assuming depends_on waits for readiness.', 'No memory limit on a shared VPS.'],
      quiz: [{ q: 'How does web reach the db service?', o: ['By host IP 127.0.0.1', 'By the service name db', 'It cannot', 'By container ID only'], a: 1, why: 'Compose DNS resolves service names.' }, { q: 'Short-form depends_on waits for...', o: ['Healthy', 'Started only', 'Completed', 'Nothing'], a: 1, why: 'Use condition: service_healthy for readiness.' }, { q: 'Best restart policy for a long-running service you may stop manually?', o: ['no', 'unless-stopped', 'on-failure:0', 'delete'], a: 1, why: 'It survives reboots but respects manual stops.' }],
      summary: ['Services talk by name on a private network.', 'depends_on + healthcheck for readiness.', 'Set restart policy and memory/CPU limits.'],
      refs: refs('composeFile', 'composeStartup', 'restart', 'resources'), lab: 'compose' },
    { id: '6.3', title: 'Managing, updating and inspecting applications', level: 'Intermediate', time: 14,
      objectives: ['Operate a running stack', 'Update a service with minimal downtime', 'Keep several apps on one server organised'],
      sections: [
        { h: 'Day-to-day commands', html: h`<pre data-lang="bash">docker compose up -d            # create/update and start
docker compose ps
docker compose logs -f web      # follow logs (Ctrl+C to stop following)
docker compose logs --tail 50
docker compose restart web
docker compose pull             # fetch newer images
docker compose up -d --build    # rebuild images, recreate changed services
docker compose down             # stop and remove containers+network, KEEP volumes
docker compose config           # show the final resolved file</pre><div class="callout danger"><code>docker compose down -v</code> also deletes the named volumes, and with them your database. Only use it when you truly want to wipe the data (or after a verified backup).</div>` },
        { h: 'Updating', html: h`<p>Update flow: take a backup, <code>git pull</code>, <code>docker compose up -d --build</code>, check <code>docker compose ps</code> and logs, test <code>/health</code>. Compose recreates only services whose image or configuration changed. Keep the previous image tag so you can roll back (module 10).</p>` },
        { h: 'Several applications on one server', html: h`<p>Give each application its own folder (<code>/srv/app1</code>, <code>/srv/app2</code>) and a unique project <code>name:</code>. Do not reuse host ports, use a shared reverse proxy on 80/443 and bind apps to <code>127.0.0.1</code> on different ports. Avoid <code>container_name</code> (it can collide).</p>` },
      ],
      terms: [['Recreate', 'Replace a container with one from the new image/config.'], ['Project name', 'Prefix Compose uses for containers, networks, volumes.']],
      mistakes: ['down -v by habit.', 'Port clashes between apps.', 'Updating without a backup.'],
      quiz: [{ q: 'Which command removes your named volumes?', o: ['docker compose down', 'docker compose down -v', 'docker compose stop', 'docker compose restart'], a: 1, why: '-v removes named volumes declared in the file.' }, { q: 'How do you rebuild after changing code?', o: ['docker compose up -d --build', 'docker compose logs', 'docker compose config', 'docker compose ps'], a: 0, why: '--build rebuilds images before starting.' }],
      summary: ['ps, logs, restart, pull, up --build, down.', 'down keeps volumes; down -v deletes them.', 'One folder and project name per app.'],
      refs: refs('compose', 'composeProd', 'dockerCli'), lab: 'compose' },
  ],
};
