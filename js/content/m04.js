import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 4, title: 'Docker fundamentals', icon: '🐳', blurb: 'Images, containers, registries and the life of a container.',
  lessons: [
    { id: '4.1', title: 'Why Docker exists: containers, images, registries', level: 'Beginner', time: 16, diagram: 'container',
      objectives: ['Explain "works on my machine" and how Docker helps', 'Contrast containers with virtual machines', 'Define image, container, registry and Docker Hub'],
      sections: [
        { h: 'The problem', html: h`<p>An app needs a particular Python version, libraries and system packages. Installing all that by hand on every server is slow and different each time. <strong>Docker</strong> packages the app and its dependencies into an <strong>image</strong>; running that image creates a <strong>container</strong>, an isolated process that sees its own filesystem. The same image runs the same way on your laptop and on the VPS.</p>` },
        { h: 'Containers versus virtual machines', html: h`<table><tr><th></th><th>Virtual machine</th><th>Container</th></tr><tr><td>Includes</td><td>Full guest OS + kernel</td><td>App + libraries; <strong>shares the host kernel</strong></td></tr><tr><td>Start time</td><td>Tens of seconds</td><td>Usually under a second</td></tr><tr><td>Size</td><td>GBs</td><td>Tens to hundreds of MB</td></tr><tr><td>Isolation</td><td>Stronger (hardware level)</td><td>Process-level (namespaces, cgroups)</td></tr></table><p>Containers are not "tiny VMs": they are normal Linux processes with restricted views. On Windows and macOS, Docker Desktop runs a Linux VM behind the scenes, because containers need a Linux kernel.</p>` },
        { h: 'The vocabulary', html: h`<ul><li><strong>Docker Engine</strong>: the background service (<code>dockerd</code>) that builds and runs containers; the <code>docker</code> command is its client.</li><li><strong>Image</strong>: read-only template made of layers.</li><li><strong>Container</strong>: a running (or stopped) instance of an image, with a thin writable layer.</li><li><strong>Registry</strong>: a server storing images. <strong>Docker Hub</strong> is the default public registry; images are named <code>name:tag</code> such as <code>nginx:alpine</code>.</li></ul><div class="callout warn">Treat images from the internet like software you install: prefer official or verified publishers, pin tags, and never run an unknown image on a server that holds important data.</div>` },
      ],
      terms: [['Image', 'Immutable template of layers.'], ['Container', 'Running instance of an image.'], ['Registry', 'Image storage server.'], ['Tag', 'Label such as 3.12-slim.'], ['Docker Engine', 'dockerd service plus tools.']],
      mistakes: ['Thinking a container has its own kernel.', 'Using :latest and being surprised when it changes.', 'Storing data only inside a container.'],
      quiz: [{ q: 'Containers differ from VMs because they...', o: ['Include a full guest OS', 'Share the host kernel', 'Cannot run on Linux', 'Need no isolation'], a: 1, why: 'The kernel is shared; isolation comes from namespaces and cgroups.' }, { q: 'An image is...', o: ['A running process', 'A read-only template', 'A volume', 'A network'], a: 1, why: 'Running it creates a container.' }, { q: 'What is Docker Hub?', o: ['A VPS provider', 'A public image registry', 'A firewall', 'A database'], a: 1, why: 'It is the default registry used by docker pull.' }],
      summary: ['Image = template, container = running instance.', 'Containers share the host kernel.', 'Registries store images; pin tags.'],
      refs: refs('dockerOverview', 'dockerImage', 'dockerContainer', 'dockerRegistry', 'dockerHub') },
    { id: '4.2', title: 'Container lifecycle and everyday commands', level: 'Beginner', time: 18,
      objectives: ['Run, list, stop, start, remove and inspect containers', 'Publish a port and read logs', 'Describe the container states'],
      sections: [
        { h: 'The essential commands', html: h`<pre data-lang="bash">docker run -d --name web -p 8080:80 nginx:alpine
#   -d detached   --name   -p HOST_PORT:CONTAINER_PORT
docker ps                # running containers   (-a = all)
docker logs web          # what the app printed
docker exec web ls /usr/share/nginx/html
docker inspect web       # full JSON
docker stop web          # graceful stop (SIGTERM then SIGKILL)
docker start web
docker rm web            # delete a stopped container
docker images            # local images
docker rmi nginx:alpine  # delete an image</pre><p>On the practice terminal, <code>curl http://localhost:8080</code> will answer after the first command.</p>` },
        { h: 'Lifecycle', html: h`<p><code>created</code> → <code>running</code> → <code>exited</code> (stopped or finished) → removed. With a restart policy a crashing container shows <code>Restarting</code>. <strong>Removing a container deletes its writable layer</strong>: anything the app wrote there is gone (see storage module).</p><div class="callout tip"><code>docker logs</code> is your first diagnostic tool, and <code>docker ps -a</code> shows containers that already exited, with their exit code.</div>` },
        { h: 'Port publishing', html: h`<p><code>-p 8080:80</code> maps <strong>host port 8080 to container port 80</strong>. Format: <code>[host-ip:]host-port:container-port</code>. <code>-p 127.0.0.1:8080:80</code> publishes only on loopback, so just the same machine (for instance a reverse proxy) can reach it. A bare <code>-p 8080:80</code> listens on all interfaces.</p>` },
      ],
      terms: [['Detached (-d)', 'Run in background.'], ['Exit code', '0 = success, non-zero = failure.'], ['Publish', 'Expose a container port on the host.']],
      mistakes: ['Forgetting -d and tying up the terminal.', 'Reversing the port order (host:container).', 'Removing a container that held data.'],
      quiz: [{ q: 'What does -p 8080:80 mean?', o: ['Container 8080 to host 80', 'Host 8080 to container 80', 'Both 80', 'Random'], a: 1, why: 'HOST:CONTAINER.' }, { q: 'You need to see why a container exited. First command?', o: ['docker logs NAME', 'docker rmi', 'docker pull', 'ufw status'], a: 0, why: 'Logs usually contain the error.' }, { q: 'What happens to files written inside a container when it is removed?', o: ['Kept', 'Deleted with the container layer', 'Moved to host', 'Moved to Hub'], a: 1, why: 'Use volumes for data you want to keep.' }],
      summary: ['run, ps, logs, exec, stop, rm.', '-p HOST:CONTAINER.', 'Removing a container removes its writable layer.'],
      refs: refs('dockerCli', 'dockerContainer'), lab: 'dockerbasics' },
    { id: '4.3', title: 'Image layers', level: 'Intermediate', time: 12, diagram: 'layers',
      objectives: ['Explain that images are stacks of layers', 'See why layers are shared and cached', 'Know that history is readable'],
      sections: [
        { h: 'Stacked, read-only layers', html: h`<p>Each filesystem-changing instruction in a Dockerfile (<code>RUN</code>, <code>COPY</code>, <code>ADD</code>) adds a <strong>layer</strong>. Layers are identified by content hash. Two images built on <code>python:3.12-slim</code> store that base only once, and pulling skips layers you already have. A container adds one thin <strong>writable layer</strong> on top (copy-on-write).</p><pre data-lang="bash">docker history flask-demo:1.0   # layers and the instruction that made each</pre><div class="callout danger">Anything written into a layer stays in the image history, <em>even if a later layer deletes it</em>. A secret copied in one step and removed in the next is still extractable.</div>` },
        { h: 'Why order matters', html: h`<p>When you rebuild, Docker reuses cached layers up to the first changed instruction; everything after is rebuilt. Put rarely-changing steps (install dependencies) before frequently-changing ones (copy source). Open the <em>Image layers</em> diagram to try it.</p>` },
      ],
      terms: [['Layer', 'One filesystem change set, cached by hash.'], ['Copy-on-write', 'Containers copy a file into their layer only when modifying it.'], ['Build cache', 'Saved layers reused between builds.']],
      mistakes: ['Putting COPY . . before dependency installation.', 'Assuming rm in a later layer removes data from the image.'],
      quiz: [{ q: 'A secret was ADDed then deleted in a later RUN. Is it gone from the image?', o: ['Yes', 'No, it remains in an earlier layer', 'Only on Hub', 'Only if tagged'], a: 1, why: 'Layers are immutable; deletes only hide files in upper layers.' }, { q: 'Which change invalidates the cache of later layers?', o: ['Any change in an earlier instruction or file it copies', 'Changing the container name', 'Running docker ps', 'Restarting Docker'], a: 0, why: 'Cache is chained: once a layer changes, all following layers rebuild.' }],
      summary: ['Layers are shared, cached and immutable.', 'Order instructions from least to most changing.', 'Never put secrets in a layer.'],
      refs: refs('buildCache', 'dockerImage', 'bestPractices'), lab: 'build' },
  ],
};
