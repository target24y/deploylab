import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 5, title: 'Dockerfile mastery', icon: '📦', blurb: 'Every important instruction, build context, caching, multi-stage builds and common mistakes.',
  lessons: [
    { id: '5.1', title: 'FROM, WORKDIR, COPY, RUN, ENV, ARG', level: 'Beginner', time: 18,
      objectives: ['Write a minimal working Dockerfile', 'Explain what each of these six instructions does', 'Choose between ENV and ARG'],
      sections: [
        { h: 'A first Dockerfile', html: h`<pre data-lang="dockerfile">FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "app:app"]</pre><p>A Dockerfile is a recipe read top to bottom. Build it with <code>docker build -t flask-demo:1.0 .</code> The final <code>.</code> is the <strong>build context</strong> (the folder sent to the builder).</p>` },
        { h: 'The instructions, one by one', html: h`<table><tr><th>Instruction</th><th>What it does</th><th>Notes</th></tr><tr><td><code>FROM image:tag</code></td><td>Chooses the base image; starts a build stage</td><td>Pin the tag. <code>-slim</code>/<code>-alpine</code> variants are smaller. <code>FROM</code> may repeat (multi-stage).</td></tr><tr><td><code>WORKDIR /app</code></td><td>Sets (and creates) the working directory for later instructions and the container</td><td>Use instead of <code>RUN cd</code>, which does not persist.</td></tr><tr><td><code>COPY src dest</code></td><td>Copies files from the build context into the image</td><td>Prefer <code>COPY</code> over <code>ADD</code>. <code>--chown=user:group</code> sets ownership.</td></tr><tr><td><code>RUN command</code></td><td>Executes a command at <em>build</em> time and saves the result as a layer</td><td>Chain related commands with <code>&amp;&amp;</code> to keep layers few and clean.</td></tr><tr><td><code>ENV KEY=value</code></td><td>Sets a variable in the image <em>and</em> the running container</td><td>Visible to anyone with the image: never a secret.</td></tr><tr><td><code>ARG NAME[=default]</code></td><td>A build-time-only variable (<code>--build-arg</code>)</td><td>Also visible in image history: never a secret. It does not exist at runtime.</td></tr></table>` },
        { h: 'RUN: build time, not run time', html: h`<p>People often confuse <code>RUN</code> and <code>CMD</code>. <code>RUN pip install ...</code> happens once while building. <code>CMD</code> happens each time a container starts. Dependency installation belongs in <code>RUN</code>.</p>` },
      ],
      terms: [['Build context', 'Files sent to the builder (the directory you pass).'], ['Stage', 'One FROM section of a build.'], ['Build argument', 'Value supplied with --build-arg.']],
      mistakes: ['Using RUN cd instead of WORKDIR.', 'Unpinned FROM image.', 'Putting secrets in ENV or ARG.', 'One RUN per tiny command (many layers).'],
      quiz: [{ q: 'Which stores a value only during the build?', o: ['ENV', 'ARG', 'CMD', 'EXPOSE'], a: 1, why: 'ARG is build-time; ENV persists into the container.' }, { q: 'Why not "RUN cd /app"?', o: ['It is slow', 'The directory change does not persist to later instructions', 'cd is not installed', 'It is deprecated syntax'], a: 1, why: 'Each RUN starts fresh in the WORKDIR; use WORKDIR.' }, { q: 'Is ENV a safe place for a database password?', o: ['Yes', 'No: it is readable from the image', 'Only with ARG', 'Only in Compose'], a: 1, why: 'ENV values are stored in image metadata.' }],
      summary: ['FROM picks a base, WORKDIR sets the folder.', 'COPY brings files in; RUN executes during build.', 'ENV persists, ARG is build-only; neither is for secrets.'],
      refs: refs('dockerfile', 'bestPractices'), lab: 'build' },
    { id: '5.2', title: 'EXPOSE, USER, CMD, ENTRYPOINT, HEALTHCHECK', level: 'Intermediate', time: 18,
      objectives: ['Define how a container starts', 'Run as a non-root user', 'Add a health check'],
      sections: [
        { h: 'The runtime instructions', html: h`<table><tr><th>Instruction</th><th>What it does</th><th>Notes</th></tr><tr><td><code>EXPOSE 8000</code></td><td>Documents the port the app listens on</td><td><strong>Does not publish it.</strong> Publishing is <code>-p</code> or Compose <code>ports</code>.</td></tr><tr><td><code>USER app</code></td><td>Sets the user for later instructions and for the running container</td><td>Create the user first (<code>RUN useradd ...</code>). Avoid root.</td></tr><tr><td><code>CMD ["a","b"]</code></td><td>Default command (and arguments); can be replaced at <code>docker run</code></td><td>Only the last CMD counts.</td></tr><tr><td><code>ENTRYPOINT ["a"]</code></td><td>The fixed executable; arguments from CMD or <code>docker run</code> are appended</td><td>Use for "this container <em>is</em> that program".</td></tr><tr><td><code>HEALTHCHECK CMD ...</code></td><td>A command Docker runs periodically; status becomes healthy/unhealthy</td><td>Compose can wait for <code>service_healthy</code>.</td></tr></table>` },
        { h: 'Exec form versus shell form', html: h`<pre data-lang="dockerfile">CMD ["gunicorn", "--bind", "0.0.0.0:8000", "app:app"]   # exec form (recommended)
CMD gunicorn --bind 0.0.0.0:8000 app:app                 # shell form: runs via /bin/sh -c</pre><p>Exec form must be a JSON array with <strong>double quotes</strong>. It makes your app PID 1 so it receives stop signals and shuts down cleanly. In shell form the shell is PID 1 and may swallow them, so <code>docker stop</code> waits 10 seconds then force-kills.</p>` },
        { h: 'Non-root and health', html: h`<pre data-lang="dockerfile">RUN useradd --create-home --uid 10001 app \
 &amp;&amp; chown -R app:app /app
USER app

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"</pre><p>Running as non-root limits what an attacker can do if the app is exploited. Files the app must write (such as <code>/data</code>) need matching ownership.</p><div class="callout warn"><strong>Flask's built-in server</strong> (<code>flask run</code>, <code>app.run(debug=True)</code>) is for development only; the debugger can execute code. Use a WSGI server such as gunicorn in production.</div>` },
      ],
      terms: [['PID 1', 'First process in a container; receives signals.'], ['Exec form', 'JSON array syntax, no shell.'], ['Health check', 'Command reporting app readiness.']],
      mistakes: ['Believing EXPOSE opens the port.', 'Single quotes in a JSON CMD.', 'Running the Flask dev server in production.', 'Forgetting to chown writable folders for the non-root user.'],
      quiz: [{ q: 'Does EXPOSE 8000 make the app reachable from the host?', o: ['Yes', 'No, it is only documentation', 'Only on Linux', 'Only with ENTRYPOINT'], a: 1, why: 'Use -p or Compose ports.' }, { q: 'Which CMD is valid exec form?', o: ["CMD ['a','b']", 'CMD ["a","b"]', 'CMD a b', 'CMD (a b)'], a: 1, why: 'JSON requires double quotes.' }, { q: 'Why add USER app?', o: ['Faster', 'Limits damage if the app is compromised', 'Needed for EXPOSE', 'Reduces image size'], a: 1, why: 'Least privilege.' }],
      summary: ['EXPOSE documents; -p publishes.', 'Use exec-form CMD; ENTRYPOINT for fixed programs.', 'Run as non-root and add a HEALTHCHECK.'],
      refs: refs('dockerfile', 'bestPractices', 'flaskDeploy', 'gunicorn'), lab: 'build' },
    { id: '5.3', title: 'Context, .dockerignore, caching, multi-stage and mistakes', level: 'Intermediate', time: 22,
      objectives: ['Explain the build context and write a .dockerignore', 'Order a Dockerfile for caching', 'Use a multi-stage build', 'Spot common Dockerfile mistakes'],
      sections: [
        { h: 'Build context and .dockerignore', html: h`<p>Everything in the context folder is sent to the builder, and <code>COPY . .</code> copies it all. Without a <code>.dockerignore</code> you may ship <code>.git</code>, <code>.env</code> (secrets!), virtual environments and databases into the image.</p><pre data-lang="text">.git
.env
__pycache__
*.db
venv
node_modules</pre>` },
        { h: 'Caching and dependency installation', html: h`<p>Copy the dependency list first, install, then copy the code. Editing <code>app.py</code> then reuses the slow <code>pip install</code> layer.</p><pre data-lang="dockerfile">COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt   # cached until requirements change
COPY . .                                              # changes often, last</pre>` },
        { h: 'Multi-stage builds and image size', html: h`<p>A <strong>multi-stage build</strong> compiles or downloads in a big "builder" stage and copies only the result into a small final stage, leaving compilers and caches behind.</p><pre data-lang="dockerfile">FROM python:3.12 AS builder
WORKDIR /build
COPY requirements.txt .
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

FROM python:3.12-slim
COPY --from=builder /wheels /wheels
RUN pip install --no-cache-dir --no-index --find-links=/wheels /wheels/* &amp;&amp; rm -rf /wheels
...</pre><p>Other size savers: slim/alpine bases (alpine uses musl, which can break some Python wheels), <code>--no-cache-dir</code>, <code>--no-install-recommends</code>, removing apt lists in the same <code>RUN</code>.</p>` },
        { h: 'Common mistakes checklist', html: h`<ul><li>Untagged or <code>:latest</code> base image.</li><li><code>COPY . .</code> before installing dependencies.</li><li>Secrets in <code>ENV</code>, <code>ARG</code> or copied <code>.env</code>.</li><li>Running as root; <code>chmod 777</code>.</li><li><code>apt-get update</code> in its own <code>RUN</code> (stale cache) or without <code>-y</code>.</li><li>Shell-form <code>CMD</code>; dev server in production.</li><li>Forgetting that app must listen on <code>0.0.0.0</code>, not <code>127.0.0.1</code>, inside the container.</li></ul><p>Use the <strong>Dockerfile editor</strong> to validate a bad example and fix it.</p>` },
      ],
      terms: [['.dockerignore', 'List of paths excluded from the build context.'], ['Multi-stage build', 'Several FROM stages; copy artifacts between them.'], ['Layer cache', 'Reused results of unchanged steps.']],
      mistakes: ['No .dockerignore.', 'Binding the app to 127.0.0.1 inside the container (published port gives "Empty reply").', 'Huge images from build tools left behind.'],
      quiz: [{ q: 'Why add .env to .dockerignore?', o: ['Speed only', 'It prevents secrets from entering the image', 'Docker requires it', 'It enables caching'], a: 1, why: 'COPY . . would otherwise bake your secrets in.' }, { q: 'Best order for caching?', o: ['COPY . . then pip install', 'COPY requirements, pip install, then COPY . .', 'pip install first', 'Order never matters'], a: 1, why: 'Dependencies change rarely, code often.' }, { q: 'A published port returns "Empty reply from server". Likely cause?', o: ['Firewall', 'App listens on 127.0.0.1 inside the container', 'Wrong DNS', 'Missing tag'], a: 1, why: 'Bind to 0.0.0.0 inside the container.' }],
      summary: ['Control the build context with .dockerignore.', 'Dependencies first, code last.', 'Multi-stage builds shrink images; avoid the listed mistakes.'],
      refs: refs('context', 'buildCache', 'multistage', 'bestPractices'), lab: 't-build-fail' },
  ],
};
